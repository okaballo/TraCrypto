// Pure technical-analysis helpers. No imports so Node can run the tests directly (node --test).

export type Candle = { time: number; open: number; high: number; low: number; close: number };

/** Exponential moving average, seeded with the SMA of the first `period` values. Indexes before that are NaN. */
export function ema(values: number[], period: number): number[] {
  const out: number[] = new Array(values.length).fill(NaN);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Wilder's RSI. Indexes before `period` are NaN. */
export function rsi(closes: number[], period = 14): number[] {
  const out: number[] = new Array(closes.length).fill(NaN);
  if (closes.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  const value = () => (loss === 0 ? 100 : 100 - 100 / (1 + gain / loss));
  out[period] = value();
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = value();
  }
  return out;
}

/** Classic floor-trader pivots from the previous completed period's high/low/close. */
export function pivots({ high, low, close }: Pick<Candle, "high" | "low" | "close">) {
  const P = (high + low + close) / 3;
  return {
    R3: high + 2 * (P - low),
    R2: P + (high - low),
    R1: 2 * P - low,
    P,
    S1: 2 * P - high,
    S2: P - (high - low),
    S3: low - 2 * (high - P),
  };
}

export type Zone = { price: number; touches: number; kind: "support" | "resistance" };

/**
 * Support/resistance zones from swing points: a swing high is a candle whose high is the highest of
 * `n` candles on each side (same for lows). Swings within `tolerance` (fraction of price) are merged.
 * Returns the `perSide` nearest supports below and resistances above `current`, highest price first.
 */
export function swingZones(candles: Candle[], current: number, n = 5, tolerance = 0.006, perSide = 3): Zone[] {
  const points: number[] = [];
  for (let i = n; i < candles.length - n; i++) {
    const win = candles.slice(i - n, i + n + 1);
    if (win.every((c) => c.high <= candles[i].high)) points.push(candles[i].high);
    if (win.every((c) => c.low >= candles[i].low)) points.push(candles[i].low);
  }
  points.sort((a, b) => a - b);

  const clusters: number[][] = [];
  for (const p of points) {
    const last = clusters[clusters.length - 1];
    if (last && (p - last[0]) / last[0] <= tolerance) last.push(p);
    else clusters.push([p]);
  }

  const zones = clusters.map((c): Zone => {
    const price = c.reduce((a, b) => a + b, 0) / c.length;
    return { price, touches: c.length, kind: price >= current ? "resistance" : "support" };
  });
  const near = (kind: Zone["kind"]) =>
    zones
      .filter((z) => z.kind === kind)
      .sort((a, b) => Math.abs(a.price - current) - Math.abs(b.price - current))
      .slice(0, perSide);
  return [...near("resistance"), ...near("support")].sort((a, b) => b.price - a.price);
}
