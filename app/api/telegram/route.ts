import { parseAlert, type PriceAlert } from "@/lib/alerts";
import { COINS } from "@/lib/coins";
import { usd } from "@/lib/format";
import { CHAT_ID, esc, kv, safeEqual, sendMessage, webhookSecret } from "@/lib/notify";

// Telegram calls this for every message to the bot (webhook registered by /api/alerts).
const MAX_ALERTS = 20;

const HELP = `<b>TraCrypto alerts</b>
I message you about level breaks (4H), high-impact news and your price alerts. Checked every 5 minutes.

/alert BTC &gt; 65000: alert when BTC goes above 65,000
/alert ETH below 1500: alert when ETH drops below 1,500
/alerts: list your price alerts
/delete 3: remove alert #3

Coins: ${COINS.join(", ")}`;

const describe = (a: PriceAlert) => `#${a.id} ${a.coin} ${a.op === ">" ? "above" : "below"} ${usd(a.price)}`;

async function handle(text: string): Promise<string> {
  const [cmd, ...rest] = text.trim().split(/\s+/);
  const command = cmd.toLowerCase().replace(/@.*$/, ""); // "/alert@MyBot" in group chats
  const arg = rest.join(" ");
  const load = async (): Promise<PriceAlert[]> => JSON.parse((await kv<string | null>("GET", "alerts:price")) ?? "[]");

  if (command === "/alert") {
    const parsed = parseAlert(arg, COINS);
    if (typeof parsed === "string") return esc(parsed);
    const alerts = await load();
    if (alerts.length >= MAX_ALERTS) return `You have ${MAX_ALERTS} alerts already. Remove one with /delete first.`;
    const alert = { id: Math.max(0, ...alerts.map((a) => a.id)) + 1, ...parsed };
    await kv("SET", "alerts:price", JSON.stringify([...alerts, alert]));
    return `✅ Alert set: ${describe(alert)}\nI&apos;ll message you once when it hits (checked every 5 min).`;
  }
  if (command === "/alerts") {
    const alerts = await load();
    return alerts.length ? `<b>Your price alerts</b>\n${alerts.map(describe).join("\n")}` : "No price alerts. Add one: /alert BTC &gt; 65000";
  }
  if (command === "/delete") {
    const id = Number(arg.replace("#", ""));
    const alerts = await load();
    if (!alerts.some((a) => a.id === id)) return "No alert with that number. See /alerts";
    await kv("SET", "alerts:price", JSON.stringify(alerts.filter((a) => a.id !== id)));
    return `🗑 Removed alert #${id}.`;
  }
  return HELP;
}

export async function POST(req: Request) {
  // Only Telegram knows the secret it was given in setWebhook.
  if (!safeEqual(req.headers.get("x-telegram-bot-api-secret-token"), webhookSecret())) return new Response(null, { status: 401 });

  const update = (await req.json().catch(() => null)) as { message?: { text?: string; chat?: { id?: number } } } | null;
  const text = update?.message?.text;
  const chatId = update?.message?.chat?.id;
  if (!text || chatId === undefined) return Response.json({ ok: true });

  try {
    if (!CHAT_ID) {
      // First-time setup: tell the owner which ID to configure.
      await sendMessage(chatId, `Your chat ID is <code>${chatId}</code>.\nAdd <b>TELEGRAM_CHAT_ID</b> = ${chatId} in Vercel → Settings → Environment Variables, then redeploy.`);
    } else if (String(chatId) === CHAT_ID) {
      await sendMessage(chatId, await handle(text));
    } // anyone else: ignore silently
  } catch (e) {
    console.error("telegram webhook", e);
  }
  // Always 200: otherwise Telegram keeps retrying the same message.
  return Response.json({ ok: true });
}
