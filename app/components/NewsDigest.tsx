"use client";

import { useEffect, useState } from "react";
import { API } from "@/lib/binance";
import { changeSince, type Direction } from "@/lib/digest";
import type { DigestResponse } from "@/lib/news";
import PanelTitle from "./PanelTitle";

type Point = { time: number; value: number };

const REFRESH_MS = 5 * 60_000;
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

function Change({ v, none = "—" }: { v: number | null; none?: string }) {
  return (
    <bdi dir="ltr" className={v === null ? "" : v >= 0 ? "text-emerald-400" : "text-red-400"}>
      {v === null ? none : pct(v)}
    </bdi>
  );
}

/**
 * Arabic AI summary of the news for one subject: a coin, "PAXG" (gold, with the dollar), or "MARKET" (home page).
 * Each headline shows the expected effect and the real price move since it was published (BTC stands in for the market).
 * `dxy` (dollar index points) is passed on the gold page to also measure the dollar.
 */
export default function NewsDigest({ target, dxy }: { target: string; dxy?: Point[] }) {
  const [digest, setDigest] = useState<DigestResponse | null>(null);
  const [prices, setPrices] = useState<Point[]>([]);
  const priceCoin = target === "MARKET" ? "BTC" : target;
  const subject = target === "MARKET" ? "السوق" : target === "PAXG" ? "الذهب" : target;
  const title = target === "MARKET" ? "ملخص أخبار السوق" : `ملخص أخبار ${subject}`;

  useEffect(() => {
    let alive = true;
    const run = () => {
      fetch(`/api/digest?target=${target}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((d: DigestResponse) => alive && setDigest(d))
        .catch(() => {});
      fetch(`${API}/klines?symbol=${priceCoin}USDT&interval=1h&limit=168`)
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((rows: [number, string, string, string, string][]) => alive && setPrices(rows.map((k) => ({ time: k[0] / 1000, value: +k[4] }))))
        .catch(() => {});
    };
    run();
    const id = setInterval(run, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [target, priceCoin]);

  // Headlines with no expected effect (price lists, listings, side stories) are noise in the list; just count them.
  const relevant = digest?.items.filter((it) => it.effect !== "neutral" || (it.usd && it.usd !== "neutral")) ?? [];
  const hidden = (digest?.items.length ?? 0) - relevant.length;

  return (
    <section dir="rtl" lang="ar" className="rounded-xl border border-neutral-800 p-4" aria-label={title}>
      <PanelTitle title={title} label={`ما هو ${title}؟`} className="text-lg font-semibold">
        <p>
          يقرأ الذكاء الاصطناعي أحدث الأخبار ويلخّصها: ماذا حدث، وكيف قد يؤثر الخبر على{" "}
          {target === "MARKET" ? "سوق الكريبتو (خاصة بيتكوين وإيثيريوم)" : target === "PAXG" ? "سعر الذهب وعلى قوة الدولار الأمريكي" : `سعر ${target}`}، ولماذا.
        </p>
        <p>
          «منذ الخبر» هو التغيّر الفعلي في سعر {target === "MARKET" ? "بيتكوين" : subject}
          {dxy ? " ومؤشر الدولار" : ""} منذ نشر الخبر، لتقارن التوقع بما حدث فعلاً.
        </p>
        <p className="text-neutral-500">يُحدَّث الملخص كل 30 دقيقة كحد أقصى. الملخص آلي وقد يخطئ، وكثير من الأخبار يكون السوق قد سعّرها مسبقاً. ليست نصيحة مالية.</p>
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
        <p className="text-sm text-neutral-500">لا توجد أخبار حديثة عن {subject}.</p>
      ) : (
        <>
          <p className="mb-4 rounded-lg bg-neutral-900 px-3 py-2 leading-relaxed text-neutral-200">{digest.summary}</p>
          <ul className="flex flex-col divide-y divide-neutral-800">
            {relevant.map((it) => {
              const since = it.published / 1000;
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
                    <span className={`rounded-md border px-2 py-0.5 font-semibold ${CHIP[it.effect]}`}>
                      {subject}: {AR_DIR[it.effect]}
                    </span>
                    {it.usd && <span className={`rounded-md border px-2 py-0.5 font-semibold ${CHIP[it.usd]}`}>الدولار: {AR_DIR[it.usd]}</span>}
                  </div>
                  <p className="text-sm leading-relaxed text-neutral-300">
                    <strong className="text-white">لماذا؟ </strong>
                    {it.why}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {arAgo(it.published)} · منذ الخبر: {target === "MARKET" ? "BTC" : subject} <Change v={changeSince(prices, since)} />
                    {dxy && (
                      <>
                        {" "}· الدولار <Change v={changeSince(dxy, since)} none="السوق مغلق" />
                      </>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
          {hidden > 0 && <p className="mt-2 text-xs text-neutral-500">أُخفي {hidden} من الأخبار بلا تأثير واضح.</p>}
        </>
      )}
    </section>
  );
}
