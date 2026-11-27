// Server-only helpers: Upstash Redis (REST) for alert state, Telegram Bot API for delivery. Plain fetch, no SDKs.
import { createHash, timingSafeEqual } from "node:crypto";

// Vercel's Upstash integration may name the vars either way.
const KV_URL = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
export const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

export const kvConfigured = Boolean(KV_URL && KV_TOKEN);
export const telegramConfigured = Boolean(BOT_TOKEN);

/** Runs one Redis command, e.g. kv("SET", "k", "v", "NX", "EX", "60"). */
export async function kv<T = unknown>(...cmd: (string | number)[]): Promise<T> {
  if (!kvConfigured) throw new Error("Storage not configured: connect Upstash Redis to the Vercel project");
  const res = await fetch(KV_URL!, {
    method: "POST",
    headers: { Authorization: `Bearer ${KV_TOKEN}` },
    body: JSON.stringify(cmd.map(String)),
    cache: "no-store",
  });
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(`Redis ${res.status}: ${body.error ?? "request failed"}`);
  return body.result as T;
}

/** Calls a Telegram Bot API method; throws with Telegram's description on failure. */
export async function telegram(method: string, payload: Record<string, unknown>) {
  if (!BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN not set");
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`Telegram ${method}: ${body.description ?? res.status}`);
  return body.result;
}

export const sendMessage = (chatId: string | number, html: string) =>
  telegram("sendMessage", { chat_id: chatId, text: html, parse_mode: "HTML", link_preview_options: { is_disabled: true } });

/** Escapes text for Telegram's HTML parse mode. */
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Webhook secret derived from the bot token, so it needs no extra env var. Telegram allows [A-Za-z0-9_-]. */
export const webhookSecret = () => createHash("sha256").update(`tracrypto-webhook:${BOT_TOKEN}`).digest("hex").slice(0, 48);

/** Constant-time string compare for secrets. */
export function safeEqual(a: string | null, b: string | undefined) {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
