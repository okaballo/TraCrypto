import { cacheLife } from "next/cache";
import { connection } from "next/server";

// US Dollar Index (DXY), hourly, last 7 days. Yahoo's chart API is keyless but unofficial and has no CORS, hence this proxy.
// shortcut: no fallback source; if Yahoo blocks server requests, switch to an inverse EUR/USD proxy (Binance EURUSDT).
async function getDxy(): Promise<{ time: number; value: number }[]> {
  "use cache: remote";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  const res = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/DX-Y.NYB?interval=1h&range=7d", {
    headers: { "User-Agent": "Mozilla/5.0 (TraCrypto)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Yahoo ${res.status}`);
  const r = (await res.json()).chart?.result?.[0];
  const times: number[] = r?.timestamp ?? [];
  const closes: (number | null)[] = r?.indicators?.quote?.[0]?.close ?? [];
  // Hours with no trade (weekends, gaps) come back as null.
  return times.flatMap((t, i) => (typeof closes[i] === "number" ? [{ time: t, value: closes[i] as number }] : []));
}

export async function GET() {
  await connection();
  try {
    return Response.json({ points: await getDxy() });
  } catch {
    return Response.json({ points: [], error: "Dollar index unavailable right now" }, { status: 502 });
  }
}
