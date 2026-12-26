const assert = require("node:assert/strict");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async (win) => {
  const run = (s) => win.webContents.executeJavaScript(s, true);
  const body = () => run("document.body.innerText");
  const click = async (label) => {
    await run(
      "Array.from(document.querySelectorAll('button')).find(b=>b.innerText.trim()===" +
        JSON.stringify(label) +
        ").click()",
    );
    await wait(250);
  };
  await wait(900);
  console.log(await body());
  await click("Add output");
  await click("Start sharing");
  await wait(2000);
  console.log(await body());
  assert.match(await body(), /Sharing/);
  await click("Retry");
  await wait(800);
  await click("Check sound");
  await wait(1400);
  const text = await body();
  console.log(text);
  await wait(2700);
  const after = await body();
  await click("Stop");
  assert.match(text, /Sharing audio/);
  assert.match(text, /Signal detected/);
  assert.match(after, /No signal/);
  assert.match(after, /Sharing · quiet/);
  assert.match(await body(), /Stopped/);
  console.log("PASS Windows loopback signal, silence and stop");
};
