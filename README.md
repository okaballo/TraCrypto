# TraCrypto

Live crypto prices, key levels, news impact (Groq `openai/gpt-oss-120b`), and analyst outlooks.

## Run locally

```
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project → Import** the repo. Defaults are fine (framework: Next.js).
3. Add `GROQ_API_KEY` (see `.env.example`) under **Settings → Environment Variables**, then redeploy.

Prices, charts and news need no keys. Only the AI impact analysis needs `GROQ_API_KEY`.

## How news works

- `/api/news` pulls RSS from CoinDesk, Cointelegraph, Decrypt, The Block and Bitcoin Magazine, plus gold news via Google News for PAXG (cached 2 min).
- The 20 newest headlines are sent to Groq, 3 at a time (stops on rate limit / errors and shows the error on the page); each result is cached for days (`use cache: remote`), so a headline is analyzed once.
- Model output is validated (`lib/impact.ts`) before it reaches the page.

## Analyst targets

`data/predictions.json` is curated by hand. Each entry needs a source link and the date the target was issued. Targets past their `by` date disappear automatically. Bump `reviewed` when you re-check the list.

## Tests

```
npm test
```

Not financial advice.
