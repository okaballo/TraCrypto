// Price-alert commands and checks. No imports so `npm test` can run it directly.

export type PriceAlert = { id: number; coin: string; op: ">" | "<"; price: number };

/**
 * Parses "BTC > 65000", "eth below 1,500", "doge above 0.06", "btc > 65k".
 * Returns an error message (string) when the input isn't usable.
 */
export function parseAlert(input: string, coins: string[]): Omit<PriceAlert, "id"> | string {
  const m = input.trim().match(/^([a-z]+)\s*(>|<|above|below|over|under)\s*\$?([\d,]*\.?\d+)\s*(k|m)?$/i);
  if (!m) return "Format: /alert BTC > 65000  (or: below, above)";
  const coin = m[1].toUpperCase();
  if (!coins.includes(coin)) return `Unknown coin ${coin}. Available: ${coins.join(", ")}`;
  const op = m[2] === ">" || /above|over/i.test(m[2]) ? ">" : "<";
  const price = parseFloat(m[3].replace(/,/g, "")) * (m[4]?.toLowerCase() === "k" ? 1e3 : m[4]?.toLowerCase() === "m" ? 1e6 : 1);
  if (!(price > 0) || !Number.isFinite(price)) return "Price must be a positive number.";
  return { coin, op, price };
}

/** Alerts whose condition is met at the current prices (coin -> price). Coins without a price are skipped. */
export function triggered(alerts: PriceAlert[], prices: Record<string, number>): PriceAlert[] {
  return alerts.filter((a) => {
    const p = prices[a.coin];
    return p !== undefined && (a.op === ">" ? p >= a.price : p <= a.price);
  });
}
