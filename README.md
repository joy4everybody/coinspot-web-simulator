# CoinSpot Multi-Strategy Web Simulator

A Next.js web application for running and observing **multiple simultaneous trailing-trend crypto simulations** side-by-side with different coins, thresholds, check intervals, EMA filters, and fee models—completely separate from the Python CLI tool in the parent directory.

## Features

- **Simultaneous Multi-Simulation Engine**: Run 2, 4, or 10+ independent simulations at the same time (e.g., `0.2%` vs `1.0%` vs `1.5% + EMA(8)` vs `ETH 2.0%`), each with its own check interval, starting cash, trade size, and cooldown.
- **Observe-First Default**: Simulations start in `CASH`, track the observed market `trough`, and wait for your `+bounce%` before executing the first buy (with an optional "Buy immediately on Cycle #1" toggle).
- **Two Price Feeds**:
  - **Live CoinSpot**: Polls real CoinSpot AUD bid/ask prices via `/api/prices` (`https://www.coinspot.com.au/pubapi/v2/latest`).
  - **Synthetic Wave + Shock Injector**: Fast-test volatile markets with adjustable volatility and instant `+2%` / `-2%` shock buttons.
- **Interactive Charts & Comparison Leaderboard**: Per-simulation SVG price + trigger + EMA charts with Buy/Sell markers, live logs, trade history, fees, and ROI vs. Buy & Hold.

## Getting Started

```bash
cd web-simulator
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Tests & Production Build

```bash
npm test
npm run build
```
# coinspot-web-simulator
