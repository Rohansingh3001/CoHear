import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  isNewer,
  isAllowedUrl,
  evaluateRelease,
  checkForUpdate,
} = require("../desktop/update.cjs");

test("semver comparison handles v-prefixes and rejects prereleases", () => {
  assert.equal(isNewer("v0.2.0", "0.1.0"), true);
  assert.equal(isNewer("v1.0.0", "0.9.9"), true);
  assert.equal(isNewer("v0.1.0", "0.1.0"), false);
  assert.equal(isNewer("v0.0.9", "0.1.0"), false);
  assert.equal(isNewer("v0.2.0-beta.1", "0.1.0"), false);
});

test("evaluateRelease prefers trusted win-x64-setup.exe asset", () => {
  const result = evaluateRelease(
    {
      tag_name: "v0.2.0",
      draft: false,
      prerelease: false,
      html_url: "https://github.com/Rohansingh3001/CoHear/releases/tag/v0.2.0",
      assets: [
        {
          name: "CoHear-0.2.0-win-x64-portable.exe",
          browser_download_url:
            "https://github.com/Rohansingh3001/CoHear/releases/download/v0.2.0/CoHear-0.2.0-win-x64-portable.exe",
        },
        {
          name: "CoHear-0.2.0-win-x64-setup.exe",
          browser_download_url:
            "https://github.com/Rohansingh3001/CoHear/releases/download/v0.2.0/CoHear-0.2.0-win-x64-setup.exe",
        },
      ],
    },
    "0.1.0",
  );
  assert.deepEqual(result, {
    current: "0.1.0",
    available: true,
    version: "0.2.0",
    url: "https://github.com/Rohansingh3001/CoHear/releases/download/v0.2.0/CoHear-0.2.0-win-x64-setup.exe",
  });
});

test("evaluateRelease rejects untrusted URLs, drafts and prereleases", () => {
  assert.equal(
    isAllowedUrl("https://evil.example.com/CoHear-0.2.0-win-x64-setup.exe"),
    false,
  );
  assert.deepEqual(
    evaluateRelease(
      {
        tag_name: "v0.2.0",
        prerelease: true,
        html_url: "https://github.com/Rohansingh3001/CoHear/releases/tag/v0.2.0",
      },
      "0.1.0",
    ),
    { current: "0.1.0", available: false },
  );
  assert.deepEqual(
    evaluateRelease(
      {
        tag_name: "v0.2.0",
        html_url: "https://evil.example.com/release",
        assets: [
          {
            name: "CoHear-0.2.0-win-x64-setup.exe",
            browser_download_url: "https://evil.example.com/setup.exe",
          },
        ],
      },
      "0.1.0",
    ),
    { current: "0.1.0", available: false },
  );
});

test("checkForUpdate handles HTTP errors and network failures gracefully", async () => {
  const httpFail = await checkForUpdate("0.1.0", async () => ({
    ok: false,
    status: 503,
  }));
  assert.equal(httpFail.available, false);
  assert.match(httpFail.error, /503/);

  const netFail = await checkForUpdate("0.1.0", async () => {
    throw Error("offline");
  });
  assert.equal(netFail.available, false);
  assert.match(netFail.error, /Could not reach GitHub/);
});
