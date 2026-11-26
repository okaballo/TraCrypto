# TraCrypto

Live crypto prices, key levels, news impact (Groq `llama-3.3-70b-versatile`), and analyst outlooks.

## Run locally

```
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project → Import** the repo. Defaults are fine (framework: Next.js).
3. From milestone 3 on, add the variables in `.env.example` under **Settings → Environment Variables**.

Milestone 1 needs no keys: prices come straight from Binance's public market-data stream in the browser.

Not financial advice.
