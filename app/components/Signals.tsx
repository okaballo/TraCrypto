"use client";

import type { Break } from "@/lib/levels";
import { usd } from "@/lib/format";
import { newsSentiment } from "@/lib/sentiment";
import { useNews } from "@/lib/useNews";
import PanelTitle from "./PanelTitle";

const LABEL_STYLE = { bullish: "text-emerald-400", bearish: "text-red-400", mixed: "text-neutral-300" };

const STATUS: Record<Break["status"], { text: (b: Break) => string; style: string }> = {
  broken: {
    text: (b) => (b.direction === "up" ? "Broke above" : "Broke below"),
    style: "border-amber-500/40 bg-amber-500/10 text-amber-200",
  },
  retesting: {
    text: (b) => (b.direction === "up" ? "Retesting from above" : "Retesting from below"),
    style: "border-sky-500/40 bg-sky-500/10 text-sky-200",
  },
  failed: {
    text: (b) => (b.direction === "up" ? "Failed breakout above" : "Failed breakdown below"),
    style: "border-neutral-600 bg-neutral-800 text-neutral-300",
  },
};

function verdict(trend: string | null, label: "bullish" | "bearish" | "mixed" | undefined) {
  if (!trend || !label) return null;
  if (label === "mixed" || trend === "Mixed") return "No clear signal: news and/or trend are mixed. Wait for a confirmed level break.";
  const trendBull = trend === "Uptrend";
  if ((label === "bullish") === trendBull) return `News and trend agree (${label}). The signal is stronger, but not a guarantee.`;
  return `Conflict: ${label} news vs ${trend.toLowerCase()}. Often the news is already priced in; let a level break confirm.`;
}

const ago = (sec: number) => {
  const h = Math.round((Date.now() / 1000 - sec) / 3600);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
};

/** News sentiment score, its agreement with the chart trend, and recent level breaks. */
export default function Signals({ coin, tf, trend, breaks }: { coin: string; tf: string; trend: string | null; breaks: Break[] | null }) {
  const { data } = useNews();
  const s = data ? newsSentiment(data.items, coin) : null;
  const v = verdict(trend, s?.label);

  return (
    <div className="rounded-xl border border-neutral-800 p-4">
      <PanelTitle title="Signals">
        <p>
          <strong className="text-white">News sentiment</strong> adds up the AI&apos;s read of every headline about this coin from the last 72 hours
          into one score from <strong>−100</strong> (all bearish) to <strong>+100</strong> (all bullish). 0 means good and bad news balance out.
        </p>
        <p>
          High-impact news counts 3×, medium 2×, low 1×, and news loses half its weight every 12 hours, so fresh, big stories matter most.
          +25 or more reads as bullish, −25 or less as bearish, anything between as mixed. The counts show how many headlines went each way.
        </p>
        <p>
          The grey box compares the news with the chart&apos;s trend. <em>Agree</em> = the picture is stronger. <em>Conflict</em> = the news may
          already be priced in, so wait for the chart to confirm.
        </p>
        <p>
          <strong className="text-white">Level breaks</strong> show when a candle closed at least 0.5% past one of the solid zone lines.
          <em> Retesting</em> = price came back to the broken level; if it holds, old resistance becomes support (or the reverse).
          <em> Failed</em> = price closed back through it, a fake-out. <em>Volume confirmed</em> = heavy trading backed the move, so it&apos;s more trustworthy.
        </p>
        <p className="text-neutral-500">The mood (news) and what price actually does (breaks) are strongest when they agree. Not a prediction.</p>
      </PanelTitle>

      <h3 className="text-xs font-medium uppercase tracking-wide text-neutral-500">News sentiment (72h)</h3>
      {!data ? (
        <p className="mt-1 text-sm text-neutral-500">Loading…</p>
      ) : !s ? (
        <p className="mt-1 text-sm text-neutral-500">No analyzed news for {coin} yet.</p>
      ) : (
        <>
          <p className="mt-1 text-sm tabular-nums">
            <span className={`text-lg font-semibold ${LABEL_STYLE[s.label]}`}>
              {s.score > 0 ? "+" : ""}{s.score}
            </span>{" "}
            <span className={LABEL_STYLE[s.label]}>{s.label}</span>
            <span className="text-neutral-500"> · {s.bullish} bullish · {s.bearish} bearish · {s.neutral} neutral</span>
          </p>
          <div className="relative mt-2 h-1.5 rounded-full bg-gradient-to-r from-red-500 via-neutral-500 to-emerald-500" aria-hidden>
            <span className="absolute -top-1 h-3.5 w-1 -translate-x-1/2 rounded bg-white" style={{ left: `${(s.score + 100) / 2}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-neutral-500">Weighted by impact; older news fades (12h half-life).</p>
        </>
      )}
      {v && <p className="mt-3 rounded-lg bg-neutral-900 px-3 py-2 text-sm text-neutral-300">{v}</p>}

      <h3 className="mt-4 text-xs font-medium uppercase tracking-wide text-neutral-500">Level breaks ({tf.toUpperCase()}, last 12 candles)</h3>
      {!breaks ? (
        <p className="mt-1 text-sm text-neutral-500">Loading…</p>
      ) : breaks.length === 0 ? (
        <p className="mt-1 text-sm text-neutral-500">No zone breaks. Price is between levels.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {breaks.map((b) => (
            <li key={`${b.level}-${b.time}`} className={`rounded-lg border px-3 py-2 text-sm ${STATUS[b.status].style}`}>
              <p className="font-medium">
                {STATUS[b.status].text(b)} {usd(b.level)}
              </p>
              <p className="text-xs opacity-80">
                {ago(b.time)} · {b.volumeConfirmed ? "volume confirmed (≥1.5× avg)" : "low volume, less reliable"}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-neutral-500">Break = candle close ≥0.5% beyond a swing zone. Not advice.</p>
    </div>
  );
}
