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

- `/api/news` pulls RSS from CoinDesk, Cointelegraph, Decrypt, The Block and Bitcoin Magazine, plus gold news from financial outlets (Kitco, Reuters, FXStreet...) via Google News for PAXG (cached 2 min). Every coin page and the home page have an Arabic AI digest of their news (`/api/digest?target=BTC|PAXG|MARKET`, regenerated at most every 30 minutes to stay inside Groq's free quota). The PAXG page also has a simple gold vs US Dollar Index (DXY, from Yahoo Finance) scoreboard: % change over 24h or 7 days with a plain-language verdict.
- The 20 newest headlines are sent to Groq, 3 at a time (stops on rate limit / errors and shows the error on the page); each result is cached for days (`use cache: remote`), so a headline is analyzed once.
- Model output is validated (`lib/impact.ts`) before it reaches the page.

## Phone alerts (Telegram)

Every 5 minutes `/api/alerts` checks for confirmed 4H level breaks (volume ≥1.5× average), high-impact news and your price alerts, and messages your Telegram. Each event is sent once.

1. **Create the bot.** In Telegram, open **@BotFather**, send `/newbot`, pick a name and a username ending in `bot`. Copy the token it gives you.
2. **Add storage.** Vercel → your project → **Storage** → **Create Database** → **Upstash for Redis** (free) → connect it to this project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. **Add variables** in Vercel → Settings → Environment Variables:
   - `TELEGRAM_BOT_TOKEN` = the BotFather token
   - `CRON_SECRET` = a long random string, e.g. from PowerShell: `[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')`

   Then redeploy (push a commit, or Deployments → Redeploy).
4. **Schedule the checks.** At [cron-job.org](https://cron-job.org) create a cron job:
   - URL: `https://<your-app>.vercel.app/api/alerts`
   - Schedule: every 5 minutes
   - Advanced → Headers: `Authorization` = `Bearer <your CRON_SECRET>`

   Use **Test run**: the first run connects the bot and quietly records events that already happened, so you aren't flooded.
5. **Link your chat.** Open your bot in Telegram and send `/start`. It replies with your chat ID. Add `TELEGRAM_CHAT_ID` = that number in Vercel and redeploy. From now on the bot only answers you.
6. **Price alerts** are set by messaging the bot:
   - `/alert BTC > 65000` or `/alert ETH below 1500` (also `65k`, `$0.06`)
   - `/alerts` lists them, `/delete 2` removes #2

   Each price alert fires once, then is removed.

Preview without sending: open `/api/alerts?dry=1` with the same `Authorization` header (locally no header is needed).

## Analyst targets

`data/predictions.json` is curated by hand. Each entry needs a source link and the date the target was issued. Targets past their `by` date disappear automatically. Bump `reviewed` when you re-check the list.

## Tests

```
npm test
```

Not financial advice.
