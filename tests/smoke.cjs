const assert = require("node:assert/strict");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
module.exports = async (win, reopen) => {
  const wc = win.webContents;
  const run = (s) => wc.executeJavaScript(s);
  const click = async (label) => {
    await run(
      "Array.from(document.querySelectorAll('button')).find(b=>b.innerText.trim()===" +
        JSON.stringify(label) +
        "||b.title===" +
        JSON.stringify(label) +
        ").click()",
    );
    await wait(150);
  };
  await wait(1200);
  console.log(await run("document.body.innerText"));

  await click("Add output");
  await click("Mute");
  await click("Switch theme");
  await click("Profiles");
  await run(
    "(()=>{const el=document.querySelector('input[type=text]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'Desk');el.dispatchEvent(new Event('input',{bubbles:true}))})()",
  );
  await wait(100);
  await click("Save");
  await click("Close");
  reopen();
  await win.loadURL(wc.getURL());
  await wait(800);

  assert.equal(
    await run("!!document.querySelector('.dark button[title=Unmute]')"),
    true,
  );
  await click("Remove output");
  await click("Profiles");
  await click("Load");
  assert.equal(
    await run("!!document.querySelector('button[title=Unmute]')"),
    true,
  );
  console.log("PASS SQLite reopen, theme, mute and profile restore");
};
