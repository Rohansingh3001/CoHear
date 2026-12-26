const exact = (obj, keys) =>
  obj && typeof obj === "object" && Object.keys(obj).sort().join(",") === keys;
const str = (s, n) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= n;
const flag = (b) => typeof b === "boolean";
const range = (x, n) => Number.isInteger(x) && x >= 0 && x <= n;
function outputs(list) {
  return (
    Array.isArray(list) &&
    list.length <= 32 &&
    list.every(
      (d) =>
        exact(d, "delay,id,muted,name,volume") &&
        str(d.id, 512) &&
        str(d.name, 512) &&
        flag(d.muted) &&
        range(d.volume, 100) &&
        range(d.delay, 500),
    ) &&
    new Set(list.map((d) => d.id)).size === list.length
  );
}
module.exports = (s) => {
  if (
    !exact(s, "dark,devices,profiles,recover") ||
    !flag(s.dark) ||
    !flag(s.recover) ||
    !outputs(s.devices) ||
    !Array.isArray(s.profiles) ||
    s.profiles.length > 30 ||
    !s.profiles.every(
      (p) => exact(p, "devices,name") && str(p.name, 48) && outputs(p.devices),
    ) ||
    new Set(s.profiles.map((p) => p.name)).size !== s.profiles.length
  )
    throw Error("Invalid configuration");
};
