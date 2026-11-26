import { test } from "node:test";
import assert from "node:assert/strict";
import { ema, rsi, pivots, swingZones, detectBreak } from "./levels.ts";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test("ema seeds with SMA then smooths", () => {
  const out = ema([1, 2, 3, 4, 5], 3);
  assert.ok(Number.isNaN(out[0]) && Number.isNaN(out[1]));
  close(out[2], 2); // SMA(1,2,3)
  close(out[3], 3); // 4*0.5 + 2*0.5
  close(out[4], 4);
});

test("rsi is 100 on only gains, 0 on only losses, 50 on alternating equal moves", () => {
  const up = Array.from({ length: 20 }, (_, i) => i);
  assert.equal(rsi(up)[19], 100);
  assert.equal(rsi([...up].reverse())[19], 0);
  const zig = Array.from({ length: 15 }, (_, i) => (i % 2 ? 11 : 10));
  close(rsi(zig)[14], 50);
  assert.ok(Number.isNaN(rsi(up)[13]));
});

test("pivots match the classic formula", () => {
  const p = pivots({ high: 110, low: 90, close: 100 });
  close(p.P, 100);
  close(p.R1, 110);
  close(p.S1, 90);
  close(p.R2, 120);
  close(p.S2, 80);
  close(p.R3, 130);
  close(p.S3, 70);
});

test("swingZones merges repeated highs into one resistance with more touches", () => {
  // Price oscillates 100..120 three times: highs near 120 and lows near 100.
  const wave = [100, 105, 110, 115, 120, 115, 110, 105];
  const candles = [...wave, ...wave, ...wave, 100].map((c, i) => ({
    time: i, open: c, close: c, high: i === 12 ? 120.5 : c, low: c,
  }));
  const zones = swingZones(candles, 110, 3);
  const res = zones.find((z) => z.kind === "resistance");
  const sup = zones.find((z) => z.kind === "support");
  assert.ok(res && res.price > 119 && res.price < 121 && res.touches >= 2);
  assert.ok(sup && Math.abs(sup.price - 100) < 1);
});

test("swingZones returns the nearest zones on each side, highest first", () => {
  // Spikes to 80, 90, 110, 120, 130 among flat candles; the flat floor at 99.9 is itself the nearest support.
  const spikes = { 6: 80, 12: 90, 18: 110, 24: 120, 30: 130 };
  const candles = Array.from({ length: 37 }, (_, i) => {
    const s = spikes[i];
    return { time: i, open: 100, close: 100, high: s > 100 ? s : 100.1, low: s < 100 ? s : 99.9 };
  });
  const zones = swingZones(candles, 100, 3, 0.006, 2);
  assert.deepEqual(zones.map((z) => [z.kind, Math.round(z.price)]), [
    ["resistance", 120], ["resistance", 110], ["support", 100], ["support", 90],
  ]);
});

// Flat candles around 100 with volume 10, then whatever tail the test appends.
const base = (n = 25) => Array.from({ length: n }, (_, i) => ({ time: i, open: 99, high: 99.5, low: 98.5, close: 99, volume: 10 }));
const bar = (time, close, { low = close - 0.3, high = close + 0.3, volume = 10 } = {}) => ({ time, open: close, high, low, close, volume });

test("detectBreak: close through resistance with volume is a confirmed break", () => {
  const c = [...base(), bar(25, 101, { volume: 30 }), bar(26, 102, { low: 101.6 })];
  assert.deepEqual(detectBreak(c, 100), { level: 100, direction: "up", time: 25, volumeConfirmed: true, status: "broken" });
});

test("detectBreak: a close inside the margin is not a break; a wick is not a break", () => {
  assert.equal(detectBreak([...base(), bar(25, 100.3)], 100), null); // within 0.5%
  assert.equal(detectBreak([...base(), bar(25, 99, { high: 103 })], 100), null); // wick only
});

test("detectBreak: retest that holds vs close back inside (failed), and low-volume break", () => {
  const retest = detectBreak([...base(), bar(25, 101.5), bar(26, 100.8, { low: 100.2 })], 100);
  assert.equal(retest.status, "retesting");
  assert.equal(retest.volumeConfirmed, false);
  assert.equal(detectBreak([...base(), bar(25, 101.5), bar(26, 99.4)], 100).status, "failed");
});

test("detectBreak: breakdown through support", () => {
  const c = [...Array.from({ length: 25 }, (_, i) => bar(i, 101)), bar(25, 98.8, { volume: 20 })];
  assert.deepEqual(detectBreak(c, 100), { level: 100, direction: "down", time: 25, volumeConfirmed: true, status: "broken" });
});

test("detectBreak: an old fakeout followed much later by a real breakdown reports the breakdown", () => {
  const c = [...base(), bar(25, 101.5), bar(26, 99.2), ...Array.from({ length: 4 }, (_, k) => bar(27 + k, 100.2)), bar(31, 99.0, { volume: 25 })];
  assert.deepEqual(detectBreak(c, 100, 0.005, 12), { level: 100, direction: "down", time: 31, volumeConfirmed: true, status: "broken" });
});
