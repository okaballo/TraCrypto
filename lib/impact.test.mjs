import { test } from "node:test";
import assert from "node:assert/strict";
import { parseImpact } from "./impact.ts";

const COINS = ["BTC", "ETH", "SOL"];

test("parseImpact keeps valid effects and normalizes coin case", () => {
  const r = parseImpact(
    JSON.stringify({ horizon: "weeks", effects: [{ coin: "btc", sentiment: "bullish", impact: "high", reason: " ETF inflows. " }] }),
    COINS,
  );
  assert.deepEqual(r, { horizon: "weeks", effects: [{ coin: "BTC", sentiment: "bullish", impact: "high", reason: "ETF inflows." }] });
});

test("parseImpact drops unknown coins, bad enums, empty reasons, duplicates", () => {
  const r = parseImpact(
    JSON.stringify({
      effects: [
        { coin: "PEPE", sentiment: "bullish", impact: "low", reason: "x" },
        { coin: "ETH", sentiment: "moon", impact: "low", reason: "x" },
        { coin: "SOL", sentiment: "bearish", impact: "low", reason: "" },
        { coin: "BTC", sentiment: "bearish", impact: "medium", reason: "first" },
        { coin: "BTC", sentiment: "bullish", impact: "high", reason: "dup" },
        "garbage",
      ],
    }),
    COINS,
  );
  assert.deepEqual(r, { horizon: "days", effects: [{ coin: "BTC", sentiment: "bearish", impact: "medium", reason: "first" }] });
});

test("parseImpact rejects non-JSON and wrong shapes", () => {
  assert.equal(parseImpact("not json", COINS), null);
  assert.equal(parseImpact("null", COINS), null);
  assert.equal(parseImpact('{"effects":"BTC"}', COINS), null);
});
