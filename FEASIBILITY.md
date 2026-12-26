# MultiCast feasibility report

**Decision on 26 December 2026** — Windows sharing and local playback are available for evaluation. Hold the full MVP and installer pending wider hardware and listening tests.

## A · Discovery

On Windows build 26300, Electron 45.8.2 exposed Speaker (Realtek(R) Audio) and Headphones (Rockerz 371) (Bluetooth). Windows also listed a hands-free profile for the same headset. Only named audiooutput entries with explicit IDs are offered. Default and communications aliases are excluded. Bluetooth classification relies on the label. Battery and pairing state are unavailable. The permission check for the local window allows audio device metadata. No microphone stream is requested.

The dashboard test selected an actual endpoint, muted it, changed theme, saved a profile, reopened SQLite, reloaded the page and removed and restored the selection. Physical hotplug remains untested. Unit tests exercise disappearance, replacement ID, retry, sink-open rejection and a stalled clock.

## B · Concurrent routing

[Chromium sink selection](https://developer.chrome.com/blog/audiocontext-setsinkid/) supports explicit output IDs for separate AudioContexts. This avoided adding an audio library. Each context selected its requested sink, resumed and advanced during a shared 48 kHz pulse loop. The experiment measured post-gain signal inside each Web Audio graph before the output driver.

| Phase | Realtek peak | Rockerz peak | Realtek clock (s) | Rockerz clock (s) |
| --- | ---: | ---: | ---: | ---: |
| Both at 50% | 0.03999 | 0.03998 | 1.896 | 1.880 |
| Realtek muted | 0 | 0.03998 | 3.755 | 3.741 |
| Rockerz muted | 0.03999 | 0 | 5.589 | 5.581 |

Both routes stayed open for the short run. This supports independent graph gain and simultaneous sink operation. Audible delivery, sustained stability, local file playback on hardware and two simultaneous Bluetooth radios remain unverified. The final Electron sample showed about 435 MiB summed process working sets including shared pages. The only nonzero CPU reading was 0.21% for the browser process. A single sample cannot establish sustained resource cost.

## C · Windows mix

[Electron session capture](https://www.electronjs.org/docs/latest/api/session#sessetdisplaymediarequesthandlerhandler-opts) documents Windows loopback. [Microsoft loopback recording](https://learn.microsoft.com/en-us/windows/win32/coreaudio/loopback-recording) describes endpoint mixes and protected content constraints. The Windows preview uses a user-initiated display request with loopback. It immediately drops the required video track and attaches the live audio stream to each extra sink through a MediaStreamAudioSourceNode. No audio is saved. The original default output is excluded by device identity. Unknown default identity blocks startup. A detected default change ends sharing.

On this host, Windows played through Rockerz 371 Bluetooth headphones. The Realtek speaker graph detected a two-second tone via Windows loopback and returned to quiet after the tone. The Stop action ended the session. This test measured a software signal from a separate default AudioContext. It did not verify actual acoustic delivery, protected content, VLC, browser video, meetings or long sessions. Other applications must use the same default output. All audible notifications and calls on that endpoint are potentially included.

## D · Timing

For local playback only, the scheduler uses a common performance clock with 300 ms lead time. Each output gets its own source, delay and gain. A returning route starts at the elapsed loop position. The diagnostics estimate offset in ms as (output context time − scheduled start) × 1000 + shared epoch − output performance timestamp. This measures graph timing before manual compensation. There is no automatic drift correction.

Three samples gave Realtek −70 ms and Rockerz −57 ms, a **13 ms estimated clock difference**. Chromium reported output latencies of 54–55 ms and 51–52 ms respectively. Bluetooth processing after the reported timestamp may dominate the actual sound delay. The short sample cannot establish a drift bound or an acoustic synchronization target.

## Remaining release checks

Use two distinct Bluetooth speakers on Windows 10 and 11. Verify both by listening and muting each in turn. Measure matched-distance pulse arrivals with an external two-channel recorder at startup and periodically over at least 30 minutes. At 48 kHz divide the sample difference by 48 for milliseconds. Compare median and worst offsets before and after delaying the earlier speaker. Record dropouts and clock changes. Disconnect and reconnect one device during playback, check the other for interruptions, and repeat with automatic recovery disabled. Repeat on a short local file. Publish supported device combinations and limits only after these checks.

## Follow-up on one silent Bluetooth output

The supplied screenshot showed the idle local playback view. The saved Rockerz and Noise outputs were unmuted at 61% and 62%. Noise TWO was offline during investigation, so the original two-headset problem could not be reproduced. The updated app keeps the sound check inside live sharing, requests the selected sink at context creation, samples each output after gain and supports independent retry.

The repeat direct probe detected peaks near 0.040 on both Rockerz and Realtek, then zero on each muted route in turn. Chromium reported 391–392 ms latency on Rockerz versus 54–55 ms on Realtek in this run. Timing estimates varied considerably from the initial run. The live test used Rockerz as Windows default and Realtek as the extra output. Reopening the extra route, detecting the test signal, returning to silence and stopping passed. Neither measurement verifies audible playback on Noise TWO and Rockerz together.
