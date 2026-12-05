import { test } from "node:test";
import assert from "node:assert/strict";
import { changeSince, parseDigest } from "./digest.ts";

const item = (i, extra = {}) => ({ i, headline: "عنوان", explanation: "شرح", effect: "up", why: "سبب", ...extra });

test("parseDigest keeps valid items and trims text", () => {
  const d = parseDigest(JSON.stringify({ summary: " ملخص ", items: [item(0, { headline: " الذهب يرتفع ", usd: "down" }), item(1, { usd: "sideways" })] }), 3);
  assert.deepEqual(d, {
    summary: "ملخص",
    items: [
      { i: 0, headline: "الذهب يرتفع", explanation: "شرح", why: "سبب", effect: "up", usd: "down" },
      { i: 1, headline: "عنوان", explanation: "شرح", why: "سبب", effect: "up" }, // invalid optional usd is dropped, not the item
    ],
  });
});

test("parseDigest drops out-of-range, duplicate, bad-direction and empty items", () => {
  const d = parseDigest(
    JSON.stringify({ summary: "ملخص", items: [item(5), item(-1), item(1.5), item(0), item(0), item(1, { effect: "moon" }), item(2, { why: "" }), "x"] }),
    3,
  );
  assert.deepEqual(d.items.map((x) => x.i), [0]);
});

test("parseDigest rejects non-JSON, missing summary or items", () => {
  assert.equal(parseDigest("nope", 3), null);
  assert.equal(parseDigest(JSON.stringify({ items: [] }), 3), null);
  assert.equal(parseDigest(JSON.stringify({ summary: "x" }), 3), null);
});

test("changeSince measures from the first point at/after the news to the latest", () => {
  const pts = [{ time: 100, value: 100 }, { time: 200, value: 102 }, { time: 300, value: 101 }];
  assert.ok(Math.abs(changeSince(pts, 150) - (101 - 102) / 102 * 100) < 1e-9);
  assert.equal(changeSince(pts, 100), 1);
  assert.equal(changeSince(pts, 300), null); // news after the latest completed point: nothing measured yet
  assert.equal(changeSince(pts, 400), null);
});

test("goldDollarRelation names the usual pattern, the unusual one, and flat moves", async () => {
  const { goldDollarRelation: r } = await import("./digest.ts");
  assert.equal(r(1.2, -0.3).tone, "normal");
  assert.match(r(1.2, -0.3).text, /weaker dollar/);
  assert.match(r(-0.8, 0.4).text, /stronger dollar/);
  assert.equal(r(0.5, 0.5).tone, "unusual");
  assert.match(r(-0.5, -0.5).text, /both are falling/);
  assert.match(r(0.6, 0.03).text, /dollar is flat, so gold is moving up/);
  assert.match(r(0.03, -0.4).text, /isn't reacting/);
  assert.match(r(0.2, -0.1).text, /weaker dollar/); // -0.10% is a real move for the dollar
  assert.equal(r(0.02, -0.03).tone, "neutral");
});
