import Link from "next/link";
import { notFound } from "next/navigation";
import CoinChart from "@/app/components/CoinChart";
import GoldInsights from "@/app/components/GoldInsights";
import NewsDigest from "@/app/components/NewsDigest";
import NewsFeed from "@/app/components/NewsFeed";
import { COINS } from "@/lib/coins";

export const generateStaticParams = () => COINS.map((c) => ({ symbol: c.toLowerCase() }));

export async function generateMetadata({ params }: PageProps<"/coin/[symbol]">) {
  return { title: `${(await params).symbol.toUpperCase()} · TraCrypto` };
}

export default async function CoinPage({ params }: PageProps<"/coin/[symbol]">) {
  const coin = (await params).symbol.toUpperCase();
  if (!COINS.includes(coin)) notFound();

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
      <header>
        <Link href="/" className="text-sm text-neutral-400 hover:text-white">← All markets</Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">{coin} / USDT</h1>
      </header>
      <CoinChart coin={coin} />
      {coin === "PAXG" ? <GoldInsights /> : <NewsDigest target={coin} />}
      <NewsFeed coin={coin} limit={10} />
    </main>
  );
}
