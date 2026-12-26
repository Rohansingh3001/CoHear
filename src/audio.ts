export type Output = {
  id: string;
  name: string;
  volume: number;
  muted: boolean;
  delay: number;
};
export function endpoints(list: MediaDeviceInfo[]) {
  const outputs = list.filter((x) => x.kind === "audiooutput");
  const alias = outputs.find((x) => x.deviceId === "default");
  const physical = outputs.filter(
    (x) =>
      x.deviceId &&
      !["default", "communications"].includes(x.deviceId) &&
      x.label,
  );
  const group = physical.filter(
    (x) => alias?.groupId && alias.groupId === x.groupId,
  );
  const matches =
    group.length === 1
      ? group
      : physical.filter((x) => alias?.label.endsWith(" - " + x.label));
  return {
    devices: discover(list),
    primary: matches.length === 1 ? matches[0].deviceId : "",
  };
}
export async function capture() {
  const media = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 1 },
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
    systemAudio: "include",
  } as DisplayMediaStreamOptions);
  for (const track of media.getVideoTracks()) {
    track.stop();
    media.removeTrack(track);
  }
  if (media.getAudioTracks()[0]?.readyState !== "live") {
    media.getTracks().forEach((t) => t.stop());
    throw Error("Windows did not provide an audio track.");
  }
  return media;
}
export async function discoverOutputs() {
  return discover(await navigator.mediaDevices.enumerateDevices());
}
function discover(list: MediaDeviceInfo[]) {
  return list
    .filter(
      (d) =>
        d.kind === "audiooutput" &&
        d.label &&
        d.deviceId &&
        !["default", "communications"].includes(d.deviceId),
    )
    .map((d) => ({
      id: d.deviceId,
      name: d.label,
      volume: 50,
      muted: false,
      delay: 0,
    }));
}
export function pulse() {
  const b = new AudioBuffer({
    length: 48000,
    sampleRate: 48000,
    numberOfChannels: 1,
  });
  const data = b.getChannelData(0);
  for (let i = 0; i < 12000; i++)
    data[i] =
      0.08 *
      Math.sin((2 * Math.PI * 440 * i) / 48000) *
      Math.sin((Math.PI * i) / 12000) ** 2;
  return b;
}
export async function decode(file: File) {
  if (file.size > 64 * 1024 * 1024)
    throw Error("Choose an audio clip under 64 MB.");
  return new OfflineAudioContext(2, 1, 48000).decodeAudioData(
    await file.arrayBuffer(),
  );
}
type Sink = AudioContext & {
  setSinkId: (id: string) => Promise<void>;
  sinkId: string;
};
class Route {
  ctx: Sink;
  constructor(publicDevice: Output, live: boolean) {
    this.ctx = new AudioContext({
      latencyHint: live ? "interactive" : "playback",
      sinkId: publicDevice.id,
    } as AudioContextOptions) as Sink;
    this.device = publicDevice;
    this.gain = this.ctx.createGain();
    this.delay = this.ctx.createDelay(1);
    this.meter = this.ctx.createAnalyser();
    this.source = this.ctx.createBufferSource();
    this.delay
      .connect(this.gain)
      .connect(this.meter)
      .connect(this.ctx.destination);
    this.update(publicDevice);
  }
  gain: GainNode;
  delay: DelayNode;
  meter: AnalyserNode;
  source: AudioBufferSourceNode;
  liveNode?: MediaStreamAudioSourceNode;
  lastSignal = -Infinity;
  start = 0;
  last = 0;
  changed = performance.now();
  device: Output;
  update(d: Output) {
    this.device = d;
    this.gain.gain.setTargetAtTime(
      d.muted ? 0 : d.volume / 100,
      this.ctx.currentTime,
      0.01,
    );
    this.delay.delayTime.setTargetAtTime(
      d.delay / 1000,
      this.ctx.currentTime,
      0.02,
    );
  }
  async open() {
    if (this.ctx.sinkId !== this.device.id)
      await this.ctx.setSinkId(this.device.id);
    await this.ctx.resume();
    if (this.ctx.sinkId !== this.device.id || this.ctx.state !== "running")
      throw Error("Output unavailable");
  }
  play(buffer: AudioBuffer, epoch: number) {
    const now = performance.now();
    this.start = this.ctx.currentTime + (epoch - now) / 1000;
    this.source.connect(this.delay);
    this.source.buffer = buffer;
    this.source.loop = true;
    this.source.start(
      Math.max(this.ctx.currentTime, this.start),
      Math.max(0, (now - epoch) / 1000) % buffer.duration,
    );
    this.changed = now;
  }
  close() {
    this.ctx.onstatechange = null;
    void this.ctx.close().catch(() => {});
  }
}
export class Router {
  routes = new Map<string, Route>();
  epoch = 0;
  buffer?: AudioBuffer | MediaStream;
  live = false;
  status: (id: string, message: string) => void;
  constructor(status: (id: string, message: string) => void) {
    this.status = status;
  }
  remove(id: string) {
    this.routes.get(id)?.close();
    this.routes.delete(id);
  }
  stop() {
    if (this.live)
      (this.buffer as MediaStream)?.getTracks().forEach((t) => t.stop());
    this.live = false;
    this.buffer = undefined;
    for (const id of this.routes.keys()) this.remove(id);
  }
  async start(devices: Output[], buffer: AudioBuffer | MediaStream) {
    this.stop();
    this.buffer = buffer;
    this.live = "getAudioTracks" in buffer;
    await Promise.all(devices.map((d) => this.add(d, true)));
    if (this.buffer !== buffer) return;
    this.epoch = performance.now() + 300;
    for (const r of this.routes.values()) this.schedule(r);
  }
  fail(r: Route, msg: string) {
    if (this.routes.get(r.device.id) !== r) return;
    this.remove(r.device.id);
    this.status(r.device.id, msg);
  }
  schedule(r: Route) {
    try {
      if (this.live) {
        r.liveNode = r.ctx.createMediaStreamSource(this.buffer as MediaStream);
        r.liveNode.connect(r.delay);
        r.start = r.ctx.currentTime;
        r.changed = performance.now();
      } else r.play(this.buffer as AudioBuffer, this.epoch);
      r.ctx.addEventListener("error", () => this.fail(r, "Output error"));
      r.ctx.addEventListener("sinkchange", () => {
        if (r.ctx.sinkId !== r.device.id) this.fail(r, "Output changed");
      });
    } catch {
      this.fail(r, "Start failed");
    }
  }
  async add(d: Output, initial = false) {
    if (!this.buffer || this.routes.has(d.id)) return;
    this.status(d.id, "Opening");
    let r: Route | undefined;
    let timer = 0;
    try {
      r = new Route(d, this.live);
      this.routes.set(d.id, r);
      await Promise.race([
        r.open(),
        new Promise((_, reject) => {
          timer = window.setTimeout(reject, 5000);
        }),
      ]);
      if (this.routes.get(d.id) === r && !initial) this.schedule(r);
    } catch {
      if (r) this.fail(r, "Open failed");
      else this.status(d.id, "Open failed");
    } finally {
      clearTimeout(timer);
    }
  }
  private waveform = new Float32Array(2048);
  measure() {
    const now = performance.now();
    for (const r of this.routes.values()) {
      if (r.device.muted || !r.device.volume) {
        r.lastSignal = -Infinity;
        continue;
      }
      r.meter.getFloatTimeDomainData(this.waveform);
      if (this.waveform.some((v) => Math.abs(v) > 0.0001)) r.lastSignal = now;
    }
  }
  sample() {
    const samples = [];
    for (const r of this.routes.values()) {
      if (!r.liveNode && !r.source.buffer) continue;
      const c = r.ctx,
        t = c.currentTime,
        now = performance.now();
      if (t > r.last) {
        r.changed = now;
        r.last = t;
      }
      if (
        now - r.changed > 2500 ||
        c.state !== "running" ||
        c.sinkId !== r.device.id
      ) {
        this.fail(r, "Stream stalled");
        continue;
      }
      if (t <= r.start) continue;
      const signal = now - r.lastSignal < 1100;
      this.status(
        r.device.id,
        r.device.muted || !r.device.volume
          ? "Muted"
          : signal
            ? "Signal detected"
            : "No signal",
      );
      const stamp = c.getOutputTimestamp();
      samples.push({
        signal,
        name: r.device.name,
        time: t,
        latency: Math.round(c.outputLatency * 1000),
        offset:
          !this.live && stamp.performanceTime
            ? Math.round(
                (stamp.contextTime! - r.start) * 1000 +
                  this.epoch -
                  stamp.performanceTime,
              )
            : null,
      });
    }
    return samples;
  }
}
