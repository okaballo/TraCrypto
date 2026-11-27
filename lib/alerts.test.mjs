import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAlert, triggered } from "./alerts.ts";

const COINS = ["BTC", "ETH", "DOGE"];

test("parseAlert accepts symbols, words, commas, decimals and k/m suffixes", () => {
  assert.deepEqual(parseAlert("BTC > 65000", COINS), { coin: "BTC", op: ">", price: 65000 });
  assert.deepEqual(parseAlert("eth below 1,500", COINS), { coin: "ETH", op: "<", price: 1500 });
  assert.deepEqual(parseAlert("doge above $0.06", COINS), { coin: "DOGE", op: ">", price: 0.06 });
  assert.deepEqual(parseAlert("btc<65.5k", COINS), { coin: "BTC", op: "<", price: 65500 });
});

test("parseAlert rejects bad input with a helpful message", () => {
  assert.match(parseAlert("BTC 65000", COINS), /Format/);
  assert.match(parseAlert("PEPE > 1", COINS), /Unknown coin PEPE/);
  assert.match(parseAlert("BTC > 0", COINS), /positive/);
});

test("triggered checks direction inclusively and skips coins without a price", () => {
  const alerts = [
    { id: 1, coin: "BTC", op: ">", price: 65000 },
    { id: 2, coin: "BTC", op: "<", price: 60000 },
    { id: 3, coin: "ETH", op: "<", price: 1500 },
    { id: 4, coin: "DOGE", op: ">", price: 0.06 },
  ];
  assert.deepEqual(triggered(alerts, { BTC: 65000, ETH: 1600 }).map((a) => a.id), [1]);
  assert.deepEqual(triggered(alerts, { BTC: 59000, ETH: 1400, DOGE: 0.07 }).map((a) => a.id), [2, 3, 4]);
});
