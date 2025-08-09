
# Portfolio Tracker (Next.js + TypeScript)

## Quickstart
```bash
pnpm i   # or npm i / yarn
cp .env.local.example .env.local
# edit .env.local with your FINNHUB_API_KEY
pnpm dev
```

## Real data
- Stocks: Finnhub `/stock/candle` (daily)
- Crypto: CoinGecko `market_chart`
- FX: Frankfurter (ECB)

BSU accrues at **6.6% p.a.** with **daily compounding** (based on your BSU transactions).
CS Knife uses a manual flat value series (update later with checkpoints).

### Notes
- NAV is computed on the server at `/api/nav?from=YYYY-MM-DD&to=YYYY-MM-DD` using carry-forward for missing prices.
