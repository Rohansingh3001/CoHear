const { app, BrowserWindow } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");
const assert = require("node:assert/strict");
app.commandLine.appendSwitch("force-device-scale-factor", "1");
app
  .whenReady()
  .then(async () => {
    fs.mkdirSync(".preview", { recursive: true });
    const win = new BrowserWindow({
      show: false,
      frame: false,
      width: 1440,
      height: 980,
      webPreferences: { offscreen: true, backgroundThrottling: false },
    });
    const wc = win.webContents;
    let frame;
    wc.on("paint", (_, rect, image) => {
      frame = image;
    });
    const js = (s) => wc.executeJavaScript(s);
    await win.loadFile(path.resolve("site/index.html"));
    await js("document.fonts.ready.then(()=>true)");
    const links = await js(
      "Array.from(document.querySelectorAll('a[download]'),a=>a.getAttribute('href'))",
    );
    assert.equal(links.length, 4);
    for (const url of links)
      if (/^https:\/\/github\.com\/Rohansingh3001\/CoHear\/releases\/download\//.test(url))
        assert.ok(url.endsWith("CoHear-0.1.0-win-x64-setup.exe") || url.endsWith("CoHear-0.1.0-win-x64-setup.exe.sha256"));
      else assert.ok(fs.statSync(path.join("site", url)).size > 10);
    for (const width of [1440, 1024, 851, 768, 741, 540, 390, 320]) {
      win.setContentSize(width, 980);
      await new Promise((r) => setTimeout(r, 500));
      const result = await js(
        `({w:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,fonts:[...document.fonts].map(f=>f.status),img:[...document.images].every(i=>i.naturalWidth>0),band:document.querySelector('.band div').scrollWidth-innerWidth})`,
      );
      console.log(width, result);
      if ([1440, 390, 768].includes(width))
        fs.writeFileSync(
          ".preview/site-" + width + ".png",
          (
            frame ??
            (await wc.capturePage(
              { x: 0, y: 0, width, height: 980 },
              { stayHidden: true },
            ))
          ).toPNG(),
        );
      assert.ok(result.img && result.overflow <= 0 && result.w === width);
      if (width < 850)
        assert.ok(
          await js(
            "(()=>{const b=document.querySelector('#toggle');b.click();const ok=document.querySelector('nav').offsetHeight>0;b.click();return ok})()",
          ),
        );
    }
    assert.ok(
      await js(
        "document.querySelector('summary').click();document.querySelector('details').open",
      ),
    );
    console.log("Links, responsive widths, menu and FAQ OK");
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
