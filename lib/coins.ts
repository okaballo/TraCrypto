export const COINS = ["BTC", "ETH", "BNB", "SOL", "XRP", "ADA", "DOGE", "AVAX", "LINK", "DOT", "TRX", "LTC", "PAXG"];

// Used to match headlines to a coin when AI analysis is unavailable.
export const COIN_NAMES: Record<string, string[]> = {
  BTC: ["Bitcoin"], ETH: ["Ethereum", "Ether"], BNB: ["BNB Chain", "Binance Coin"], SOL: ["Solana"],
  XRP: ["Ripple"], ADA: ["Cardano"], DOGE: ["Dogecoin"], AVAX: ["Avalanche"], LINK: ["Chainlink"],
  DOT: ["Polkadot"], TRX: ["Tron"], LTC: ["Litecoin"], PAXG: ["Pax Gold", "gold", "XAU", "bullion"],
};
