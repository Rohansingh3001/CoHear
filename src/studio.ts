import {
  Router,
  endpoints,
  capture,
  pulse,
  decode,
  type Output,
} from "./audio.ts";
type Profile = { name: string; devices: Output[] };
type Config = {
  devices: Output[];
  dark: boolean;
  recover: boolean;
  profiles: Profile[];
};
export class Studio {
  config: Config = { devices: [], dark: false, recover: true, profiles: [] };
  available: Output[] = [];
  statuses = new Map<string, string>();
  readings: ReturnType<Router["sample"]> = [];
  notice = "";
  savingError = "";
  scanning = false;
  opening = false;
  loading = false;
  clip = pulse();
  title = "Windows audio";
  system = true;
  primary = "";
  generation = 0;
  signal = false;
  private tone?: AudioContext;
  get testing() {
    return !!this.tone;
  }
  async testSound() {
    if (!this.router.live || this.tone || this.opening) return;
    try {
      // Feed the actual default mix. This tests capture and the extra routes together.
      const ctx = (this.tone = new AudioContext());
      this.render();
      const source = ctx.createBufferSource();
      source.buffer = pulse();
      source.loop = true;
      source.connect(ctx.destination);
      source.onended = () => {
        if (this.tone === ctx) this.endTone();
      };
      await ctx.resume();
      if (this.tone === ctx) source.start(ctx.currentTime + 0.1, 0, 3);
    } catch {
      this.notice = "Could not play a test on the Windows default output.";
      this.endTone();
    }
  }
  private endTone() {
    void this.tone?.close().catch(() => {});
    this.tone = undefined;
    this.render();
  }
  async retry(d: Output) {
    if (
      !this.active ||
      this.opening ||
      !this.targets.some((x) => x.id === d.id)
    )
      return;
    this.router.remove(d.id);
    await this.router.add(d);
  }
  async share() {
    this.useSystem();
    if (!this.primary || !this.targets.length) {
      this.notice = "Add a connected extra output, then start sharing.";
      this.render();
      return;
    }
    await this.play();
  }
  get targets() {
    return this.online.filter((d) => !this.system || d.id !== this.primary);
  }
  get original() {
    return this.available.find((d) => d.id === this.primary);
  }
  useSystem() {
    this.stop();
    this.system = true;
    this.title = "Windows audio";
    this.notice = "";
    this.render();
  }
  router = new Router((id, status) => {
    this.statuses.set(id, status);
    this.render();
  });
  get active() {
    return !!this.router.buffer;
  }
  get online() {
    return this.config.devices.filter((d) => this.present(d));
  }
  present(d: Output) {
    return this.available.some((a) => a.id === d.id && a.name === d.name);
  }
  render: () => void;
  constructor(data: string | undefined, render: () => void) {
    this.render = render;
    if (data) this.config = JSON.parse(data);
  }
  init() {
    navigator.mediaDevices.addEventListener("devicechange", this.scan);
    void this.scan();
    setInterval(this.scan, 10000);
    setInterval(() => {
      if (this.active && !this.opening) this.router.measure();
    }, 50);
    setInterval(() => {
      if (!this.active || this.opening) return;
      this.readings = this.router.sample();
      if (this.router.live) {
        this.signal = this.readings.some((x) => x.signal);
        if (!this.router.routes.size) {
          this.stop();
          this.notice = "Sharing stopped because no extra output is connected.";
        }
      }
      this.render();
    }, 500);
  }
  scan = async () => {
    if (this.scanning) return;
    this.scanning = true;
    this.render();
    try {
      const { devices: found, primary } = endpoints(
        await navigator.mediaDevices.enumerateDevices(),
      );
      if (
        this.system &&
        (this.active || this.opening) &&
        this.primary !== primary
      ) {
        this.stop();
        this.notice = "Windows changed the main output. Start sharing again.";
      }
      this.primary = primary;
      const lost = this.online.filter(
        (d) => !found.some((a) => a.id === d.id && a.name === d.name),
      );
      this.available = found;
      for (const d of lost) {
        this.router.remove(d.id);
        this.statuses.delete(d.id);
        this.notice = d.name + " disconnected.";
      }
      if (this.active && !this.opening && this.config.recover) {
        for (const d of this.targets)
          if (!this.router.routes.has(d.id)) void this.router.add(d);
      }
    } catch {
      if (this.system && (this.active || this.opening)) this.stop();
      this.notice =
        "Cannot list outputs. Check Windows sound settings and refresh.";
    } finally {
      this.scanning = false;
      this.render();
    }
  };
  save(changes: Partial<Config>) {
    this.config = { ...this.config, ...changes };
    this.render();
    window.desktop
      .save(JSON.stringify(this.config))
      .then(() => {
        if (this.savingError) {
          this.savingError = "";
          this.render();
        }
      })
      .catch(() => {
        this.savingError = "Changes could not be saved.";
        this.render();
      });
  }
  change(d: Output) {
    this.router.routes.get(d.id)?.update(d);
    this.save({
      devices: this.config.devices.map((x) => (x.id === d.id ? d : x)),
    });
  }
  select(d: Output) {
    this.save({ devices: [...this.config.devices, d] });
    if (this.active && (!this.system || d.id !== this.primary))
      void this.router.add(d);
  }
  remove(d: Output) {
    this.router.remove(d.id);
    this.statuses.delete(d.id);
    this.save({ devices: this.config.devices.filter((x) => x.id !== d.id) });
    if (!this.targets.length) this.stop();
  }
  async load(file?: File) {
    this.stop();
    this.loading = true;
    this.render();
    try {
      this.clip = file ? await decode(file) : pulse();
      this.system = false;
      this.title = file?.name ?? "Test pulse";
      this.notice = "";
    } catch (e) {
      this.notice = String(e);
    } finally {
      this.loading = false;
      this.render();
    }
  }
  async play() {
    this.opening = true;
    this.notice = "";
    this.render();
    const token = ++this.generation;
    let stream: MediaStream | undefined;
    try {
      if (this.system) {
        if (!this.primary || !this.targets.length)
          throw Error("Choose an extra output first.");
        stream = await capture();
        const check = endpoints(
          await navigator.mediaDevices.enumerateDevices(),
        );
        if (token !== this.generation) return;
        if (
          check.primary !== this.primary ||
          !this.targets.every((t) =>
            check.devices.some((d) => d.id === t.id && t.name === d.name),
          )
        )
          throw Error("Outputs changed. Refresh and try again.");
        const ended = () => {
          if (token === this.generation) {
            this.notice = "Windows audio sharing ended.";
            this.stop();
          }
        };
        stream
          .getAudioTracks()[0]
          .addEventListener("ended", ended, { once: true });
        if (!stream.active) throw Error("Audio capture ended.");
      }
      await this.router.start(this.targets, stream ?? this.clip);
      if (token === this.generation && !this.router.routes.size)
        throw Error("No output opened. Check your devices and try again.");
    } catch (e) {
      if (token === this.generation) {
        this.router.stop();
        this.notice =
          e instanceof DOMException
            ? "Windows audio could not start. Check capture permissions and try again. " +
              e.name
            : String(e);
      }
    } finally {
      if (stream && this.router.buffer !== stream)
        stream.getTracks().forEach((t) => t.stop());
      if (token === this.generation) this.opening = false;
      this.render();
    }
  }
  stop() {
    this.generation++;
    this.opening = false;
    this.signal = false;
    if (this.tone) this.endTone();
    this.router.stop();
    this.statuses.clear();
    this.readings = [];
    this.render();
  }
  restore(p: Profile) {
    this.stop();
    this.save({ devices: p.devices });
    void this.scan();
  }
}
