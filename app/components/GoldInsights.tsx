"use client";

import { useEffect, useRef, useState } from "react";
import { ColorType, createChart, createSeriesMarkers, LineSeries, type SeriesMarker, type UTCTimestamp } from "lightweight-charts";
import { API } from "@/lib/binance";
import { changeSince, type Direction } from "@/lib/digest";
import type { GoldDigestResponse } from "@/lib/news";
import PanelTitle from "./PanelTitle";

type Point = { time: number; value: number };
type Data = { gold: Point[]; dxy: Point[]; dxyError: boolean; digest: GoldDigestResponse | null };

const REFRESH_MS = 5 * 60_000;
const HOUR = 3600;

const COLOR: Record<Direction, string> = { up: "#10b981", down: "#ef4444", neutral: "#737373" };
const AR_DIR: Record<Direction, string> = { up: "▲ صعود", down: "▼ هبوط", neutral: "■ محايد" };
const CHIP: Record<Direction, string> = {
  up: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  down: "border-red-500/40 bg-red-500/10 text-red-300",
  neutral: "border-neutral-600 bg-neutral-800 text-neutral-300",
};

const arAgo = (ms: number) => {
  const h = Math.round((Date.now() - ms) / 3_600_000);
  const rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
  return h < 24 ? rtf.format(-h, "hour") : rtf.format(-Math.round(h / 24), "day");
};
const pct = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;

