import { createRoot } from "react-dom/client";
import { useState, useRef, useEffect, type CSSProperties } from "react";
import {
  Settings,
  Sun,
  Moon,
  FolderOpen,
  Play,
  Square,
  Volume2,
  VolumeX,
  Headphones,
  Speaker,
  Plus,
  X,
  RefreshCw,
  Layers,
  Trash2,
  SlidersHorizontal,
  Radio,
  Bluetooth,
  ShieldCheck,
  AlertCircle,
  Activity,
  Download,
} from "lucide-react";
import { probe } from "./probe";
import { Studio } from "./studio";
import type { Output } from "./audio";
import cohearIcon from "./assets/icon.svg";
import "./style.css";

type UpdateInfo = {
  store?: boolean;
  current: string;
  available: boolean;
  version?: string;
  url?: string;
  error?: string;
};

declare global {
  interface Window {
    desktop: {
      load(): Promise<{ probe: boolean; data?: string }>;
      save(s: string): Promise<void>;
      report(s: string): Promise<void>;
      checkUpdate?: () => Promise<UpdateInfo>;
      openUpdate?: (url: string) => Promise<void>;
    };
  }
}

let app: Studio;

function Device({ d, selected = false }: { d: Output; selected?: boolean }) {
  const [adjust, setAdjust] = useState(false);
  const online = app.present(d);
  const Icon = /head|buds|ear/i.test(d.name) ? Headphones : Speaker;
  const isBluetooth = /bluetooth/i.test(d.name);
  const isHandsFree = /hands.free|ag audio/i.test(d.name);
  const status = online
    ? (app.statuses.get(d.id) ??
      (selected ? (app.system ? "Sharing off" : "Stopped") : "Available"))
    : "Disconnected";
  const ok = ["Available", "Signal detected"].includes(status);
  const liveSignal = selected && status === "Signal detected";
  const pct = (d.muted ? 0 : d.volume) + "%";
  const delayPct = (d.delay / 500) * 100 + "%";

  return (
    <article
      className={
        "device-card " +
        (selected ? "selected" : "available") +
        (liveSignal ? " is-live" : "")
      }
      title={d.name}
    >
      <div className="row">
        <span className={"tile" + (liveSignal ? " tile-live" : "")}>
          <Icon size={20} />
        </span>
        <div className="grow min-w-0">
          <b className="block truncate device-name" title={d.name}>
            {d.name}
          </b>
          <small className="device-meta">
            <i
              className={
                ok ? "good" : status === "No signal" || status === "Muted" ? "warn" : ""
              }
            />
            <span>{status}</span>
            <span className="sep">·</span>
            <span className="kind-badge">
              {isBluetooth && <Bluetooth size={11} />}
              {isBluetooth
                ? "Bluetooth"
                : Icon === Speaker
                  ? "Speaker"
                  : "Headphones"}
            </span>
            {selected && d.delay > 0 && (
              <span className="delay-chip">+{d.delay} ms</span>
            )}
            {isHandsFree && (
              <span
                className="hf-chip"
                title="Bluetooth Hands-Free uses lower-quality mono audio. Prefer the stereo Headphones output if listed."
              >
                Hands-Free · low quality
              </span>
            )}
          </small>
        </div>
        {selected ? (
          <div className="card-actions">
            <button
              className={
                "icon-btn" + (adjust || d.delay > 0 ? " is-tinted" : "")
              }
              title="Adjust delay"
              onClick={() => setAdjust(!adjust)}
            >
              <SlidersHorizontal />
            </button>
            <button
              className="icon-btn danger-hover"
              title="Remove output"
              disabled={app.opening}
              onClick={() => app.remove(d)}
            >
              <X />
            </button>
          </div>
        ) : (
          <button
            className="soft add-btn"
            disabled={app.opening}
            onClick={() => app.select(d)}
          >
            <Plus /> Add output
          </button>
        )}
      </div>

      {selected && (
        <div className="volume-panel mt-4">
          <button
            className={"icon-btn" + (d.muted ? " is-muted" : "")}
            title={d.muted ? "Unmute" : "Mute"}
            onClick={() => app.change({ ...d, muted: !d.muted })}
          >
            {d.muted ? <VolumeX /> : <Volume2 />}
          </button>
          <input
            aria-label={"Volume " + d.name}
            className={"grow min-w-0 slider" + (d.muted ? " slider-muted" : "")}
            style={{ "--val": pct } as CSSProperties}
            type="range"
            value={d.volume}
            onChange={(e) => app.change({ ...d, volume: +e.target.value })}
          />
          <b className={"vol-readout" + (d.muted ? " muted-text" : "")}>
            {d.volume}%
          </b>
        </div>
      )}

      {selected && app.active && online && (
        <div className="live-footer mt-3">
          <small className="grow signal-note">
            <Activity size={13} className={liveSignal ? "pulse-icon" : ""} />
            {status === "Signal detected"
              ? "Audio in CoHear"
              : status === "No signal"
                ? "Check the source and its volume."
                : status}
          </small>
          <button
            className="retry-btn"
            disabled={app.opening || status === "Opening"}
            onClick={() => app.retry(d)}
          >
            <RefreshCw /> Retry
          </button>
        </div>
      )}

      {adjust && (
        <label className="delay-drawer mt-3">
          <span className="delay-label">Delay</span>
          <input
            className="grow slider"
            style={{ "--val": delayPct } as CSSProperties}
            type="range"
            max="500"
            step="5"
            value={d.delay}
            onChange={(e) => app.change({ ...d, delay: +e.target.value })}
          />
          <span className="delay-readout">{d.delay} ms</span>
        </label>
      )}
    </article>
  );
}

