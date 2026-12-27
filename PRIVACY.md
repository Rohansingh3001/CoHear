# CoHear Privacy Policy

CoHear is open-source Windows software that runs locally on your PC.

- **No recording or audio uploads**: CoHear processes Windows loopback audio and local audio files strictly in memory on your device. No audio, screen frames, or microphone input are recorded, saved to disk, or transmitted. Video tracks opened for Windows loopback access are stopped and discarded immediately.
- **No analytics or telemetry**: CoHear collects no usage tracking, telemetry, or personal data.
- **Local storage**: CoHear stores only output device names/IDs, volume, mute, delay settings, theme preference, and saved profiles in a local SQLite database under Electron `userData`.
- **Update checks**: The desktop app optionally queries the public GitHub Releases API (`https://api.github.com/repos/Rohansingh3001/CoHear/releases/latest`) to check whether a newer release is available.
- **Code signing**: Free code signing on Windows is provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).
