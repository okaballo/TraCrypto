import { cacheLife } from "next/cache";
import { COINS } from "./coins";
import { parseImpact, type Impact } from "./impact";
import { parseRss, type Article } from "./rss";

const FEEDS: [source: string, url: string][] = [
  ["CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"],
  ["Cointelegraph", "https://cointelegraph.com/rss"],
  ["Decrypt", "https://decrypt.co/feed"],
  ["The Block", "https://www.theblock.co/rss.xml"],
  ["Bitcoin Magazine", "https://bitcoinmagazine.com/.rss/full/"],
];
const MAX_ARTICLES = 40;
const MAX_ANALYZED = 20; // newest headlines analyzed; already-analyzed ones come from cache for free
const CONCURRENCY = 3; // gpt-oss-120b free tier: 30 req/min, 8K tokens/min
const DEFAULT_MODEL = "openai/gpt-oss-120b"; // llama-3.3-70b-versatile was retired by Groq on 2026-08-16

export type NewsItem = Article & { analysis: Impact | null };
// aiQueued: Groq rate limit hit; remaining headlines fill in on later refreshes (normal after a deploy).
export type NewsResponse = { items: NewsItem[]; aiEnabled: boolean; aiError: string | null; aiQueued: boolean; updatedAt: number };

const SYSTEM = `You are a professional crypto market analyst. Given one news headline and summary, judge its likely price effect on each coin it plausibly moves.
Only use these tickers: ${COINS.join(", ")}.
Market-wide or macro news (rates, regulation, ETFs, exchange failures) affects at least BTC and ETH.
If the news is unlikely to move any listed coin, return an empty effects array. Don't invent facts beyond the text.
Reply ONLY with JSON: {"effects":[{"coin":"BTC","sentiment":"bullish|bearish|neutral","impact":"low|medium|high","reason":"1-2 sentences on why, for a trader"}],"horizon":"hours|days|weeks"}`;

type Analyzed = { impact: Impact | null; error?: undefined } | { impact?: undefined; error: string; status: number };

/**
 * One Groq call per headline. Successes are cached remotely for days; failures only for seconds so they retry.
 * Errors are returned as data, not thrown: thrown errors lose their message crossing the cache boundary in production.
 */
async function analyze(title: string, summary: string): Promise<Analyzed> {
  "use cache: remote";

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || DEFAULT_MODEL,
      temperature: 0.2,
      max_completion_tokens: 1024, // reasoning models spend part of this thinking
      reasoning_effort: "low",
      include_reasoning: false,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `Headline: ${title}\nSummary: ${summary || "(none)"}` },
      ],
    }),
  });
  if (!res.ok) {
    cacheLife("seconds");
    const body = await res.json().catch(() => null);
    return { status: res.status, error: `Groq ${res.status}: ${String(body?.error?.message ?? res.statusText).slice(0, 200)}` };
  }
  cacheLife("days");
  const data = await res.json();
  return { impact: parseImpact(data.choices?.[0]?.message?.content ?? "", COINS) };
}

async function fetchFeed([source, url]: [string, string]): Promise<Article[]> {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (TraCrypto RSS reader)" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${source} ${res.status}`);
  return parseRss(await res.text(), source);
}

export async function getNews(): Promise<NewsResponse> {
  "use cache: remote";
  cacheLife({ stale: 60, revalidate: 120, expire: 3600 });

  // One dead feed shouldn't take the page down.
  const feeds = await Promise.allSettled(FEEDS.map(fetchFeed));
  const seen = new Set<string>();
  const articles = feeds
    .flatMap((f) => (f.status === "fulfilled" ? f.value : []))
    .sort((a, b) => b.published - a.published)
    .filter((a) => {
      const key = a.link.split("?")[0];
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, MAX_ARTICLES);

  const aiEnabled = Boolean(process.env.GROQ_API_KEY);
  const analyses: (Impact | null)[] = [];
  let aiError: string | null = null;
  let aiQueued = false;
  // A few calls at a time, newest first. Stop on rate limit or auth/model errors: the rest retry next refresh.
  const queue = aiEnabled ? articles.slice(0, MAX_ANALYZED).map((a, i) => [a, i] as const) : [];
  const worker = async () => {
    for (let next = queue.shift(); next && !aiError && !aiQueued; next = queue.shift()) {
      const [a, i] = next;
      try {
        const r = await analyze(a.title, a.summary);
        if (r.error === undefined) analyses[i] = r.impact;
        else if (r.status === 429) aiQueued = true; // stop; the rest are analyzed on the next refresh
        else if (r.status < 500) aiError = r.error; // bad key / retired model: stop and show why; 5xx: skip this one
      } catch (e) {
        console.error("Groq request failed", e); // network error: skip this headline
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  return {
    items: articles.map((a, i) => ({ ...a, analysis: analyses[i] ?? null })),
    aiEnabled,
    aiError,
    aiQueued,
    updatedAt: Date.now(),
  };
}
