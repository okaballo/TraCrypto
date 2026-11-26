import data from "@/data/predictions.json";
import { usd } from "@/lib/format";

const fmtDate = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** Published analyst targets for one coin, with implied move from the live price. Data: data/predictions.json (curated, sourced). */
export default function AnalystOutlook({ coin, price }: { coin: string; price?: number }) {
  const today = new Date().toISOString().slice(0, 10);
  const rows = data.predictions.filter((p) => p.coin === coin && p.by >= today).sort((a, b) => a.by.localeCompare(b.by) || a.target - b.target);

  return (
    <div className="rounded-xl border border-neutral-800 p-4">
      <h2 className="mb-1 font-semibold">Analyst targets</h2>
      <p className="mb-3 text-xs text-neutral-500">Published forecasts, not advice. Reviewed {fmtDate(data.reviewed)}; targets may be outdated.</p>
      {rows.length === 0 ? (
        <p className="text-sm text-neutral-500">No tracked analyst targets for {coin} yet.</p>
      ) : (
        <ul className="flex flex-col gap-3 text-sm">
          {rows.map((p) => {
            const move = price ? ((p.target - price) / price) * 100 : null;
            return (
              <li key={`${p.firm}-${p.by}-${p.target}`} className="flex flex-col gap-0.5">
                <div className="flex justify-between gap-2 tabular-nums">
                  <span className="font-medium">{p.firm}</span>
                  <span>
                    {usd(p.target)}{" "}
                    {move !== null && (
                      <span className={move >= 0 ? "text-emerald-400" : "text-red-400"}>
                        {move >= 0 ? "+" : ""}{move.toFixed(0)}%
                      </span>
                    )}
                  </span>
                </div>
                <p className="text-xs text-neutral-400">
                  By {fmtDate(p.by)}{p.analyst && <> · {p.analyst}</>} · issued {fmtDate(p.issued)}
                </p>
                <p className="text-xs text-neutral-500">
                  {p.note} ·{" "}
                  <a href={p.source} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
                    {p.sourceName}
                  </a>
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
