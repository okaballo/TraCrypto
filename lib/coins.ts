export const COINS = ["BTC", "ETH", "BNB", "SOL", "XRP", "ADA", "DOGE", "AVAX", "LINK", "DOT", "TRX", "LTC", "PAXG"];

// Used to match headlines to a coin when the AI didn't tag it.
export const COIN_NAMES: Record<string, string[]> = {
  BTC: ["Bitcoin"], ETH: ["Ethereum", "Ether"], BNB: ["BNB Chain", "Binance Coin"], SOL: ["Solana"],
  XRP: ["Ripple"], ADA: ["Cardano"], DOGE: ["Dogecoin"], AVAX: ["Avalanche"], LINK: ["Chainlink"],
  DOT: ["Polkadot"], TRX: ["Tron"], LTC: ["Litecoin"], PAXG: ["Pax Gold", "gold", "XAU", "bullion"],
};

type CoinNews = { title: string; summary: string; analysis: { effects: { coin: string }[] } | null };

/**
 * A headline is about a coin when the AI tagged it, or when it names the coin. Tickers must be in capitals
 * ("DOT", "LINK"), otherwise the words "dot" (Fed "dot plot") and "link" would match; full names match any case.
 */
export const aboutCoin = (item: CoinNews, coin: string) => {
  const text = `${item.title} ${item.summary}`;
  const names = COIN_NAMES[coin] ?? [];
  return (
    Boolean(item.analysis?.effects.some((e) => e.coin === coin)) ||
    new RegExp(`\\b${coin}\\b`).test(text) ||
    (names.length > 0 && new RegExp(`\\b(${names.join("|")})\\b`, "i").test(text))
  );
};
