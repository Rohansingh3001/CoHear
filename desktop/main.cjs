const { app, BrowserWindow, session, ipcMain, Tray, Menu, nativeImage, shell } = require("electron");
const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { checkForUpdate, isAllowedUrl } = require("./update.cjs");
const liveTest = process.argv.includes("--live-test");
const smoke = liveTest || process.argv.includes("--smoke");
const probe = process.argv.includes("--probe");
const url = pathToFileURL(path.join(__dirname, "../dist/index.html")).href;
let win, tray;
app.whenReady().then(async () => {
  const location = probe
    ? ":memory:"
    : path.join(
        smoke
          ? require("node:fs").mkdtempSync(
              path.join(app.getPath("temp"), "cohear-test-"),
            )
          : app.getPath("userData"),
        "settings.sqlite",
      );
  let db = new DatabaseSync(location);
  db.exec(
    "CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, data TEXT NOT NULL)",
  );
  win = new BrowserWindow({
    width: 1100,
    height: 810,
    minWidth: 760,
    minHeight: 620,
    icon: path.join(__dirname, "icon.ico"),
    show: !probe && !smoke,
    autoHideMenuBar: true,
    backgroundColor: "#0b0c12",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  const wc = win.webContents;
  const trusted = (e) =>
    e.sender === wc &&
    e.senderFrame === wc.mainFrame &&
    e.senderFrame.url === url;
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  wc.on("will-navigate", (e) => e.preventDefault());
  // Only the packaged top-level page can request system audio on a gesture.
  const ownPage = (w) => w === wc && w.getURL() === url;
  session.defaultSession.setDisplayMediaRequestHandler(
    async (request, respond) => {
      if (
        !request.userGesture ||
        !request.audioRequested ||
        !request.videoRequested ||
        request.frame !== wc.mainFrame ||
        !ownPage(wc)
      )
        return respond({});
      try {
        const [screen] = await require("electron").desktopCapturer.getSources({
          types: ["screen"],
          thumbnailSize: { width: 0, height: 0 },
        });
        if (
          !screen ||
          wc.isDestroyed() ||
          request.frame !== wc.mainFrame ||
          !ownPage(wc)
        )
          return respond({});
        respond({ video: screen, audio: "loopback" });
      } catch {
        respond({});
      }
    },
  );
  session.defaultSession.setPermissionCheckHandler(
    (w, p, o, d) =>
      w === wc &&
      w.getURL() === url &&
      (p === "display-capture" || (p === "media" && d.mediaType === "audio")),
  );
  session.defaultSession.setPermissionRequestHandler((w, p, done, d) =>
    done(ownPage(w) && p === "display-capture" && d.isMainFrame),
  );
  ipcMain.handle("load", (e) => {
    if (!trusted(e)) throw Error("Invalid caller");
    return {
      probe,
      data: db.prepare("SELECT data FROM settings WHERE id=1").get()?.data,
    };
  });
  ipcMain.handle("save", (e, data) => {
    if (!trusted(e) || typeof data !== "string" || data.length > 200000)
      throw Error("Invalid settings");
    require("./validate.cjs")(JSON.parse(data));
    db.prepare("INSERT OR REPLACE INTO settings VALUES(1,?)").run(data);
  });
  ipcMain.handle("check-update", async (e) => {
    if (!trusted(e)) throw Error("Invalid caller");
    const current = app.getVersion();
    if (process.windowsStore) return { current, available: false, store: true };
    if (probe || smoke) return { current, available: false };
    return checkForUpdate(current);
  });
  ipcMain.handle("open-update", async (e, target) => {
    if (process.windowsStore || !trusted(e) || !isAllowedUrl(target)) throw Error("Invalid update URL");
    await shell.openExternal(target);
  });
  if (probe) {
    const timeout = setTimeout(() => app.exit(2), 30000);
    wc.on("console-message", (e) => console.log(e.message));
    ipcMain.handle("report", (e, result) => {
      if (!trusted(e) || typeof result !== "string" || result.length > 50000)
        throw Error("Invalid report");
      const report = JSON.parse(result);
      report.processes = app
        .getAppMetrics()
        .map((m) => [m.type, m.cpu.percentCPUUsage, m.memory.workingSetSize]);
      console.log(JSON.stringify(report));
      clearTimeout(timeout);
      app.exit(report.error ? 1 : 0);
    });
    app.getAppMetrics();
  }
  await win.loadURL(url);
  if (!probe && !smoke) {
    const trayIcon = nativeImage
      .createFromPath(path.join(__dirname, "icon.png"))
      .resize({ width: 16, height: 16 });
    tray = new Tray(trayIcon);
    tray.setToolTip("CoHear");
    tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: "Open CoHear",
          click: () => {
            if (!win || win.isDestroyed()) return;
            if (win.isMinimized()) win.restore();
            win.show();
            win.focus();
          },
        },
        { type: "separator" },
        { label: "Quit", click: () => app.quit() },
      ]),
    );
    tray.on("click", () => {
      if (!win || win.isDestroyed()) return;
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    });
  }
  if (smoke)
    require(liveTest ? "../tests/live.cjs" : "../tests/smoke.cjs")(win, () => {
      db.close();
      db = new DatabaseSync(location);
    })
      .then(() => app.exit(0))
      .catch((e) => {
        console.error(e);
        app.exit(1);
      });
});
app.on("window-all-closed", () => app.quit());
