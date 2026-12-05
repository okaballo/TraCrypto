"use client";

import { useEffect, useRef, useState } from "react";
import { CandlestickSeries, ColorType, createChart, LineSeries, LineStyle, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import { API, WS } from "@/lib/binance";
import { detectBreak, ema, pivots, rsi, swingZones, type Break, type Candle, type Zone } from "@/lib/levels";
import { priceDecimals, usd } from "@/lib/format";
import AnalystOutlook from "./AnalystOutlook";
import PanelTitle from "./PanelTitle";
import Signals from "./Signals";

const TIMEFRAMES = { "1h": "1d", "4h": "1d", "1d": "1w", "1w": "1M" } as const; // chart interval -> pivot period
type Tf = keyof typeof TIMEFRAMES;

type Kline = [number, string, string, string, string, string, ...unknown[]];
const toCandle = (k: Kline): Candle => ({ time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] });
const getKlines = (pair: string, interval: string, limit: number) =>
  fetch(`${API}/klines?symbol=${pair}&interval=${interval}&limit=${limit}`)
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((rows: Kline[]) => rows.map(toCandle));

type Analysis = { price: number; pivots: ReturnType<typeof pivots>; zones: Zone[]; breaks: Break[]; rsi: number; ema20: number; ema50: number; ema200: number };
type Trend = "Uptrend" | "Downtrend" | "Mixed" | null;
const trendOf = (a: Analysis): Trend =>
  Number.isNaN(a.ema200) ? null : a.price > a.ema50 && a.ema50 > a.ema200 ? "Uptrend" : a.price < a.ema50 && a.ema50 < a.ema200 ? "Downtrend" : "Mixed";

