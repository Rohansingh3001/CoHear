import {
  cpSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  statSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, basename } from "node:path";
import { createHash } from "node:crypto";
if (process.platform !== "win32" || process.arch !== "x64")
  throw Error("Build this preview on Windows x64");
const { name, version, main } = JSON.parse(
  readFileSync("package.json", "utf8"),
);
const out = resolve("site/downloads");
mkdirSync(out, { recursive: true });
mkdirSync(".preview", { recursive: true });
const stage = mkdtempSync(".preview/build-");
const root = stage + "/CoHear";
const app = root + "/resources/app";
cpSync("node_modules/electron/dist", root, {
  recursive: true,
  filter: (p) => basename(p) !== "default_app.asar",
});
renameSync(root + "/electron.exe", root + "/CoHear.exe");
mkdirSync(app + "/desktop", { recursive: true });
writeFileSync(
  app + "/package.json",
  JSON.stringify({ name, version, main, productName: "CoHear" }),
);
for (const file of ["main.cjs", "preload.cjs", "validate.cjs", "update.cjs", "icon.ico", "icon.png"])
  cpSync("desktop/" + file, app + "/desktop/" + file);
cpSync("dist", app + "/dist", { recursive: true });
cpSync("tests/smoke.cjs", app + "/tests/smoke.cjs");
writeFileSync(
  root + "/Notices.txt",
  ["lucide-react", "react", "react-dom", "scheduler", "tailwindcss"]
    .map(
      (pkg) =>
        pkg + "\n" + readFileSync("node_modules/" + pkg + "/LICENSE", "utf8"),
    )
    .join("\n\n"),
);
writeFileSync(
  root + "/Start here.txt",
  `CoHear ${version} | Windows x64 test build

Extract the entire ZIP before running CoHear.exe. Keep all included files together. This preview is unsigned.

Connect your headphones or speakers in Windows. Use the Windows default as the output in your player. In CoHear, choose Add output for another device and Start sharing. Check sound sends three pulses through the live path.

All default output audio including calls and notifications is shared. Share only with permission. Screen video stops immediately. No microphone, recording or upload. Stop sharing when finished. Protected content may be silent. Bluetooth delay and simultaneous playback depend on your hardware. Confirmed working with two Bluetooth headsets at the same time when Windows exposes both as separate outputs.`,
);
const file = "CoHear-" + version + "-win-x64.zip";
execFileSync("tar.exe", [
  "-a",
  "-cf",
  out + "/" + file,
  "-C",
  stage,
  "CoHear",
]);
const hash = createHash("sha256")
  .update(readFileSync(out + "/" + file))
  .digest("hex");
writeFileSync(out + "/" + file + ".sha256", hash + "  " + file + "\n");
console.log(root, statSync(out + "/" + file).size, hash);
