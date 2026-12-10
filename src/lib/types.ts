export type CoinSymbol = "BTC" | "ETH" | "SOL" | "XRP" | "DOGE" | "ADA" | "LTC" | "LINK";

export type OrderType = "market" | "instant";

export type PositionState = "CASH" | "HOLDING";

export type FeedMode = "live" | "synthetic";

export interface CoinQuote {
  coin: string;
  buyRate: number; // ask
  sellRate: number; // bid
  midRate: number; // last / mid
}

export interface PricesResponse {
  status: "ok";
  source: "coinspot-live" | "fallback";
  fetchedAt: number;
  prices: Record<string, CoinQuote>;
  error?: string;
}

export interface SimulationConfig {
  id: string;
  name: string;
  coin: CoinSymbol;
  initialAud: number;
  tradeSizeAud: number;
  sellDropPct: number;
  buyBouncePct: number;
  intervalSeconds: number;
  orderType: OrderType;
  emaPeriod: number | null;
  cooldownSeconds: number;
  buyImmediately: boolean;
}

export interface SimTrade {
  id: number;
  timestamp: number;
  side: "BUY" | "SELL";
  coin: string;
  coinAmount: number;
  rate: number;
  audAmount: number;
  feeAud: number;
  balanceAfterAud: number;
}

export interface SimTickPoint {
  cycle: number;
  timestamp: number;
  buyRate: number;
  sellRate: number;
  midRate: number;
  equityAud: number;
  position: PositionState;
  action: "WAIT_CASH" | "HOLD" | "BUY" | "SELL";
  anchorPrice: number; // peak while HOLDING, trough while CASH
  triggerPrice: number; // stop while HOLDING, re-buy target while CASH
  emaValue: number | null;
}

export interface SimLogEntry {
  id: number;
  timestamp: number;
  cycle: number;
  level: "info" | "buy" | "sell" | "warn";
  message: string;
}

export interface SimulationInstance {
  config: SimulationConfig;
  running: boolean;
  position: PositionState;
  cycleCount: number;
  cashAud: number;
  coinQty: number;
  peakPrice: number | null;
  troughPrice: number | null;
  entryPrice: number | null;
  firstMidRate: number | null;
  lastMidRate: number | null;
  lastBuyRate: number | null;
  lastSellRate: number | null;
  lastTradeTs: number;
  lastCheckTs: number;
  emaValue: number | null;
  emaSamples: number;
  totalFeesAud: number;
  trades: SimTrade[];
  history: SimTickPoint[];
  logs: SimLogEntry[];
  createdAt: number;
}
