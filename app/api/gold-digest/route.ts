import { connection } from "next/server";
import { getGoldDigest } from "@/lib/news";

export async function GET() {
  await connection(); // run per request; getNews() and the digest itself are cached
  return Response.json(await getGoldDigest());
}
