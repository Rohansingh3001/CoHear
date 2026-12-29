# CoHear Privacy Policy

CoHear is open-source Windows software that runs locally on your PC.

- **No recording or audio uploads**: CoHear processes Windows loopback audio and local audio files strictly in memory on your device. No audio, screen frames, or microphone input are recorded, saved to disk, or transmitted. Video tracks opened for Windows loopback access are stopped and discarded immediately.
- **No analytics or telemetry**: CoHear collects no usage tracking, telemetry, or personal data.
- **Local storage**: CoHear stores only output device names/IDs, volume, mute, delay settings, theme preference, and saved profiles in a local SQLite database under Electron `userData`.
- **Update checks**: Microsoft Store builds receive updates through the Microsoft Store. Standalone builds optionally query the public GitHub Releases API (`https://api.github.com/repos/Rohansingh3001/CoHear/releases/latest`) to check whether a newer release is available.
- **Distribution**: Signed Windows packages are distributed via the [Microsoft Store](https://apps.microsoft.com/detail/9N7L696L7Q39), with source code under the MIT License at [github.com/Rohansingh3001/CoHear](https://github.com/Rohansingh3001/CoHear).
