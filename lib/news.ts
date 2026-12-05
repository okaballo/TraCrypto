import { cacheLife } from "next/cache";
import { aboutCoin, COINS } from "./coins";
import { parseDigest, type DigestItem } from "./digest";
import { parseImpact, type Impact } from "./impact";
import { parseRss, type Article } from "./rss";

type Topic = "crypto" | "gold";
const GOLD_SITES = ["reuters.com", "kitco.com", "fxstreet.com", "cnbc.com", "bloomberg.com", "marketwatch.com", "investing.com", "fxempire.com",
  "mining.com", "ft.com", "wsj.com", "barrons.com", "economictimes.indiatimes.com", "businessinsider.com", "forbes.com"];
const GOLD_QUERY = `gold (price OR prices OR ounce OR XAU) (${GOLD_SITES.map((d) => `site:${d}`).join(" OR ")}) when:2d`;
const FEEDS: [source: string, url: string, topic: Topic][] = [
  ["CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/", "crypto"],
  ["Cointelegraph", "https://cointelegraph.com/rss", "crypto"],
  ["Decrypt", "https://decrypt.co/feed", "crypto"],
  ["The Block", "https://www.theblock.co/rss.xml", "crypto"],
  ["Bitcoin Magazine", "https://bitcoinmagazine.com/.rss/full/", "crypto"],
  // Gold publishers don't offer working feeds of their own; Google News searches them. Limited to financial outlets:
  // an open search returned shop listings, spam pages and YouTube clips.
  ["Google News", `https://news.google.com/rss/search?q=${encodeURIComponent(GOLD_QUERY)}&hl=en-US&gl=US&ceid=US:en`, "gold"],
];
// Per topic, so busy gold coverage can't crowd out crypto. Already-analyzed headlines come from cache for free.
const LIMITS: Record<Topic, { show: number; analyze: number }> = { crypto: { show: 30, analyze: 15 }, gold: { show: 8, analyze: 8 } };
const CONCURRENCY = 3; // gpt-oss-120b free tier: 30 req/min, 8K tokens/min
const DEFAULT_MODEL = "openai/gpt-oss-120b"; // llama-3.3-70b-versatile was retired by Groq on 2026-08-16

export type NewsItem = Article & { topic: Topic; analysis: Impact | null };
// aiQueued: Groq rate limit hit; remaining headlines fill in on later refreshes (normal after a deploy).
export type NewsResponse = { items: NewsItem[]; aiEnabled: boolean; aiError: string | null; aiQueued: boolean; updatedAt: number };

const SYSTEM = `You are a professional crypto market analyst. Given one news headline and summary, judge its likely price effect on each coin it plausibly moves.
Only use these tickers: ${COINS.join(", ")}.
Market-wide or macro news (rates, regulation, ETFs, exchange failures) affects at least BTC and ETH.
PAXG is a token backed 1:1 by physical gold: it moves with the gold price (interest rates, US dollar, inflation, geopolitical risk, central-bank buying), not with crypto sentiment. Gold news affects PAXG; only also tag crypto coins when the story has a clear crypto link.
If the news is unlikely to move any listed coin, return an empty effects array. Don't invent facts beyond the text.
Reply ONLY with JSON: {"effects":[{"coin":"BTC","sentiment":"bullish|bearish|neutral","impact":"low|medium|high","reason":"1-2 sentences on why, for a trader"}],"horizon":"hours|days|weeks"}`;

type GroqResult = { content: string; error?: undefined } | { content?: undefined; error: string; status: number };

/** One JSON-mode chat call. Errors come back as data: thrown errors lose their message crossing the cache boundary in production. */
async function groqJson(system: string, user: string, maxTokens: number): Promise<GroqResult> {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || DEFAULT_MODEL,
      temperature: 0.2,
      max_completion_tokens: maxTokens, // reasoning models spend part of this thinking
      reasoning_effort: "low",
      include_reasoning: false,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    return { status: res.status, error: `Groq ${res.status}: ${String(body?.error?.message ?? res.statusText).slice(0, 200)}` };
  }
  const data = await res.json();
  return { content: data.choices?.[0]?.message?.content ?? "" };
}

type Analyzed = { impact: Impact | null; error?: undefined } | { impact?: undefined; error: string; status: number };

/** One Groq call per headline. Successes are cached remotely for days; failures only for seconds so they retry. */
async function analyze(title: string, summary: string): Promise<Analyzed> {
  "use cache: remote";
  const r = await groqJson(SYSTEM, `Headline: ${title}\nSummary: ${summary || "(none)"}`, 1024);
  if (r.error !== undefined) {
    cacheLife("seconds");
    return r;
  }
  cacheLife("days");
  return { impact: parseImpact(r.content, COINS) };
}

const DIGEST_FORMAT = (subject: string, withUsd: boolean) =>
  `Write in clear, simple Modern Standard Arabic. Be brief.
Reply ONLY with JSON: {"summary":"2-3 sentences: the overall picture for ${subject} right now and the main drivers","items":[{"i":0,"headline":"the headline in Arabic","explanation":"1-2 sentences: what happened","effect":"up|down|neutral",${withUsd ? '"usd":"up|down|neutral",' : ""}"why":"1-2 sentences: why this pushes ${subject}${withUsd ? " (and the US dollar)" : ""} that way"}]}
Rules: effect = expected effect on ${subject}.${withUsd ? " usd = expected effect on the US dollar's strength." : ""} When an assessment is given, keep the direction consistent with it. Include each headline once; merge exact duplicates. Don't invent facts beyond the text.`;

