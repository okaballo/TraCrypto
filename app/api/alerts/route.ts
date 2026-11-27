import { createHash } from "node:crypto";
import { connection } from "next/server";
import { triggered, type PriceAlert } from "@/lib/alerts";
import { COINS } from "@/lib/coins";
import { usd } from "@/lib/format";
import { detectBreak, swingZones, type Break, type Candle } from "@/lib/levels";
import { getNews } from "@/lib/news";
import { CHAT_ID, esc, kv, kvConfigured, safeEqual, sendMessage, telegram, telegramConfigured, webhookSecret } from "@/lib/notify";

// Called every 5 min by cron-job.org with "Authorization: Bearer <CRON_SECRET>". Add ?dry=1 to preview without sending.
const API = "https://data-api.binance.vision/api/v3"; // same keyless market-data host the browser uses
const MAX_SENDS = 10; // per run, so a first run can't flood the chat; the rest go out next run
const TTL = 7 * 24 * 3600; // remember sent alerts for a week
const RECENT_CANDLES = 6; // only breaks from the last 24h of 4H candles
const NEWS_MAX_AGE_MS = 6 * 3600 * 1000;

type Kline = [number, string, string, string, string, string, ...unknown[]];
type Candidate = { key: string; html: string };

async function klines(coin: string): Promise<Candle[]> {
  const res = await fetch(`${API}/klines?symbol=${coin}USDT&interval=4h&limit=200`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Binance ${coin} ${res.status}`);
  return ((await res.json()) as Kline[]).map((k) => ({ time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
}

const BREAK_TEXT: Record<Break["status"], (b: Break) => string> = {
  broken: (b) => (b.direction === "up" ? "📈 Broke above" : "📉 Broke below"),
  retesting: (b) => (b.direction === "up" ? "🔁 Retesting from above" : "🔁 Retesting from below"),
  failed: (b) => (b.direction === "up" ? "⚠️ Failed breakout above" : "⚠️ Failed breakdown below"),
};

async function breakCandidates(origin: string): Promise<Candidate[]> {
  const results = await Promise.allSettled(COINS.map(async (coin) => ({ coin, data: await klines(coin) })));
  return results.flatMap((r) => {
    if (r.status !== "fulfilled") return [];
    const { coin, data } = r.value;
    const closed = data.slice(0, -1); // last candle is still forming
    const price = data[data.length - 1].close;
    const since = closed[closed.length - RECENT_CANDLES]?.time ?? 0;
    return swingZones(data, price)
      .flatMap((z) => detectBreak(closed, z.price) ?? [])
      .filter((b) => b.time >= since && b.volumeConfirmed) // low-volume breaks are noise: ~20 alerts/day across 13 coins
      .map((b) => ({
        // Keyed by candle + status (not exact level, which shifts slightly as zones recompute): each stage alerts once.
        key: `brk:${coin}:${b.time}:${b.direction}:${b.status}`,
        html:
          `<b>${coin}</b> ${BREAK_TEXT[b.status](b)} ${usd(b.level)} (4H)\n` +
          `Volume confirmed (≥1.5× avg) · now ${usd(price)}\n` +
          `<a href="${origin}/coin/${coin.toLowerCase()}">Open chart</a>`,
      }));
  });
}

async function newsCandidates(origin: string): Promise<Candidate[]> {
  const { items } = await getNews();
  const cutoff = Date.now() - NEWS_MAX_AGE_MS;
  return items
    .filter((i) => i.published >= cutoff)
    .flatMap((i) =>
      (i.analysis?.effects ?? [])
        .filter((e) => e.impact === "high")
        .map((e) => ({
          key: `news:${createHash("sha1").update(i.link).digest("hex").slice(0, 16)}:${e.coin}`,
          html:
            `📰 <b>${e.coin} · ${e.sentiment === "bullish" ? "▲ bullish" : e.sentiment === "bearish" ? "▼ bearish" : "■ neutral"} · high impact</b>\n` +
            `${esc(i.title)}\n<i>${esc(e.reason)}</i>\n` +
            `${esc(i.source)} · <a href="${esc(i.link)}">Read</a> · <a href="${origin}/coin/${e.coin.toLowerCase()}">Chart</a>`,
        })),
    );
}

async function prices(): Promise<Record<string, number>> {
  const symbols = encodeURIComponent(JSON.stringify(COINS.map((c) => `${c}USDT`)));
  const res = await fetch(`${API}/ticker/price?symbols=${symbols}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Binance prices ${res.status}`);
  const rows = (await res.json()) as { symbol: string; price: string }[];
  return Object.fromEntries(rows.map((r) => [r.symbol.replace(/USDT$/, ""), +r.price]));
}

export async function GET(req: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.NODE_ENV === "production") return Response.json({ ok: false, error: "CRON_SECRET not set" }, { status: 500 });
  if (secret && !safeEqual(req.headers.get("authorization"), `Bearer ${secret}`)) return Response.json({ ok: false }, { status: 401 });

  const url = new URL(req.url);
  const origin = url.origin;
  const dry = url.searchParams.has("dry");
  const errors: string[] = [];

  if (!dry) {
    if (!kvConfigured || !telegramConfigured)
      return Response.json({ ok: false, error: "Set TELEGRAM_BOT_TOKEN and connect Upstash Redis (see README)" }, { status: 500 });
    // Register the bot's command webhook once per deployment URL (Telegram needs a public https URL).
    const hook = `${origin}/api/telegram`;
    if (origin.startsWith("https://") && (await kv<string | null>("GET", "tg:webhook")) !== hook) {
      await telegram("setWebhook", { url: hook, secret_token: webhookSecret(), allowed_updates: ["message"] });
      await kv("SET", "tg:webhook", hook);
    }
    if (!CHAT_ID) return Response.json({ ok: false, error: "TELEGRAM_CHAT_ID not set: send /start to your bot to get it" }, { status: 500 });
  }

  // 1. Your price alerts (one-shot: removed once they fire).
  // shortcut: read-modify-write without a lock; a /alert sent in the same second as a firing alert could be lost. Fine for one user.
  const alerts: PriceAlert[] = kvConfigured ? JSON.parse((await kv<string | null>("GET", "alerts:price")) ?? "[]") : [];
  let fired: (PriceAlert & { now: number })[] = [];
  if (alerts.length) {
    try {
      const now = await prices();
      fired = triggered(alerts, now).map((a) => ({ ...a, now: now[a.coin] }));
    } catch (e) {
      errors.push(String(e));
    }
  }

  // 2. Level breaks and 3. high-impact news, deduplicated by key.
  const [breaks, news] = await Promise.allSettled([breakCandidates(origin), newsCandidates(origin)]);
  const candidates = [breaks, news].flatMap((r) => {
    if (r.status === "rejected") errors.push(String(r.reason));
    return r.status === "fulfilled" ? r.value : [];
  });

  if (dry) {
    return Response.json({
      ok: true,
      dry: true,
      priceAlerts: fired.map((a) => `${a.coin} ${a.op === ">" ? "above" : "below"} ${usd(a.price)}`),
      candidates: candidates.map((c) => c.html),
      errors,
    });
  }

  let sent = 0;
  const sentAlertIds = new Set<number>();
  for (const a of fired) {
    if (sent >= MAX_SENDS) break;
    try {
      await sendMessage(CHAT_ID!, `🔔 <b>${a.coin}</b> is ${a.op === ">" ? "above" : "below"} ${usd(a.price)}: now ${usd(a.now)}\n<a href="${origin}/coin/${a.coin.toLowerCase()}">Open chart</a>`);
      sentAlertIds.add(a.id);
      sent++;
    } catch (e) {
      errors.push(String(e));
    }
  }
  if (sentAlertIds.size) await kv("SET", "alerts:price", JSON.stringify(alerts.filter((a) => !sentAlertIds.has(a.id))));

  // First run: record everything that already happened without sending it, so setup doesn't flood the chat.
  if ((await kv("SET", "alerts:seeded", "1", "NX")) === "OK") {
    for (const c of candidates) await kv("SET", c.key, "1", "NX", "EX", TTL);
    return Response.json({ ok: true, sent, seeded: candidates.length, errors });
  }

  for (const c of candidates) {
    if (sent >= MAX_SENDS) break;
    if ((await kv("SET", c.key, "1", "NX", "EX", TTL)) !== "OK") continue; // already sent
    try {
      await sendMessage(CHAT_ID!, c.html);
      sent++;
    } catch (e) {
      await kv("DEL", c.key); // retry next run
      errors.push(String(e));
    }
  }

  return Response.json({ ok: errors.length === 0, sent, errors });
}
