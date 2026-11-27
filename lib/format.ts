/** Decimals to show for a price: cheap coins (DOGE, XRP…) need 5 or every level reads "0.06". */
export const priceDecimals = (n: number) => (n < 1 ? 5 : 2);

export const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: priceDecimals(n) });
