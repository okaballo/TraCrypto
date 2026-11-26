// Validates the LLM's JSON before anything reaches the page. No imports so `npm test` can run it directly.

export type Effect = { coin: string; sentiment: "bullish" | "bearish" | "neutral"; impact: "low" | "medium" | "high"; reason: string };
export type Impact = { effects: Effect[]; horizon: "hours" | "days" | "weeks" };

const SENTIMENTS = ["bullish", "bearish", "neutral"];
const IMPACTS = ["low", "medium", "high"];
const HORIZONS = ["hours", "days", "weeks"];

/** Returns null when the model reply isn't usable. Drops individual effects that are malformed or name unknown coins. */
export function parseImpact(raw: string, coins: string[]): Impact | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || !Array.isArray((data as { effects?: unknown }).effects)) return null;
  const d = data as { effects: unknown[]; horizon?: unknown };

  const seen = new Set<string>();
  const effects: Effect[] = [];
  for (const e of d.effects) {
    if (!e || typeof e !== "object") continue;
    const { coin, sentiment, impact, reason } = e as Record<string, unknown>;
    const c = typeof coin === "string" ? coin.trim().toUpperCase() : "";
    if (!coins.includes(c) || seen.has(c)) continue;
    if (!SENTIMENTS.includes(sentiment as string) || !IMPACTS.includes(impact as string)) continue;
    if (typeof reason !== "string" || !reason.trim()) continue;
    seen.add(c);
    effects.push({ coin: c, sentiment: sentiment as Effect["sentiment"], impact: impact as Effect["impact"], reason: reason.trim().slice(0, 300) });
  }
  return { effects, horizon: HORIZONS.includes(d.horizon as string) ? (d.horizon as Impact["horizon"]) : "days" };
}
