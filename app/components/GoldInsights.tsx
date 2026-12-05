"use client";

import { useEffect, useState } from "react";
import { API } from "@/lib/binance";
import { changeSince, goldDollarRelation, type Relation } from "@/lib/digest";
import NewsDigest from "./NewsDigest";
import PanelTitle from "./PanelTitle";

type Point = { time: number; value: number };
type Data = { gold: Point[]; dxy: Point[]; dxyError: boolean };

const REFRESH_MS = 5 * 60_000;
const DAY = 86_400;
const PERIODS = { "24h": DAY, "7d": 7 * DAY } as const;
type Period = keyof typeof PERIODS;
const TONE: Record<Relation["tone"], string> = {
  normal: "border-emerald-500/30 bg-emerald-500/10 text-emerald-100",
  unusual: "border-amber-500/30 bg-amber-500/10 text-amber-100",
  neutral: "border-neutral-700 bg-neutral-900 text-neutral-200",
};
const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;

async function load(): Promise<Data> {
  const [gold, dxy] = await Promise.allSettled([
    fetch(`${API}/klines?symbol=PAXGUSDT&interval=1h&limit=168`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((rows: [number, string, string, string, string][]) => rows.map((k) => ({ time: k[0] / 1000, value: +k[4] }))),
    fetch("/api/dxy")
      .then((r) => r.json())
      .then((j: { points: Point[] }) => j.points),
  ]);
  return {
    gold: gold.status === "fulfilled" ? gold.value : [],
    dxy: dxy.status === "fulfilled" ? dxy.value : [],
    dxyError: dxy.status === "rejected" || (dxy.status === "fulfilled" && dxy.value.length === 0),
  };
}

function Tile({ label, value, change }: { label: string; value: string; change: number | null }) {
  const up = change !== null && change >= 0;
  return (
    <div className="rounded-lg bg-neutral-900 p-3">
      <p className="text-xs text-neutral-400">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
      <p className={`text-lg font-semibold tabular-nums ${change === null ? "text-neutral-500" : up ? "text-emerald-400" : "text-red-400"}`}>
        {change === null ? "—" : `${up ? "▲" : "▼"} ${pct(change)}`}
      </p>
    </div>
  );
}

/** PAXG page: a plain gold-vs-dollar scoreboard, and the Arabic gold news digest (which also measures the dollar). */
export default function GoldInsights() {
  const [data, setData] = useState<Data | null>(null);
  const [period, setPeriod] = useState<Period>("24h");

  useEffect(() => {
    let alive = true;
    const run = () => load().then((d) => alive && setData(d));
    run();
    const id = setInterval(run, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const goldNow = data?.gold.at(-1)?.value;
  const dxyLast = data?.dxy.at(-1);
  // Gold trades 24/7; the dollar index stops on weekends, so measure it back from its own last update.
  const goldChange = data?.gold.length ? changeSince(data.gold, data.gold[data.gold.length - 1].time - PERIODS[period]) : null;
  const dxyChange = dxyLast ? changeSince(data!.dxy, dxyLast.time - PERIODS[period]) : null;
  const goldTime = data?.gold.at(-1)?.time; // gold trades 24/7, so its latest candle is "now"
  const dxyClosed = dxyLast !== undefined && goldTime !== undefined && goldTime - dxyLast.time > 6 * 3600;
  const relation = goldChange !== null && dxyChange !== null ? goldDollarRelation(goldChange, dxyChange) : null;

  return (
    <div className="grid gap-6">
      <section className="rounded-xl border border-neutral-800 p-4" aria-label="Gold versus US dollar">
        <PanelTitle
          title="Gold vs US Dollar"
          right={
            <div role="group" aria-label="Period" className="flex gap-1 rounded-lg bg-neutral-900 p-1">
              {(Object.keys(PERIODS) as Period[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  aria-pressed={period === p}
                  className={`rounded-md px-3 py-1 text-sm ${period === p ? "bg-neutral-700 text-white" : "text-neutral-400 hover:text-white"}`}
                >
                  {p === "24h" ? "24 hours" : "7 days"}
                </button>
              ))}
            </div>
          }
        >
          <p>
            Gold and the US dollar usually move in <strong className="text-white">opposite directions</strong>. Gold is priced in dollars, so when
            the dollar gets weaker, gold gets cheaper for the rest of the world, more people buy it, and its price goes up. When the dollar gets
            stronger, gold usually goes down.
          </p>
          <p>
            The two boxes show how much each one moved over the chosen period. The sentence underneath tells you what that combination means.
          </p>
          <p className="text-neutral-500">
            &quot;US Dollar&quot; is the US Dollar Index (DXY): the dollar against six major currencies, from Yahoo Finance. It doesn&apos;t trade
            on weekends.
          </p>
        </PanelTitle>

        <div className="grid grid-cols-2 gap-3">
          <Tile label="Gold (1 ounce)" value={goldNow ? `$${goldNow.toFixed(2)}` : "…"} change={goldChange} />
          <Tile label="US Dollar (DXY)" value={dxyLast ? dxyLast.value.toFixed(2) : data?.dxyError ? "Unavailable" : "…"} change={dxyChange} />
        </div>

        {relation && <p className={`mt-3 rounded-lg border px-3 py-2 text-sm font-medium ${TONE[relation.tone]}`}>{relation.text}</p>}
        <p className="mt-2 text-xs text-neutral-500">
          Rule of thumb: dollar <span className="text-red-400">▼</span> → gold <span className="text-emerald-400">▲</span> · dollar{" "}
          <span className="text-emerald-400">▲</span> → gold <span className="text-red-400">▼</span>
          {dxyClosed && dxyLast && (
            <> · Dollar market closed, last update {new Date(dxyLast.time * 1000).toLocaleString("en-US", { weekday: "short", hour: "numeric" })}</>
          )}
        </p>
      </section>

      <NewsDigest target="PAXG" dxy={data?.dxy} />
    </div>
  );
}