async function load(): Promise<Data> {
  const [gold, dxy, digest] = await Promise.allSettled([
    fetch(`${API}/klines?symbol=PAXGUSDT&interval=1h&limit=168`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((rows: [number, string, string, string, string][]) => rows.map((k) => ({ time: k[0] / 1000, value: +k[4] }))),
    fetch("/api/dxy")
      .then((r) => r.json())
      .then((j: { points: Point[] }) => j.points),
    fetch("/api/gold-digest").then((r) => (r.ok ? r.json() : Promise.reject(r.status))) as Promise<GoldDigestResponse>,
  ]);
  return {
    gold: gold.status === "fulfilled" ? gold.value : [],
    dxy: dxy.status === "fulfilled" ? dxy.value : [],
    dxyError: dxy.status === "rejected" || (dxy.status === "fulfilled" && dxy.value.length === 0),
    digest: digest.status === "fulfilled" ? digest.value : null,
  };
}

/** PAXG page: gold vs US Dollar Index with a marker per gold headline, and an Arabic news digest. */
export default function GoldInsights() {
  const box = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Data | null>(null);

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

  useEffect(() => {
    const el = box.current;
    if (!el || !data || data.gold.length === 0) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#a3a3a3" },
      grid: { vertLines: { color: "#1f1f1f" }, horzLines: { color: "#1f1f1f" } },
      timeScale: { timeVisible: true, borderColor: "#262626" },
      rightPriceScale: { borderColor: "#262626" },
      leftPriceScale: { visible: data.dxy.length > 0, borderColor: "#262626" },
      handleScroll: { vertTouchDrag: false }, // let vertical swipes scroll the page on phones
    });
    const line = (color: string, priceScaleId: "left" | "right", points: Point[]) => {
      const s = chart.addSeries(LineSeries, { color, lineWidth: 2, priceScaleId, priceLineVisible: false });
      s.setData(points.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
      return s;
    };
    const gold = line("#fbbf24", "right", data.gold);
    const dxy = data.dxy.length ? line("#38bdf8", "left", data.dxy) : null;

    // One arrow per headline on each line: the AI's expected direction, placed at the hour it was published.
    // Markers must sit on an existing point: gold trades 24/7, the dollar index skips weekends, so snap to the next point.
    const at = (points: Point[], t: number) => points.find((p) => p.time >= t)?.time;
    const markers = (pick: "gold" | "usd", points: Point[]): SeriesMarker<UTCTimestamp>[] =>
      (data.digest?.items ?? [])
        .flatMap((it) => {
          const time = at(points, Math.floor(it.published / 1000 / HOUR) * HOUR);
          const dir = it[pick];
          if (time === undefined) return [];
          return [{
            time: time as UTCTimestamp,
            position: dir === "up" ? "belowBar" : dir === "down" ? "aboveBar" : "inBar",
            shape: dir === "up" ? "arrowUp" : dir === "down" ? "arrowDown" : "circle",
            color: COLOR[dir],
          } as SeriesMarker<UTCTimestamp>];
        })
        .sort((a, b) => a.time - b.time);
    createSeriesMarkers(gold, markers("gold", data.gold));
    if (dxy) createSeriesMarkers(dxy, markers("usd", data.dxy));
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [data]);

  const digest = data?.digest;
  // Headlines with no effect on gold or the dollar (price lists, listings) are noise in the list; just count them.
  const relevant = digest?.items.filter((it) => it.gold !== "neutral" || it.usd !== "neutral") ?? [];
  const hidden = (digest?.items.length ?? 0) - relevant.length;
  const goldNow = data?.gold.at(-1)?.value;
  const dxyNow = data?.dxy.at(-1)?.value;

  return (
    <div className="grid gap-6">
      <section className="rounded-xl border border-neutral-800 p-4" aria-label="Gold versus US dollar">
        <PanelTitle
          title="Gold vs US Dollar (7 days, 1H)"
          right={
            <span className="text-xs tabular-nums text-neutral-400">
              <span className="text-amber-400">Gold {goldNow ? `$${goldNow.toFixed(2)}` : "…"}</span> ·{" "}
              <span className="text-sky-400">DXY {dxyNow ? dxyNow.toFixed(2) : "…"}</span>
            </span>
          }
        >
          <p>
            <strong className="text-amber-400">Gold (PAXG)</strong>, right axis, and the <strong className="text-sky-400">US Dollar Index (DXY)</strong>,
            left axis: the dollar against six major currencies. They usually move in opposite directions: a weaker dollar makes gold cheaper for
            the rest of the world and pushes its dollar price up.
          </p>
          <p>
            Each arrow is one gold headline at the hour it was published: <span className="text-emerald-400">▲</span> the AI expects a rise,{" "}
            <span className="text-red-400">▼</span> a fall, ● no clear effect, shown on both lines. The summary below shows what actually happened
            since each headline.
          </p>
          <p className="text-neutral-500">The dollar index doesn&apos;t trade on weekends, so its line pauses then. Dollar data comes from Yahoo Finance.</p>
        </PanelTitle>
        <div ref={box} className="h-[300px] w-full" />
        {data?.dxyError && <p className="mt-2 text-xs text-amber-300">Dollar index data is unavailable right now; showing gold only.</p>}
        <p className="mt-2 text-xs text-neutral-500">
          <span className="text-amber-400">━ Gold</span> · <span className="text-sky-400">━ DXY</span> · <span className="text-emerald-400">▲</span>/
          <span className="text-red-400">▼</span> expected effect of each gold headline
        </p>
      </section>

      <section dir="rtl" lang="ar" className="rounded-xl border border-neutral-800 p-4" aria-label="ملخص أخبار الذهب">
        <PanelTitle title="ملخص أخبار الذهب" label="ما هو ملخص أخبار الذهب؟" className="text-lg font-semibold">
          <p>
            يقرأ الذكاء الاصطناعي أحدث أخبار الذهب ويلخّصها: ماذا حدث، وكيف قد يؤثر الخبر على سعر الذهب وعلى قوة الدولار الأمريكي، ولماذا.
          </p>
          <p>
            «منذ الخبر» هو التغيّر الفعلي في سعر الذهب ومؤشر الدولار منذ نشر الخبر، لتقارن التوقع بما حدث فعلاً.
          </p>
          <p className="text-neutral-500">الملخص آلي وقد يخطئ، وكثير من الأخبار يكون السوق قد سعّرها مسبقاً. ليست نصيحة مالية.</p>
        </PanelTitle>

        {!digest ? (
          <p className="text-sm text-neutral-500">جارٍ تحضير الملخص…</p>
        ) : !digest.aiEnabled ? (
          <p className="text-sm text-amber-200">الملخص يحتاج إلى مفتاح GROQ_API_KEY.</p>
        ) : digest.error ? (
          <p className="text-sm text-neutral-400">
            تعذّر إنشاء الملخص الآن، سيُعاد المحاولة تلقائياً. <bdi dir="ltr" className="text-xs text-neutral-500">{digest.error}</bdi>
          </p>
        ) : !digest.summary ? (
          <p className="text-sm text-neutral-500">لا توجد أخبار ذهب حديثة.</p>
        ) : (
          <>
            <p className="mb-4 rounded-lg bg-neutral-900 px-3 py-2 leading-relaxed text-neutral-200">{digest.summary}</p>
            <ul className="flex flex-col divide-y divide-neutral-800">
              {relevant.map((it) => {
                const since = it.published / 1000;
                const g = data ? changeSince(data.gold, since) : null;
                const d = data ? changeSince(data.dxy, since) : null;
                return (
                  <li key={it.link} className="flex flex-col gap-2 py-3">
                    <a href={it.link} target="_blank" rel="noopener noreferrer" className="font-medium leading-relaxed hover:text-amber-300 hover:underline">
                      {it.headline}
                    </a>
                    <p dir="ltr" className="text-left text-[11px] text-neutral-500">
                      {it.title} · {it.source}
                    </p>
                    <p className="text-sm leading-relaxed text-neutral-300">{it.explanation}</p>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className={`rounded-md border px-2 py-0.5 font-semibold ${CHIP[it.gold]}`}>الذهب: {AR_DIR[it.gold]}</span>
                      <span className={`rounded-md border px-2 py-0.5 font-semibold ${CHIP[it.usd]}`}>الدولار: {AR_DIR[it.usd]}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-neutral-300">
                      <strong className="text-white">لماذا؟ </strong>
                      {it.why}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {arAgo(it.published)} · منذ الخبر: الذهب{" "}
                      <bdi dir="ltr" className={g === null ? "" : g >= 0 ? "text-emerald-400" : "text-red-400"}>{g === null ? "—" : pct(g)}</bdi> · الدولار{" "}
                      <bdi dir="ltr" className={d === null ? "" : d >= 0 ? "text-emerald-400" : "text-red-400"}>{d === null ? "السوق مغلق" : pct(d)}</bdi>
                    </p>
                  </li>
                );
              })}
            </ul>
            {hidden > 0 && <p className="mt-2 text-xs text-neutral-500">أُخفي {hidden} من الأخبار بلا تأثير واضح على الذهب أو الدولار.</p>}
          </>
        )}
      </section>
    </div>
  );
}
