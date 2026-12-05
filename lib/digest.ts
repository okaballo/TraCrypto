// Arabic news digest (per coin, gold, or the whole market): validation of the model's JSON, and measured moves after each headline.
// No imports so `npm test` can run it directly.

export type Direction = "up" | "down" | "neutral";
// effect = expected effect on the digest's subject (a coin, gold, or the crypto market); usd only for gold.
export type DigestItem = { i: number; headline: string; explanation: string; effect: Direction; usd?: Direction; why: string };
export type Digest = { summary: string; items: DigestItem[] };

const DIRECTIONS = ["up", "down", "neutral"];
const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Returns null when unusable. Drops items that are malformed, repeated, or point at a headline index outside 0..count-1. */
export function parseDigest(raw: string, count: number): Digest | null {
  let d: unknown;
  try {
    d = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!d || typeof d !== "object") return null;
  const { summary, items } = d as { summary?: unknown; items?: unknown };
  const s = text(summary, 800);
  if (!s || !Array.isArray(items)) return null;

  const seen = new Set<number>();
  const out: DigestItem[] = [];
  for (const it of items) {
    if (!it || typeof it !== "object") continue;
    const r = it as Record<string, unknown>;
    const i = r.i;
    const headline = text(r.headline, 250);
    const explanation = text(r.explanation, 500);
    const why = text(r.why, 500);
    if (typeof i !== "number" || !Number.isInteger(i) || i < 0 || i >= count || seen.has(i)) continue;
    if (!headline || !explanation || !why || !DIRECTIONS.includes(r.effect as string)) continue;
    seen.add(i);
    const item: DigestItem = { i, headline, explanation, why, effect: r.effect as Direction };
    if (DIRECTIONS.includes(r.usd as string)) item.usd = r.usd as Direction; // optional; ignored when invalid
    out.push(item);
  }
  return { summary: s, items: out };
}

/** % change from the first point at/after `since` (unix seconds) to the latest point. Null without data after it. */
export function changeSince(points: { time: number; value: number }[], since: number): number | null {
  const start = points.find((p) => p.time >= since);
  const end = points[points.length - 1];
  if (!start || !end || end.time === start.time) return null;
  return ((end.value - start.value) / start.value) * 100;
}

export type Relation = { tone: "normal" | "unusual" | "neutral"; text: string };

/**
 * Plain-language read of gold vs the dollar over the same period (both in %).
 * Moves under `flat` % count as "no real move" (the dollar index rarely moves more than ~0.5% a day). Usual pattern: dollar down -> gold up.
 */
export function goldDollarRelation(gold: number, usd: number, flat = 0.05): Relation {
  const g = Math.abs(gold) < flat ? 0 : Math.sign(gold);
  const u = Math.abs(usd) < flat ? 0 : Math.sign(usd);
  if (u === 0 && g === 0) return { tone: "neutral", text: "Quiet: neither gold nor the dollar has moved much." };
  if (u === 0) return { tone: "neutral", text: `The dollar is flat, so gold is moving ${g > 0 ? "up" : "down"} for other reasons (news, demand).` };
  if (g === 0) return { tone: "neutral", text: `The dollar is ${u > 0 ? "rising" : "falling"}, but gold isn't reacting yet.` };
  if (u < 0 && g > 0) return { tone: "normal", text: "Normal pattern: a weaker dollar is helping gold go up." };
  if (u > 0 && g < 0) return { tone: "normal", text: "Normal pattern: a stronger dollar is pushing gold down." };
  return g > 0
    ? { tone: "unusual", text: "Unusual: both are rising. This often means fear, with people buying safe havens." }
    : { tone: "unusual", text: "Unusual: both are falling. Gold is weak for reasons other than the dollar." };
}
