import { Router, discoverOutputs, pulse } from "./audio";
export async function probe() {
  const all = await discoverOutputs();
  const devices = all
    .filter((d) => !/hands.free|headset/i.test(d.name))
    .sort(
      (a, b) =>
        Number(/bluetooth/i.test(b.name)) - Number(/bluetooth/i.test(a.name)),
    )
    .slice(0, 2);
  const events: unknown[] = [];
  const router = new Router((id, s) =>
    events.push([all.find((d) => d.id === id)?.name, s]),
  );
  const report = {
    names: all.map((d) => d.name),
    events,
    samples: [] as unknown[],
    error: "",
  };
  try {
    if (devices.length < 2) throw Error("Need two outputs");
    await router.start(devices, pulse());
    const data = new Float32Array(2048);
    for (let n = 0; n < 3; n++) {
      const peaks = [0, 0];
      for (const [i, r] of [...router.routes.values()].entries())
        r.update({ ...r.device, muted: n === i + 1 });
      for (let j = 0; j < 60; j++) {
        await new Promise((resolve) => setTimeout(resolve, 30));
        router.measure();
        if (j < 8) continue;
        for (const [i, r] of [...router.routes.values()].entries()) {
          r.meter.getFloatTimeDomainData(data);
          for (const x of data) peaks[i] = Math.max(peaks[i], Math.abs(x));
        }
      }
      const sample = router.sample();
      report.samples.push({ sample, peaks });
      if (
        sample.length !== 2 ||
        sample.some((reading, i) => reading.signal !== (n !== i + 1)) ||
        peaks.some((p, i) => (n === i + 1 ? p > 0.001 : p < 0.005))
      )
        report.error = "Signal check failed";
    }
  } catch (e) {
    report.error = String(e);
  } finally {
    router.stop();
  }
  return report;
}
