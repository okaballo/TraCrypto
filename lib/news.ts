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
const MAX_ANALYZED = 20; // per refresh; keeps a cold start under Groq's free-tier requests/minute

export type NewsItem = Article & { analysis: Impact | null };
export type NewsResponse = { items: NewsItem[]; aiEnabled: boolean; updatedAt: number };

const SYSTEM = `You are a professional crypto market analyst. Given one news headline and summary, judge its likely price effect on each coin it plausibly moves.
Only use these tickers: ${COINS.join(", ")}.
Market-wide or macro news (rates, regulation, ETFs, exchange failures) affects at least BTC and ETH.
If the news is unlikely to move any listed coin, return an empty effects array. Don't invent facts beyond the text.
Reply ONLY with JSON: {"effects":[{"coin":"BTC","sentiment":"bullish|bearish|neutral","impact":"low|medium|high","reason":"1-2 sentences on why, for a trader"}],"horizon":"hours|days|weeks"}`;

/** One Groq call per headline, cached remotely for days. Throws on failure so a failed call is never cached. */
async function analyze(title: string, summary: string): Promise<Impact | null> {
  "use cache: remote";
  cacheLife("days");

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      temperature: 0.2,
      max_tokens: 500,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `Headline: ${title}\nSummary: ${summary || "(none)"}` },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}`);
  const data = await res.json();
  return parseImpact(data.choices?.[0]?.message?.content ?? "", COINS);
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
  const analyses = aiEnabled
    ? await Promise.allSettled(articles.slice(0, MAX_ANALYZED).map((a) => analyze(a.title, a.summary)))
    : [];

  return {
    items: articles.map((a, i) => ({ ...a, analysis: analyses[i]?.status === "fulfilled" ? analyses[i].value : null })),
    aiEnabled,
    updatedAt: Date.now(),
  };
}
