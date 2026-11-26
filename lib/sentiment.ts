// Nets per-headline AI signals into one score per coin. No imports so `npm test` can run it directly.

type Signal = { coin: string; sentiment: "bullish" | "bearish" | "neutral"; impact: "low" | "medium" | "high" };
type Item = { published: number; analysis: { effects: Signal[] } | null };

export type Sentiment = { score: number; label: "bullish" | "bearish" | "mixed"; bullish: number; bearish: number; neutral: number };

const IMPACT_WEIGHT = { low: 1, medium: 2, high: 3 };
const SIGN = { bullish: 1, bearish: -1, neutral: 0 };
const HALF_LIFE_H = 12; // a day-old headline counts 1/4 as much as a fresh one
const MAX_AGE_H = 72;

/**
 * Score from -100 (all bearish) to +100 (all bullish), weighted by impact and recency.
 * Neutral signals add weight without direction, so they pull the score toward 0. Returns null with no signals.
 */
export function newsSentiment(items: Item[], coin: string, now = Date.now()): Sentiment | null {
  let net = 0;
  let total = 0;
  const counts = { bullish: 0, bearish: 0, neutral: 0 };
  for (const item of items) {
    const ageH = (now - item.published) / 3_600_000;
    if (ageH > MAX_AGE_H) continue;
    const decay = 0.5 ** (Math.max(ageH, 0) / HALF_LIFE_H);
    for (const e of item.analysis?.effects ?? []) {
      if (e.coin !== coin) continue;
      const w = IMPACT_WEIGHT[e.impact] * decay;
      net += SIGN[e.sentiment] * w;
      total += w;
      counts[e.sentiment]++;
    }
  }
  if (total === 0) return null;
  const score = Math.round((100 * net) / total);
  return { score, label: score >= 25 ? "bullish" : score <= -25 ? "bearish" : "mixed", ...counts };
}
