import test from "node:test";
import assert from "node:assert/strict";
import { Studio } from "../src/studio.ts";
import { Router, endpoints } from "../src/audio.ts";
// Unit doubles exercise failure branches only. No hardware claims.
globalThis.window = globalThis;
globalThis.AudioBuffer = class {
  getChannelData() {
    return new Float32Array(48000);
  }
};
globalThis.AudioContext = class {
  state = "running";
  currentTime = 1;
  createGain() {
    return { connect: (n) => n, gain: { setTargetAtTime() {} } };
  }
  createDelay() {
    return { ...this.createGain(), delayTime: { setTargetAtTime() {} } };
  }
  createAnalyser() {
    return this.createGain();
  }
  createMediaStreamSource() {
    return this.createGain();
  }
  createBufferSource() {
    return { ...this.createGain(), start() {} };
  }
  async setSinkId(id) {
    if (id === "bad") throw Error();
    this.sinkId = id;
  }
  async resume() {}
  addEventListener() {}
  async close() {
    this.state = "closed";
  }
  getOutputTimestamp() {
    return {};
  }
};
const device = (id) => ({ id, name: id, volume: 50, delay: 0, muted: false });
test("one failed open and one stalled clock leave healthy route intact", async () => {
  const errors = [];
  const router = new Router((id, s) => errors.push(s));
  await router.start(["a", "b", "bad"].map(device), { duration: 10 });
  assert.equal(router.routes.size, 2);
  assert.ok(errors.includes("Open failed"));
  const b = router.routes.get("b");
  b.last = b.ctx.currentTime;
  b.changed = -3000;
  router.sample();
  assert.equal(b.ctx.state, "closed");
  assert.equal(router.routes.size, 1);
  assert.equal(router.routes.get("a").ctx.state, "running");
  router.stop();
  assert.equal(router.routes.size, 0);
});
test("device removal, identity check, recovery and stop", async () => {
  let ids = ["a", "b"];
  Object.defineProperty(navigator, "mediaDevices", {
    value: {
      enumerateDevices: async () =>
        ids.map((id) => ({ kind: "audiooutput", label: id, deviceId: id })),
    },
  });
  const studio = new Studio(undefined, () => {});
  await studio.scan();
  studio.config.devices = studio.available;
  studio.system = false;
  await studio.play();
  const original = studio.router.routes.get("a");
  ids = ["a"];
  await studio.scan();
  assert.equal(studio.router.routes.size, 1);
  ids = ["a", "c"];
  await studio.scan();
  assert.equal(studio.router.routes.size, 1);
  ids = ["a", "b"];
  await studio.scan();
  assert.equal(studio.router.routes.size, 2);
  assert.equal(original, studio.router.routes.get("a"));
  studio.stop();
  await studio.scan();
  assert.equal(studio.router.routes.size, 0);
});
const output = (deviceId, groupId, label = deviceId) => ({
  deviceId,
  groupId,
  label,
  kind: "audiooutput",
});
test("default device group is excluded, ambiguous aliases fail closed", () => {
  const mix = [output("default", "a"), output("one", "a"), output("two", "b")];
  assert.equal(endpoints(mix).primary, "one");
  assert.equal(endpoints([...mix, output("another", "a")]).primary, "");
  assert.equal(endpoints(mix.slice(1)).primary, "");
});
test("live sharing discards video, skips original and stops on changed default", async () => {
  let group = "a";
  let stopped = false,
    videoStopped = false;
  const audio = {
    readyState: "live",
    stop() {
      stopped = true;
    },
    addEventListener() {},
  };
  const media = {
    active: true,
    getVideoTracks: () => [
      {
        stop() {
          videoStopped = true;
        },
      },
    ],
    removeTrack() {},
    getTracks: () => [audio],
    getAudioTracks: () => [audio],
  };
  navigator.mediaDevices.getDisplayMedia = async () => media;
  navigator.mediaDevices.enumerateDevices = async () => [
    output("default", group),
    output("one", "a"),
    output("two", "b"),
  ];
  const studio = new Studio(undefined, () => {});
  await studio.scan();
  studio.config.devices = studio.available;
  studio.system = false;
  await studio.share();
  assert.equal(studio.system, true);
  assert.equal(videoStopped, true);
  assert.deepEqual([...studio.router.routes.keys()], ["two"]);
  assert.equal(stopped, false);
  group = "b";
  await studio.scan();
  assert.equal(stopped, true);
  assert.equal(studio.active, false);
  assert.equal(studio.router.routes.size, 0);
});
test("moving clocks do not imply audio and retry isolates one route", async () => {
  const studio = new Studio(undefined, () => {});
  studio.system = false;
  studio.available = studio.config.devices = ["Rockerz", "Noise"].map(device);
  await studio.play();
  const routes = studio.router.routes;
  const first = routes.get("Rockerz"),
    second = routes.get("Noise");
  first.meter.getFloatTimeDomainData = (data) => data.fill(0);
  second.meter.getFloatTimeDomainData = (data) => data.fill(0.04);
  first.ctx.currentTime = second.ctx.currentTime = 2;
  studio.router.measure();
  studio.router.sample();
  assert.equal(studio.statuses.get("Rockerz"), "No signal");
  assert.equal(studio.statuses.get("Noise"), "Signal detected");
  await studio.retry(first.device);
  assert.equal(first.ctx.state, "closed");
  assert.notEqual(routes.get("Rockerz"), first);
  assert.equal(routes.get("Noise"), second);
  studio.stop();
});
