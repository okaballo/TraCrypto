import { test } from "node:test";
import assert from "node:assert/strict";
import { aboutCoin } from "./coins.ts";

const news = (title, effects = []) => ({ title, summary: "", analysis: { effects: effects.map((coin) => ({ coin })) } });

test("aboutCoin matches capital tickers and full names, not ordinary words", () => {
  assert.ok(aboutCoin(news("DOT rallies 5%"), "DOT"));
  assert.ok(aboutCoin(news("polkadot upgrade goes live"), "DOT"));
  assert.ok(!aboutCoin(news("Fed dot plot points to fewer cuts"), "DOT"));
  assert.ok(!aboutCoin(news("Click the link to read more"), "LINK"));
  assert.ok(aboutCoin(news("Chainlink and LINK holders"), "LINK"));
  assert.ok(aboutCoin(news("Unrelated story", ["DOT"]), "DOT")); // AI tag wins
  assert.ok(!aboutCoin({ title: "Bitcoin dips", summary: "", analysis: null }, "ETH"));
});
