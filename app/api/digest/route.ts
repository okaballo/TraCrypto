import { connection } from "next/server";
import { DIGEST_TARGETS, getDigest } from "@/lib/news";

const SLOT_MS = 30 * 60_000; // a digest is regenerated at most once per 30 minutes

// GET /api/digest?target=BTC | PAXG | MARKET
export async function GET(req: Request) {
  await connection();
  const target = new URL(req.url).searchParams.get("target")?.toUpperCase() ?? "";
  if (!DIGEST_TARGETS.includes(target)) return Response.json({ error: "Unknown target" }, { status: 400 });
  return Response.json(await getDigest(target, Math.floor(Date.now() / SLOT_MS)));
}
