"use client";

import Link from "next/link";
import { COIN_NAMES } from "@/lib/coins";
import type { Effect } from "@/lib/impact";
import type { NewsItem } from "@/lib/news";
import { useNews } from "@/lib/useNews";
import PanelTitle from "./PanelTitle";

const SENTIMENT_STYLE: Record<Effect["sentiment"], string> = {
  bullish: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  bearish: "border-red-500/40 bg-red-500/10 text-red-300",
  neutral: "border-neutral-600 bg-neutral-800 text-neutral-300",
};
const ARROW: Record<Effect["sentiment"], string> = { bullish: "▲", bearish: "▼", neutral: "■" };

function ago(ms: number) {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
}

const mentions = (item: NewsItem, coin: string) =>
  new RegExp(`\\b(${[coin, ...(COIN_NAMES[coin] ?? [])].join("|")})\\b`, "i").test(`${item.title} ${item.summary}`);

export default function NewsFeed({ coin, limit = 15 }: { coin?: string; limit?: number }) {
  const { data, error } = useNews();

  const items = (data?.items ?? [])
    .filter((i) => !coin || i.analysis?.effects.some((e) => e.coin === coin) || mentions(i, coin))
    .slice(0, limit);

  return (
    <section aria-labelledby="news-heading" className="w-full">
      <PanelTitle
        title={coin ? `${coin} news & impact` : "News & market impact"}
        id="news-heading"
        className="text-lg font-semibold"
        right={data && <span className="text-xs text-neutral-500">Updated {ago(data.updatedAt)} · refreshes every minute</span>}
      >
        <p>
          Latest headlines from CoinDesk, Cointelegraph, Decrypt, The Block and Bitcoin Magazine. An AI reads each one and tags the coins it could move:
          <span className="text-emerald-300"> ▲ bullish</span>, <span className="text-red-300">▼ bearish</span> or ■ neutral, then the impact
          (low / medium / high) and a short reason.
        </p>
        <p>
          <em>Horizon</em> is how long the effect may last (hours, days or weeks). Headlines often conflict; the Signals card on each coin page nets
          them into one score.
        </p>
        <p className="text-neutral-500">The AI can misjudge a headline and much news is already priced in. Read the article before acting.</p>
      </PanelTitle>

      {data && !data.aiEnabled && (
        <p className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          AI impact analysis is off. Set <code>GROQ_API_KEY</code> to enable it.
        </p>
      )}
      {data?.aiError && (
        <p className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          AI impact analysis failed: {data.aiError}
        </p>
      )}
      {data?.aiQueued && !data.aiError && (
        <p className="mb-3 text-xs text-neutral-500">Some headlines are queued for AI analysis (free-tier rate limit). They fill in within a few minutes.</p>
      )}
      {error && !data && <p role="alert" className="text-sm text-red-400">Couldn&apos;t load news.</p>}
      {!data && !error && <p className="text-sm text-neutral-500">Loading news…</p>}
      {data && items.length === 0 && <p className="text-sm text-neutral-500">No recent news{coin ? ` mentioning ${coin}` : ""}.</p>}

      <ul className="flex flex-col divide-y divide-neutral-800 rounded-xl border border-neutral-800 empty:hidden">
        {items.map((item) => {
          const effects = (item.analysis?.effects ?? []).filter((e) => !coin || e.coin === coin);
          return (
            <li key={item.link} className="flex flex-col gap-2 p-4">
              <p className="text-xs text-neutral-500">
                {item.topic === "gold" && <span className="text-amber-300">Gold · </span>}
                {item.source} · <time dateTime={new Date(item.published).toISOString()}>{ago(item.published)}</time>
                {item.analysis && effects.length > 0 && <> · horizon: {item.analysis.horizon}</>}
              </p>
              <a href={item.link} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-emerald-400 hover:underline">
                {item.title}
              </a>
              {item.summary && <p className="line-clamp-2 text-sm text-neutral-400">{item.summary}</p>}

              {effects.length > 0 && (
                <ul className="flex flex-col gap-1.5" aria-label="Expected impact">
                  {effects.map((e) => (
                    <li key={e.coin} className="flex flex-wrap items-start gap-2 text-sm">
                      <Link
                        href={`/coin/${e.coin.toLowerCase()}`}
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold ${SENTIMENT_STYLE[e.sentiment]}`}
                      >
                        {ARROW[e.sentiment]} {e.coin} · {e.sentiment} · {e.impact}
                      </Link>
                      <span className="min-w-0 flex-1 text-neutral-300">{e.reason}</span>
                    </li>
                  ))}
                </ul>
              )}
              {item.analysis && effects.length === 0 && !coin && (
                <p className="text-xs text-neutral-500">AI: no significant price impact expected.</p>
              )}
              {data?.aiEnabled && !item.analysis && <p className="text-xs text-neutral-600">{data.aiQueued ? "Queued for analysis…" : "Not analyzed yet."}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