export default function CoinChart({ coin }: { coin: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [tf, setTf] = useState<Tf>("4h");
  const [a, setA] = useState<Analysis | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const pair = `${coin}USDT`;
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#a3a3a3",
        // RSI pane keeps a fixed height: no dragging the divider. It still stretches on its own price axis and shares the time axis.
        panes: { separatorColor: "#262626", separatorHoverColor: "transparent", enableResize: false },
      },
      grid: { vertLines: { color: "#1f1f1f" }, horzLines: { color: "#1f1f1f" } },
      timeScale: { timeVisible: tf !== "1d" && tf !== "1w", borderColor: "#262626" },
      rightPriceScale: { borderColor: "#262626" },
      handleScroll: { vertTouchDrag: false }, // let vertical swipes scroll the page on phones
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981", downColor: "#ef4444", borderVisible: false, wickUpColor: "#10b981", wickDownColor: "#ef4444",
    });
    const line = (color: string, pane = 0) =>
      chart.addSeries(LineSeries, { color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false }, pane);
    const emaSeries: [number, ISeriesApi<"Line">][] = [[20, line("#facc15")], [50, line("#38bdf8")], [200, line("#c084fc")]];
    const rsiSeries = line("#f472b6", 1);
    rsiSeries.createPriceLine({ price: 70, color: "#525252", lineStyle: LineStyle.Dashed, axisLabelVisible: false });
    rsiSeries.createPriceLine({ price: 30, color: "#525252", lineStyle: LineStyle.Dashed, axisLabelVisible: false });
    chart.panes()[1]?.setHeight(100);

    // The library only lets the price axis take vertical drags when vertTouchDrag is on, but on the
    // candles that would block page scrolling on phones. Decide per touch: axis = stretch, candles = scroll.
    const onTouchStart = (e: TouchEvent) => {
      const x = e.touches[0].clientX - el.getBoundingClientRect().left;
      chart.applyOptions({ handleScroll: { vertTouchDrag: x >= el.clientWidth - chart.priceScale("right").width() } });
    };
    el.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });

    let data: Candle[] = [];
    let zones: Zone[] = [];
    let closed = false;
    // Only closed candles count for breaks: the last one is still forming.
    const findBreaks = () => zones.flatMap((z) => detectBreak(data.slice(0, -1), z.price) ?? []);
    let ws: WebSocket | undefined;

    const redrawIndicators = () => {
      const closes = data.map((c) => c.close);
      const at = (vals: number[]) =>
        vals.flatMap((v, i) => (Number.isNaN(v) ? [] : [{ time: data[i].time as UTCTimestamp, value: v }]));
      for (const [p, s] of emaSeries) s.setData(at(ema(closes, p)));
      rsiSeries.setData(at(rsi(closes)));
    };
    // Live ticks only move the last point: update() it instead of setData() on every series,
    // which re-laid out the whole chart every ~2s and made touch drags stutter on iPhone.
    const updateLastIndicators = () => {
      const closes = data.map((c) => c.close);
      const time = data[data.length - 1].time as UTCTimestamp;
      const push = (s: ISeriesApi<"Line">, vals: number[]) => {
        const value = vals[vals.length - 1];
        if (!Number.isNaN(value)) s.update({ time, value });
      };
      for (const [p, s] of emaSeries) push(s, ema(closes, p));
      push(rsiSeries, rsi(closes));
    };

    Promise.all([getKlines(pair, tf, 500), getKlines(pair, TIMEFRAMES[tf], 2)])
      .then(([klines, prev]) => {
        if (closed) return;
        data = klines;
        // Axis, level labels and crosshair all use the candle series' format (library default is 2 decimals).
        const decimals = priceDecimals(data[data.length - 1].close);
        candles.applyOptions({ priceFormat: { type: "price", precision: decimals, minMove: 10 ** -decimals } });
        candles.setData(data.map((c) => ({ ...c, time: c.time as UTCTimestamp })));
        redrawIndicators();

        // Levels are computed once per load; they describe structure, not the ticking last price.
        const price = data[data.length - 1].close;
        const piv = pivots(prev[0]);
        zones = swingZones(data, price);
        for (const [name, p] of Object.entries(piv))
          candles.createPriceLine({ price: p, title: name, color: "#737373", lineStyle: LineStyle.Dotted, lineWidth: 1 });
        for (const z of zones)
          candles.createPriceLine({
            price: z.price, title: `${z.kind === "support" ? "S" : "R"} zone ×${z.touches}`,
            color: z.kind === "support" ? "#10b981" : "#ef4444", lineStyle: LineStyle.Solid, lineWidth: 1,
          });
        const closes = data.map((c) => c.close);
        const last = (v: number[]) => v[v.length - 1];
        setA({ price, pivots: piv, zones, breaks: findBreaks(), rsi: last(rsi(closes)), ema20: last(ema(closes, 20)), ema50: last(ema(closes, 50)), ema200: last(ema(closes, 200)) });
        setError(false);

        // Live: update the forming candle; push a new one when Binance opens the next interval.
        ws = new WebSocket(`${WS}?streams=${pair.toLowerCase()}@kline_${tf}`);
        ws.onmessage = (e) => {
          const k = JSON.parse(e.data).data.k as { t: number; o: string; h: string; l: string; c: string; v: string };
          const c: Candle = { time: k.t / 1000, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v };
          const newCandle = data[data.length - 1]?.time !== c.time;
          if (newCandle) data.push(c);
          else data[data.length - 1] = c;
          candles.update({ ...c, time: c.time as UTCTimestamp });
          updateLastIndicators();
          // A new candle means the previous one just closed: re-check breaks.
          setA((prevA) => (prevA ? { ...prevA, price: c.close, ...(newCandle && { breaks: findBreaks() }) } : prevA));
        };
      })
      .catch(() => !closed && setError(true));

    return () => {
      closed = true;
      ws?.close();
      el.removeEventListener("touchstart", onTouchStart, { capture: true });
      chart.remove();
    };
  }, [coin, tf]);

  const levels = a
    ? [
        ...Object.entries(a.pivots).map(([name, price]) => ({ name: `Pivot ${name}`, price, color: "text-neutral-400" })),
        ...a.zones.map((z) => ({
          name: `${z.kind === "support" ? "Support" : "Resistance"} zone (${z.touches} touch${z.touches === 1 ? "" : "es"})`,
          price: z.price,
          color: z.kind === "support" ? "text-emerald-400" : "text-red-400",
        })),
      ].sort((x, y) => y.price - x.price)
    : [];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <section aria-label={`${coin} chart`}>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-3xl font-bold tabular-nums">{a ? usd(a.price) : "—"}</p>
          <div role="group" aria-label="Timeframe" className="flex gap-1 rounded-lg bg-neutral-900 p-1">
            {(Object.keys(TIMEFRAMES) as Tf[]).map((t) => (
              <button
                key={t}
                onClick={() => setTf(t)}
                aria-pressed={tf === t}
                className={`rounded-md px-3 py-1 text-sm ${tf === t ? "bg-neutral-700 text-white" : "text-neutral-400 hover:text-white"}`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div ref={box} className="h-[400px] w-full rounded-xl sm:h-[520px] border border-neutral-800" />
        <p className="mt-2 text-xs text-neutral-500">
          <span className="text-yellow-400">EMA 20</span> · <span className="text-sky-400">EMA 50</span> ·{" "}
          <span className="text-purple-400">EMA 200</span> · <span className="text-pink-400">RSI 14</span> (lower pane) · dotted = pivots ({TIMEFRAMES[tf]}), solid = swing zones
        </p>
        {error && <p className="mt-2 text-sm text-red-400" role="alert">Couldn&apos;t load chart data from Binance. Retry by switching timeframe.</p>}
      </section>

      <aside className="flex flex-col gap-4">
        <Signals coin={coin} tf={tf} trend={a ? trendOf(a) : null} breaks={a?.breaks ?? null} />
        <div className="rounded-xl border border-neutral-800 p-4">
          <PanelTitle title={`Indicators (${tf.toUpperCase()})`}>
            <p>
              <strong className="text-white">RSI 14</strong> measures momentum from 0 to 100. Above 70 = overbought (the move may be stretched),
              below 30 = oversold (selling may be exhausted). It can stay extreme for a while in strong trends.
            </p>
            <p>
              <strong className="text-white">EMA 20 / 50 / 200</strong> are average prices over the last 20, 50 and 200 candles, with recent candles
              weighted more. Green = price is above it, red = below. EMA 200 is the long-term trend.
            </p>
            <p>
              <strong className="text-white">Trend</strong>: Uptrend when price is above EMA 50 and EMA 50 is above EMA 200; Downtrend when the
              reverse; otherwise Mixed.
            </p>
          </PanelTitle>
          {a ? (
            <dl className="grid grid-cols-2 gap-y-2 text-sm tabular-nums">
              <dt className="text-neutral-400">RSI 14</dt>
              <dd className="text-right">
                {a.rsi.toFixed(1)}{" "}
                <span className="text-neutral-500">{a.rsi >= 70 ? "overbought" : a.rsi <= 30 ? "oversold" : "neutral"}</span>
              </dd>
              {([["EMA 20", a.ema20], ["EMA 50", a.ema50], ["EMA 200", a.ema200]] as const).map(([n, v]) => (
                <div key={n} className="contents">
                  <dt className="text-neutral-400">{n}</dt>
                  <dd className={`text-right ${a.price >= v ? "text-emerald-400" : "text-red-400"}`}>{Number.isNaN(v) ? "—" : usd(v)}</dd>
                </div>
              ))}
              <dt className="text-neutral-400">Trend</dt>
              <dd className="text-right">
                {trendOf(a) ?? "—"}
              </dd>
            </dl>
          ) : (
            <p className="text-sm text-neutral-500">Loading…</p>
          )}
        </div>

        <div className="rounded-xl border border-neutral-800 p-4">
          <PanelTitle title="Key levels">
            <p>
              <strong className="text-white">Pivots</strong> (dotted lines, P / R1–R3 / S1–S3) come from a formula on the previous period&apos;s high,
              low and close: yesterday for 1H/4H, last week for 1D, last month for 1W. Many traders use the same formula, so price often reacts there.
            </p>
            <p>
              Price above P = buyers in control for the period, below = sellers. A normal move stays between S1 and R1; reaching R2/S2 is a strong
              move, R3/S3 is rare.
            </p>
            <p>
              <strong className="text-white">Zones</strong> (solid lines) are prices where the chart actually turned before. More touches = a stronger
              level. Where a pivot and a zone sit close together, the level is stronger still.
            </p>
            <p>The % is the distance from the current price: watch the levels closest to 0%.</p>
          </PanelTitle>
          <ul className="flex flex-col gap-1.5 text-sm tabular-nums">
            {levels.map((l) => {
              const dist = a ? ((l.price - a.price) / a.price) * 100 : 0;
              return (
                <li key={`${l.name}-${l.price}`}className="flex justify-between gap-2">
                  <span className={l.color}>{l.name}</span>
                  <span className="text-right">
                    {usd(l.price)} <span className="text-neutral-500">{dist >= 0 ? "+" : ""}{dist.toFixed(1)}%</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <AnalystOutlook coin={coin} price={a?.price} />
      </aside>
    </div>
  );
}
