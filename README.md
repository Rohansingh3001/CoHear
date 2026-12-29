# CoHear

Windows desktop feasibility build · Windows audio sharing preview

In PowerShell in D:\BT run `npm.cmd start`. The dependencies are installed in this workspace. For a clean checkout use Node 24, run `npm.cmd ci --ignore-scripts`, then `node node_modules/electron/install.js` before starting.

1. Connect two outputs. Windows keeps playing through the default one shown in CoHear. Keep VLC, the browser or your meeting app set to that same output. For meetings check the speaker setting separately from the microphone.
2. Choose **Add output** for each additional listener and press **Start sharing**. Keep controlling play, pause and seeking in the original app. Use **Stop** to end the copy. The main output stays under Windows control.
3. All sounds on the main output, including notifications and calls, may be heard on the extra devices. Share only with permission. Electron briefly opens a screen track for system audio access. CoHear stops and discards video immediately and never requests a microphone. Use headphones in calls to avoid acoustic echo. Protected audio may be silent. Bluetooth and capture delay may affect lip-sync. Manual delay can only make an extra output later.
4. While sharing, press **Check sound** to play three short pulses through Windows. Listen on both devices. **Signal detected** means samples reached the extra output's software graph. **No signal** during a pause is normal. If it persists during playback, check the player uses the shown Windows output, unmute the extra device, and click **Retry**. If the graph shows signal but the headset stays silent, check the headset volume and Windows output mixer. **Local file** switches to looping file playback. Press **Share Windows audio** to return to live sharing.
5. **Profiles** saves the current outputs by name. Enter the same profile name to update it. Loading stops playback. The last selection returns after a restart. Missing devices stay marked disconnected until their identifier and label match again. Remove a stale entry and add its replacement manually.

A device marked **Sharing off** is selected but inactive. Check the physical outputs by ear. Windows volume, device sleep, Bluetooth codec buffering and adapter limits still apply. The sharing indicator samples the extra outputs after mute and volume adjustments. A changed Windows default or loss of all extra routes ends sharing.

## Checks

- After building, `node desktop/launch.cjs --live-test` briefly mirrors all Windows default audio to the first extra output, retries the output and plays three short pulses. Use only on a quiet desktop with no private sounds. The check requires the signal to drop to silence afterward.

- `npm.cmd test` runs validation and routing unit tests. Only tests use device doubles.
- `npm.cmd run smoke` opens a hidden window, requires a named output, and checks the dashboard against a temporary SQLite database without starting audio.
- `npm.cmd run probe` plays quiet pulses for roughly six seconds on the first two named outputs prioritizing Bluetooth and excluding Headset and Hands-Free labels. Review the reported names before interpreting them as distinct hardware. Standard output includes names, clock readings, linear signal peaks and process samples. Do not publish the log without checking it for identifying information.
- `npm.cmd run build` type checks and builds the renderer. Vite may warn about Lucide's React server directives. The renderer runs entirely on the client.

## Implementation and dependency review

The React dashboard calls Studio in src/studio.ts. src/audio.ts controls Chromium audio nodes. Native Web Audio rendering runs outside React. Files are decoded completely in memory, so use short clips. The 64 MiB file limit does not bound decoded PCM size. No recording, file paths, pairing credentials or audio are written to SQLite. Device names, IDs, profiles and preferences are stored as one validated JSON snapshot under Electron userData. The local page uses a sandboxed preload, an isolated context, a restrictive content policy and sender checks.

Direct packages were checked against npm repository metadata and pinned. package-lock.json records transitive packages and integrity hashes. Initial npm install audit reported zero known vulnerabilities. This was a metadata and usage review, not an independent source audit.

| Packages | Purpose and scope |
| --- | --- |
| electron | Desktop runtime, sandbox, bundled Chromium and Node SQLite. Only Electron's runtime download was explicitly run. |
| react, react-dom, lucide-react | Local rendering, controls and SVG icons |
| vite, tailwindcss, @tailwindcss/vite | Build and CSS generation |
| typescript, @types/node, @types/react, @types/react-dom | Static checks and declarations |

No native audio package or driver was added. The desktop host and preload are CommonJS JavaScript. Audio, state and UI are TypeScript. See [the feasibility report](FEASIBILITY.md) before release.

## Local preview website

Open [site/index.html](site/index.html) directly or run `npm.cmd run site` for a localhost preview. Keep the entire site directory together, including downloads. The page uses local Archivo Black and DM Sans WOFF2 files from Fontsource 6.0.0 under the OFL and Lucide icons. Licenses are in site/assets.

On Windows x64, `npm.cmd run package:preview` builds the app and generates the unsigned, portable ZIP and SHA-256 file under site/downloads. Packaging uses the installed Electron runtime, Windows tar and a new staging directory under .preview. When changing versions, update the static page's version, download links and size. Run `node_modules\.bin\electron.cmd tools/check-site.cjs` in an Electron-capable shell to check responsive layout and links.

## License, Privacy & Distribution

- **License**: Released under the [MIT License](LICENSE).
- **Privacy Policy**: CoHear runs locally on your PC. It never records, saves, or uploads audio, never requests microphone access, and stores only output device names/IDs, volume/delay settings, and saved profiles in a local SQLite database. Microsoft Store builds manage updates through the Store; standalone builds optionally query GitHub Releases (`api.github.com/repos/Rohansingh3001/CoHear/releases/latest`) to check for newer versions.
- **Distribution**: Available as a Microsoft-signed package on the [Microsoft Store](https://apps.microsoft.com/detail/9N7L696L7Q39) (see [MSIX.md](MSIX.md) for Store packaging). Standalone Windows artifacts are built via [.github/workflows/release.yml](.github/workflows/release.yml).
