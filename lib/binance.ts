"use client";

import { useEffect, useState } from "react";
import { COINS } from "./coins";

// Market-data-only Binance hosts: no key, CORS-enabled, reachable from more regions than api.binance.com.
export const API = "https://data-api.binance.vision/api/v3";
export const WS = "wss://data-stream.binance.vision/stream";

export type Ticker = { symbol: string; price: number; open: number; high: number; low: number; quoteVolume: number };

const pair = (coin: string) => `${coin}USDT`;

export function useBinanceTickers(coins: string[] = COINS) {
  const [tickers, setTickers] = useState<Record<string, Ticker>>({});
  const [status, setStatus] = useState<"connecting" | "live" | "error">("connecting");

  useEffect(() => {
    let ws: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const bySymbol = new Map(coins.map((c) => [pair(c), c]));

    // Snapshot first so the table fills before the first stream tick.
    fetch(`${API}/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(coins.map(pair)))}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((rows: { symbol: string; lastPrice: string; openPrice: string; highPrice: string; lowPrice: string; quoteVolume: string }[]) => {
        if (closed) return;
        const next: Record<string, Ticker> = {};
        for (const r of rows) {
          const coin = bySymbol.get(r.symbol);
          if (coin) next[coin] = { symbol: coin, price: +r.lastPrice, open: +r.openPrice, high: +r.highPrice, low: +r.lowPrice, quoteVolume: +r.quoteVolume };
        }
        setTickers((prev) => ({ ...next, ...prev }));
      })
      .catch(() => setStatus("error"));

    const connect = () => {
      ws = new WebSocket(`${WS}?streams=${coins.map((c) => `${pair(c).toLowerCase()}@miniTicker`).join("/")}`);
      ws.onopen = () => setStatus("live");
      ws.onmessage = (e) => {
        const d = JSON.parse(e.data).data as { s: string; c: string; o: string; h: string; l: string; q: string };
        const coin = bySymbol.get(d.s);
        if (!coin) return;
        setTickers((prev) => ({ ...prev, [coin]: { symbol: coin, price: +d.c, open: +d.o, high: +d.h, low: +d.l, quoteVolume: +d.q } }));
      };
      ws.onclose = () => {
        if (closed) return;
        setStatus("error");
        retry = setTimeout(connect, 3000);
      };
    };
    connect();

    return () => {
      closed = true;
      clearTimeout(retry);
      ws?.close();
    };
  }, [coins]);

  return { tickers, status };
}
