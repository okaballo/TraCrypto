import { test } from "node:test";
import assert from "node:assert/strict";
import { newsSentiment } from "./sentiment.ts";

const H = 3_600_000;
const NOW = Date.UTC(2026, 10, 26, 12);
const item = (hoursAgo, ...effects) => ({ published: NOW - hoursAgo * H, analysis: { effects } });
const fx = (coin, sentiment, impact) => ({ coin, sentiment, impact });

test("one high-impact bearish outweighs two low-impact bullish", () => {
  const s = newsSentiment(
    [item(0, fx("BTC", "bearish", "high")), item(0, fx("BTC", "bullish", "low")), item(0, fx("BTC", "bullish", "low"))],
    "BTC", NOW,
  );
  assert.equal(s.score, -20); // (-3 + 1 + 1) / 5
  assert.equal(s.label, "mixed");
  assert.deepEqual([s.bullish, s.bearish, s.neutral], [2, 1, 0]);
});

test("older news counts less (12h half-life) and >72h is ignored", () => {
  const s = newsSentiment([item(0, fx("BTC", "bullish", "medium")), item(12, fx("BTC", "bearish", "medium")), item(80, fx("BTC", "bearish", "high"))], "BTC", NOW);
  assert.equal(s.score, 33); // (2 - 1) / 3
  assert.equal(s.label, "bullish");
  assert.equal(s.bearish, 1);
});

test("neutral pulls toward zero, other coins and unanalyzed items are ignored, no signals gives null", () => {
  const s = newsSentiment([item(0, fx("ETH", "bearish", "high"), fx("BTC", "neutral", "high")), item(0, fx("BTC", "bearish", "high")), { published: NOW, analysis: null }], "BTC", NOW);
  assert.equal(s.score, -50);
  assert.equal(s.label, "bearish");
  assert.equal(newsSentiment([item(0, fx("ETH", "bullish", "low"))], "BTC", NOW), null);
});
