// Arabic gold-news digest: validation of the model's JSON, and measured moves after each headline.
// No imports so `npm test` can run it directly.

export type Direction = "up" | "down" | "neutral";
export type DigestItem = { i: number; headline: string; explanation: string; gold: Direction; usd: Direction; why: string };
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
    if (!headline || !explanation || !why || !DIRECTIONS.includes(r.gold as string) || !DIRECTIONS.includes(r.usd as string)) continue;
    seen.add(i);
    out.push({ i, headline, explanation, why, gold: r.gold as Direction, usd: r.usd as Direction });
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