/** Digest subjects: every coin, plus MARKET for the home page. PAXG is treated as gold, with the dollar alongside. */
export const DIGEST_TARGETS = [...COINS, "MARKET"];
const DIGEST_MAX_ITEMS = 8;

function digestPlan(target: string, items: NewsItem[]) {
  if (target === "PAXG")
    return {
      system: `You are a gold market analyst writing for an Arabic-speaking trader. You get recent gold headlines, each with an index [i] and, when available, an existing assessment of its effect on gold.\n${DIGEST_FORMAT("the gold price", true)}`,
      news: items.filter((i) => i.topic === "gold"),
      assess: (n: NewsItem) => n.analysis?.effects.filter((e) => e.coin === "PAXG") ?? [],
    };
  if (target === "MARKET")
    return {
      system: `You are a crypto market analyst writing for an Arabic-speaking trader. You get the latest market headlines (crypto and gold), each with an index [i] and, when available, existing per-coin assessments.\n${DIGEST_FORMAT("the overall crypto market (mainly Bitcoin and Ethereum)", false)}`,
      news: items,
      assess: (n: NewsItem) => n.analysis?.effects ?? [],
    };
  return {
    system: `You are a crypto market analyst writing for an Arabic-speaking trader. You get recent headlines related to ${target}, each with an index [i] and, when available, an existing assessment of its effect on ${target}.\n${DIGEST_FORMAT(`the price of ${target}`, false)}`,
    news: items.filter((i) => aboutCoin(i, target)),
    assess: (n: NewsItem) => n.analysis?.effects.filter((e) => e.coin === target) ?? [],
  };
}

export type DigestNewsItem = DigestItem & Pick<Article, "title" | "link" | "source" | "published">;
// pending: Groq rate limit hit (normal right after a deploy, or when the free daily quota runs out); retried later.
export type DigestResponse = { aiEnabled: boolean; summary: string | null; items: DigestNewsItem[]; error: string | null; pending: boolean };

/**
 * Arabic digest for one subject, regenerated at most once per `bucket` (the caller passes a 30-minute time slot):
 * 15 subjects share Groq's free daily token quota with the per-headline analysis. Each item is joined back to its
 * source article on our side, so links never come from the model.
 */
export async function getDigest(target: string, bucket: number): Promise<DigestResponse> {
  "use cache: remote";
  void bucket; // part of the cache key only
  const { items, aiEnabled } = await getNews();
  const plan = digestPlan(target, items);
  const news = plan.news.slice(0, DIGEST_MAX_ITEMS);
  const empty = { aiEnabled, summary: null, items: [], error: null, pending: false };
  if (!aiEnabled || news.length === 0) {
    cacheLife("minutes");
    return empty;
  }

  const input = news
    .map((n, i) => {
      const a = plan.assess(n).map((e) => `${e.coin} ${e.sentiment} (${e.impact} impact): ${e.reason}`);
      return `[${i}] ${n.title}\nSummary: ${n.summary || "(none)"}\nAssessment: ${a.length ? a.join(" | ") : "(none)"}`;
    })
    .join("\n\n");
  const r = await groqJson(plan.system, input, 3000); // Arabic output takes more tokens than English
  if (r.error !== undefined) {
    cacheLife("seconds");
    // A rate limit is temporary and its message includes the Groq org ID: report it as pending, not as an error.
    return { ...empty, error: r.status === 429 ? null : r.error, pending: r.status === 429 };
  }
  const d = parseDigest(r.content, news.length);
  if (!d) {
    cacheLife("minutes");
    return { ...empty, error: "The AI returned an unusable summary; retrying shortly." };
  }
  cacheLife("hours");
  return {
    aiEnabled,
    summary: d.summary,
    items: d.items.map((it) => ({ ...it, title: news[it.i].title, link: news[it.i].link, source: news[it.i].source, published: news[it.i].published })),
    error: null,
    pending: false,
  };
}

async function fetchFeed([source, url, topic]: (typeof FEEDS)[number]): Promise<(Article & { topic: Topic })[]> {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (TraCrypto RSS reader)" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${source} ${res.status}`);
  return parseRss(await res.text(), source).map((a) => ({ ...a, topic }));
}

export async function getNews(): Promise<NewsResponse> {
  "use cache: remote";
  cacheLife({ stale: 60, revalidate: 120, expire: 3600 });

  // One dead feed shouldn't take the page down.
  const feeds = await Promise.allSettled(FEEDS.map(fetchFeed));
  const all = feeds.flatMap((f) => (f.status === "fulfilled" ? f.value : [])).sort((a, b) => b.published - a.published);
  const seen = new Set<string>();
  const newest = (topic: Topic) =>
    all
      .filter((a) => {
        const key = a.link.split("?")[0];
        return a.topic === topic && !seen.has(key) && seen.add(key);
      })
      .slice(0, LIMITS[topic].show);
  const byTopic = { crypto: newest("crypto"), gold: newest("gold") };
  const articles = [...byTopic.crypto, ...byTopic.gold].sort((a, b) => b.published - a.published);
  const toAnalyze = new Set([...byTopic.crypto.slice(0, LIMITS.crypto.analyze), ...byTopic.gold.slice(0, LIMITS.gold.analyze)]);

  const aiEnabled = Boolean(process.env.GROQ_API_KEY);
  const analyses: (Impact | null)[] = [];
  let aiError: string | null = null;
  let aiQueued = false;
  // A few calls at a time, newest first. Stop on rate limit or auth/model errors: the rest retry next refresh.
  const queue = aiEnabled ? articles.map((a, i) => [a, i] as const).filter(([a]) => toAnalyze.has(a)) : [];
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