function Dashboard() {
  const { devices, dark, recover, profiles } = app.config;
  const [panel, show] = useState("");
  const [name, setName] = useState("");
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function runUpdateCheck(manual = false) {
    if (!window.desktop.checkUpdate || checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const info = await window.desktop.checkUpdate();
      setUpdate(info);
      if (manual && info.available) setUpdateDismissed(false);
    } catch {
      if (manual) {
        setUpdate((prev) => ({
          current: prev?.current ?? "0.1.0",
          available: false,
          error: "Could not check for updates.",
        }));
      }
    } finally {
      setCheckingUpdate(false);
    }
  }

  useEffect(() => {
    void runUpdateCheck(false);
  }, []);
  const selected = devices.filter((d) => !app.system || d.id !== app.primary);
  const remaining = app.available
    .filter((a) => !app.system || a.id !== app.primary)
    .filter((a) => !devices.some((d) => d.id === a.id));
  const count = app.readings.length;
  const busy = app.opening || app.loading;
  const matching = profiles.find((p) => p.name === name.trim());
  const isLiveAudio =
    app.active && ((app.system && app.signal) || (!app.system && count > 0));

  return (
    <div className={dark ? "dark" : ""} id="app">
      <header>
        <nav className="row">
          <div className="brand-group">
            <img src={cohearIcon} alt="" className="logo" />
            <div className="brand-copy">
              <strong>CoHear</strong>
              <span className="edition-pill">Audio Studio</span>
            </div>
          </div>
          <div className="grow" />
          <div className="nav-actions">
            <button
              className="nav-btn"
              disabled={busy}
              onClick={() => show("Profiles")}
            >
              <Layers />
              Profiles
            </button>
            <button
              className="nav-btn icon-only"
              title="Switch theme"
              onClick={() => app.save({ dark: !dark })}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="nav-btn icon-only"
              title="Settings"
              onClick={() => show("Settings")}
            >
              <Settings />
            </button>
          </div>
        </nav>
      </header>

      <main>
        <section className={"hero" + (isLiveAudio ? " hero-live" : "")}>
          <svg
            aria-hidden="true"
            viewBox="0 0 480 145"
            className="hero-spectrum"
          >
            <defs>
              <linearGradient id="waveGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#c4b5fd" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#818cf8" stopOpacity="0.15" />
              </linearGradient>
            </defs>
            {Array.from({ length: 96 }, (_, i) => {
              const h =
                4 +
                Math.abs(
                  Math.sin(i * 0.085) * Math.cos(i * 0.14) * Math.sin(i * 1.8),
                ) *
                  118;
              return (
                <rect
                  key={i}
                  x={5 * i}
                  y={(145 - h) / 2}
                  width="3"
                  height={h}
                  rx="1.5"
                  fill="url(#waveGrad)"
                />
              );
            })}
          </svg>

          <div className="hero-status-pill">
            <span
              className={
                "status-beacon " +
                (isLiveAudio
                  ? "beacon-live"
                  : app.active || app.opening
                    ? "beacon-standby"
                    : "beacon-idle")
              }
            />
            <Radio size={15} />
            <span>
              {app.loading
                ? "Decoding"
                : app.opening
                  ? "Opening outputs"
                  : app.active
                    ? count
                      ? app.system
                        ? app.signal
                          ? "Sharing audio"
                          : "Sharing · quiet"
                        : count + " streaming"
                      : "Waiting for outputs"
                    : "Stopped"}{" "}
              · {selected.length} selected
            </span>
          </div>

          <h1 className="truncate" title={app.title}>
            {app.title}
          </h1>

          {!app.system && (
            <div className="hero-callout mb-5 text-sm">
              Local playback only. To hear VLC, YouTube or calls on both
              devices, share Windows audio.
            </div>
          )}
          {app.system && (
            <div className="hero-callout mb-5 text-sm">
              <div className="callout-title">
                <Speaker size={15} />
                <b>
                  {app.original
                    ? "Windows plays on " + app.original.name
                    : "Windows default output unavailable"}
                </b>
              </div>
              <div className="callout-sub">
                {app.active
                  ? "All sounds on this output are shared. Use Default in your player."
                  : app.targets.length
                    ? "Sharing is off. Start sharing to hear this output on your extra devices."
                    : "Add another output below, then start sharing."}
              </div>
            </div>
          )}

          <div className="row hero-actions">
            <button
              className={
                "primary" + (app.active || app.opening ? " is-active" : "")
              }
              disabled={
                app.loading ||
                (!app.active &&
                  !app.opening &&
                  (!app.targets.length || (app.system && !app.primary)))
              }
              onClick={() =>
                app.active || app.opening ? app.stop() : app.play()
              }
            >
              {app.active || app.opening ? (
                <>
                  <Square fill="currentColor" />
                  Stop
                </>
              ) : (
                <>
                  <Play fill="currentColor" />
                  {app.system ? "Start sharing" : "Play"}
                </>
              )}
            </button>
            <input
              hidden
              ref={file}
              type="file"
              accept="audio/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void app.load(f);
                e.target.value = "";
              }}
            />
            <button disabled={busy} onClick={() => file.current?.click()}>
              <FolderOpen />
              Local file
            </button>
            {!app.system && app.title !== "Test pulse" && (
              <button disabled={busy} onClick={() => app.load()}>
                Test pulse
              </button>
            )}
            {!app.system && (
              <button disabled={busy} onClick={() => app.share()}>
                Share Windows audio
              </button>
            )}
            {app.system && app.active && (
              <button
                disabled={busy || app.testing}
                onClick={() => app.testSound()}
              >
                {app.testing ? "Testing…" : "Check sound"}
              </button>
            )}
          </div>

          <small className="hero-privacy mt-4">
            <ShieldCheck size={14} />
            <span>
              Sharing includes all default audio. Video capture stops
              immediately. No mic or recording.
            </span>
          </small>
        </section>

        {update?.available && update.url && !updateDismissed && (
          <div className="update-bar row mt-5">
            <Download size={17} className="update-icon" />
            <span className="grow">
              <b>CoHear v{update.version}</b> is available on GitHub Releases.
            </span>
            <button
              className="soft update-btn"
              onClick={() => void window.desktop.openUpdate?.(update.url!)}
            >
              <Download /> Download update
            </button>
            <button
              className="icon-btn"
              title="Dismiss update"
              onClick={() => setUpdateDismissed(true)}
            >
              <X />
            </button>
          </div>
        )}

        {(app.notice || app.savingError) && (
          <div role="alert" className="notice-bar row mt-5">
            <AlertCircle size={17} className="notice-icon" />
            <span className="grow">{app.savingError || app.notice}</span>
            <button
              className="icon-btn"
              title="Dismiss"
              onClick={() => {
                app.notice = app.savingError = "";
                app.render();
              }}
            >
              <X />
            </button>
          </div>
        )}

        <div className="section-head">
          <h2>
            {app.system ? "Extra outputs" : "Local outputs"}{" "}
            <em>{selected.length}</em>
          </h2>
        </div>

        {selected.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {selected.map((d) => (
              <Device key={d.id} d={d} selected />
            ))}
          </div>
        ) : (
          <aside className="empty-state">
            <Headphones size={22} />
            <span>
              {app.system
                ? remaining.length
                  ? "Add a second speaker or headset below, then start sharing."
                  : "Connect another speaker or headset. Windows already plays on the main output."
                : "Add an output below to play the test pulse or a local file."}
            </span>
          </aside>
        )}

        <div className="section-head">
          <h2>
            Available devices <em>{remaining.length}</em>
          </h2>
          <button
            className="refresh-btn"
            disabled={app.scanning}
            onClick={app.scan}
          >
            <RefreshCw className={app.scanning ? "spin" : ""} /> Refresh
          </button>
        </div>

        <div className="grid gap-3">
          {remaining.map((d) => (
            <Device key={d.id} d={d} />
          ))}
        </div>
        {!remaining.length && (
          <aside className="empty-state">
            <Speaker size={22} />
            <span>
              {app.scanning
                ? "Scanning…"
                : app.available.length
                  ? "All detected outputs are selected."
                  : "No named outputs found. Connect a Windows playback device and refresh."}
            </span>
          </aside>
        )}
      </main>

      {panel && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => show("")}
        >
          <div className="modal-header row mb-5">
            <span className="tile modal-icon">
              {panel === "Settings" ? (
                <Settings size={18} />
              ) : (
                <Layers size={18} />
              )}
            </span>
            <strong className="grow">{panel}</strong>
            <button
              className="icon-btn"
              title="Close"
              onClick={() => show("")}
            >
              <X />
            </button>
          </div>

          {panel === "Settings" ? (
            <div className="modal-body">
              <label className="setting-card">
                <input
                  type="checkbox"
                  checked={recover}
                  onChange={() => app.save({ recover: !recover })}
                />
                <span>
                  <b>Retry missing outputs during playback</b>
                  <small className="block mt-0.5">
                    Automatically reconnect selected devices if they return.
                  </small>
                </span>
              </label>

              <p>
                Playback always starts manually. Use the sliders icon on an
                output to delay it by up to 500 ms.
              </p>

              <div className="diagnostics-block">
                <b>Timing diagnostics</b>
                <p className="mt-1 mb-3">
                  Browser latency and clock offset estimates exclude manual
                  delay and may miss Bluetooth buffering.
                </p>
                {app.readings.length ? (
                  <div className="readings-list">
                    {app.readings.map((r, i) => (
                      <div className="reading-item" key={i}>
                        <b className="truncate block">{r.name}</b>
                        <small>
                          {r.latency} ms latency ·{" "}
                          {app.system
                            ? "live stream"
                            : (r.offset ?? "—") + " ms offset"}
                        </small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="reading-empty">
                    No active streams. Start sharing or playback to inspect live
                    timing.
                  </div>
                )}
              </div>

              <div className="diagnostics-block">
                <div className="row">
                  <div className="grow min-w-0">
                    <b>Updates</b>
                    <small className="block mt-0.5">
                      {update?.store
                        ? "Updates are managed by Microsoft Store."
                        : checkingUpdate
                        ? "Checking GitHub Releases…"
                        : update?.available
                          ? `CoHear v${update.version} is ready to download (current: v${update.current}).`
                          : update?.error
                            ? update.error
                            : `You are on CoHear v${update?.current ?? "0.1.0"}.`}
                    </small>
                  </div>
                  {update?.store ? null : update?.available && update.url ? (
                    <button
                      className="soft"
                      onClick={() =>
                        void window.desktop.openUpdate?.(update.url!)
                      }
                    >
                      <Download /> Download update
                    </button>
                  ) : (
                    <button
                      className="retry-btn"
                      disabled={checkingUpdate}
                      onClick={() => void runUpdateCheck(true)}
                    >
                      <RefreshCw className={checkingUpdate ? "spin" : ""} /> Check
                      for updates
                    </button>
                  )}
                </div>
              </div>

              <small className="modal-footnote">
                CoHear v{update?.current ?? "0.1.0"} · Windows audio preview
              </small>
            </div>
          ) : (
            <div className="modal-body">
              <div className="row">
                <input
                  className="grow"
                  type="text"
                  placeholder="Profile name"
                  maxLength={48}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <button
                  className="soft save-btn"
                  disabled={
                    !name.trim() ||
                    !devices.length ||
                    (!matching && profiles.length >= 30)
                  }
                  onClick={() => {
                    app.save({
                      profiles: [
                        ...profiles.filter((p) => p !== matching),
                        { name: name.trim(), devices },
                      ],
                    });
                    setName("");
                  }}
                >
                  {matching ? "Update" : "Save"}
                </button>
              </div>
              <p>
                Save selected outputs, volumes, mutes and delays. Loading a
                profile stops playback.
              </p>
              <div className="profiles-list">
                {profiles.map((p) => (
                  <div className="profile-row row" key={p.name}>
                    <div className="grow min-w-0">
                      <b className="block truncate">{p.name}</b>
                      <small>{p.devices.length} outputs</small>
                    </div>
                    <button
                      className="soft load-btn"
                      onClick={() => {
                        app.restore(p);
                        show("");
                      }}
                    >
                      Load
                    </button>
                    <button
                      className="icon-btn danger-hover"
                      title="Delete profile"
                      onClick={() =>
                        app.save({ profiles: profiles.filter((x) => x !== p) })
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </dialog>
      )}
    </div>
  );
}

const root = createRoot(document.getElementById("root")!);
window.desktop
  .load()
  .then(async (state) => {
    if (state.probe)
      return window.desktop.report(JSON.stringify(await probe()));
    app = new Studio(state.data, () => {
      document.title = app.router.live
        ? "Sharing Windows audio · CoHear"
        : "CoHear";
      root.render(<Dashboard />);
    });
    app.init();
  })
  .catch((e) => root.render(<p>Unable to start CoHear. {String(e)}</p>));
