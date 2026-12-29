# CoHear for Microsoft Store

Build on Windows x64 with Node 24, the installed project dependencies (including Electron), and the x64 MakeAppx tool from the Windows SDK. The script checks PATH, Windows Kits and .preview/sdk/bin/<version>/x64. This workspace uses Microsoft.Windows.SDK.BuildTools 10.0.26100.9457 extracted under .preview/sdk.

## Build for submission

Run `npm.cmd run dist:msix` from the repository root. The default build uses the public Partner Center identity in `tools/package-msix.ps1`. Keep this identity stable across updates.

- Store ID `9N7L696L7Q39`
- Package family `RohanSingh.CoHear_qf0k4jhsgn7dc`
- Publisher display name `RohanSingh`

In CoHear's Partner Center draft, open **Packages** and upload only `release/CoHear-<version>-win-x64-store.msix`. Wait for validation and save. Keep the SHA-256 file for local verification. Microsoft signs the package for Store distribution. Building locally does not submit or publish anything.

For a separate local test identity, run `npm.cmd run dist:msix -- -Preview`. Do not submit the preview file. Both outputs are unsigned and require a trusted signature for normal installation.

The MSIX version adds one to the application major version and appends a zero for the Store revision. CoHear 0.1.0 becomes 1.1.0.0. Increase the app version for each new submission.

CoHear requests runFullTrust to run its Electron desktop process, access Windows system audio and route playback to selected devices. Test the Store installation on Windows with two outputs, including start, stop, tray exit and profile persistence. Confirm the Updates section points to Microsoft Store and does not offer a GitHub installer.
