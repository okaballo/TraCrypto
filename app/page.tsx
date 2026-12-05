import FearGreed from "./components/FearGreed";
import NewsDigest from "./components/NewsDigest";
import NewsFeed from "./components/NewsFeed";
import PriceTable from "./components/PriceTable";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">TraCrypto</h1>
        <p className="text-sm text-neutral-400">Live crypto prices, key levels, and news impact.</p>
      </header>
      <FearGreed />
      <PriceTable />
      <NewsDigest target="MARKET" />
      <NewsFeed />
    </main>
  );
}
