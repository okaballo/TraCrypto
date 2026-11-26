"use client";

import Link from "next/link";
import { COINS } from "@/lib/coins";
import { useBinanceTickers } from "@/lib/binance";
import { usd } from "@/lib/format";

const compact = (n: number) => n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });

export default function PriceTable() {
  const { tickers, status } = useBinanceTickers();

  return (
    <section className="w-full">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Markets</h2>
        <span className="flex items-center gap-2 text-sm text-neutral-400" role="status">
          <span className={`h-2 w-2 rounded-full ${status === "live" ? "bg-emerald-500" : status === "error" ? "bg-red-500" : "bg-amber-500"}`} />
          {status === "live" ? "Live" : status === "error" ? "Reconnecting…" : "Connecting…"}
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm tabular-nums">
          <thead className="bg-neutral-900 text-neutral-400">
            <tr>
              <th scope="col" className="px-4 py-3 text-left font-medium">Coin</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Price</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">24h</th>
              <th scope="col" className="hidden px-4 py-3 text-right font-medium sm:table-cell">24h High</th>
              <th scope="col" className="hidden px-4 py-3 text-right font-medium sm:table-cell">24h Low</th>
              <th scope="col" className="hidden px-4 py-3 text-right font-medium md:table-cell">Volume (USDT)</th>
            </tr>
          </thead>
          <tbody>
            {COINS.map((coin) => {
              const t = tickers[coin];
              const change = t ? ((t.price - t.open) / t.open) * 100 : 0;
              return (
                <tr key={coin} className="border-t border-neutral-800 hover:bg-neutral-900/60">
                  <th scope="row" className="px-4 py-3 text-left font-semibold">
                    <Link href={`/coin/${coin.toLowerCase()}`} className="hover:text-emerald-400 hover:underline">{coin}</Link>
                  </th>
                  <td className="px-4 py-3 text-right">{t ? usd(t.price) : "—"}</td>
                  <td className={`px-4 py-3 text-right ${!t ? "text-neutral-500" : change >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {t ? `${change >= 0 ? "+" : ""}${change.toFixed(2)}%` : "—"}
                  </td>
                  <td className="hidden px-4 py-3 text-right text-neutral-300 sm:table-cell">{t ? usd(t.high) : "—"}</td>
                  <td className="hidden px-4 py-3 text-right text-neutral-300 sm:table-cell">{t ? usd(t.low) : "—"}</td>
                  <td className="hidden px-4 py-3 text-right text-neutral-300 md:table-cell">{t ? compact(t.quoteVolume) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
