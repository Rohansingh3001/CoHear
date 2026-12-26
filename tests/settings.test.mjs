import test from "node:test";
import assert from "node:assert/strict";
import validate from "../desktop/validate.cjs";
const d = { id: "1", name: "Speaker", volume: 50, muted: false, delay: 0 };
const state = {
  devices: [d],
  profiles: [{ name: "Desk", devices: [d] }],
  dark: true,
  recover: false,
};
test("valid profile roundtrip", () =>
  validate(JSON.parse(JSON.stringify(state))));
test("invalid settings rejected", () => {
  for (const bad of [
    { volume: -1 },
    { volume: 101 },
    { delay: 501 },
    { muted: 1 },
    { name: "" },
    { id: "" },
    { path: "x" },
  ])
    assert.throws(() => validate({ ...state, devices: [{ ...d, ...bad }] }));
  assert.throws(() => validate({ ...state, devices: [d, d] }));
  assert.throws(() =>
    validate({ ...state, profiles: [...state.profiles, ...state.profiles] }),
  );
});
