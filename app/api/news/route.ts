import { connection } from "next/server";
import { getNews } from "@/lib/news";

export async function GET() {
  await connection(); // run per request; getNews() handles the caching
  return Response.json(await getNews());
}
