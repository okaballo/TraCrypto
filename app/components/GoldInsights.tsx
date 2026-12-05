"use client";

import { useEffect, useState } from "react";
import { API } from "@/lib/binance";
import { changeSince, goldDollarRelation, type Direction, type Relation } from "@/lib/digest";
import type { GoldDigestResponse } from "@/lib/news";
import PanelTitle from "./PanelTitle";

type Point = { time: number; value: number };
type Data = { gold: Point[]; dxy: Point[]; dxyError: boolean; digest: GoldDigestResponse | null };

const REFRESH_MS = 5 * 60_000;
const DAY = 86_400;
const PERIODS = { "24h": DAY, "7d": 7 * DAY } as const;
type Period = keyof typeof PERIODS;
const TONE: Record<Relation["tone"], string> = {
  normal: "border-emerald-500/30 bg-emerald-500/10 text-emerald-100",
  unusual: "border-amber-500/30 bg-amber-500/10 text-amber-100",
  neutral: "border-neutral-700 bg-neutral-900 text-neutral-200",
};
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

/** PAXG page: a plain gold-vs-dollar scoreboard, and an Arabic news digest. */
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


  const digest = data?.digest;
  // Headlines with no effect on gold or the dollar (price lists, listings) are noise in the list; just count them.
  const relevant = digest?.items.filter((it) => it.gold !== "neutral" || it.usd !== "neutral") ?? [];
  const hidden = (digest?.items.length ?? 0) - relevant.length;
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
        ) : digest.pending ? (
          <p className="text-sm text-neutral-500">جارٍ تحضير الملخص… (حدّ الاستخدام المجاني للذكاء الاصطناعي، سيظهر خلال دقائق)</p>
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
