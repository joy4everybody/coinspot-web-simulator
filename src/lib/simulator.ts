import type {
  CoinQuote,
  CoinSymbol,
  SimLogEntry,
  SimTickPoint,
  SimTrade,
  SimulationConfig,
  SimulationInstance,
} from "./types";

export const SUPPORTED_COINS: CoinSymbol[] = [
  "BTC",
  "ETH",
  "SOL",
  "XRP",
  "DOGE",
  "ADA",
  "LTC",
  "LINK",
];

export const FALLBACK_QUOTES: Record<string, CoinQuote> = {
  BTC: { coin: "BTC", buyRate: 74530, sellRate: 74470, midRate: 74500 },
  ETH: { coin: "ETH", buyRate: 3820, sellRate: 3805, midRate: 3812.5 },
  SOL: { coin: "SOL", buyRate: 218.5, sellRate: 217.2, midRate: 217.85 },
  XRP: { coin: "XRP", buyRate: 2.18, sellRate: 2.15, midRate: 2.165 },
  DOGE: { coin: "DOGE", buyRate: 0.415, sellRate: 0.408, midRate: 0.4115 },
  ADA: { coin: "ADA", buyRate: 1.16, sellRate: 1.14, midRate: 1.15 },
  LTC: { coin: "LTC", buyRate: 142.8, sellRate: 141.9, midRate: 142.35 },
  LINK: { coin: "LINK", buyRate: 28.4, sellRate: 28.1, midRate: 28.25 },
};

export function createSimulation(
  config: SimulationConfig,
  autoStart = true,
  nowMs = Date.now()
): SimulationInstance {
  return {
    config: { ...config, coin: config.coin.toUpperCase() as CoinSymbol },
    running: autoStart,
    position: "CASH",
    cycleCount: 0,
    cashAud: config.initialAud,
    coinQty: 0,
    peakPrice: null,
    troughPrice: null,
    entryPrice: null,
    firstMidRate: null,
    lastMidRate: null,
    lastBuyRate: null,
    lastSellRate: null,
    lastTradeTs: 0,
    lastCheckTs: 0,
    emaValue: null,
    emaSamples: 0,
    totalFeesAud: 0,
    trades: [],
    history: [],
    logs: [
      {
        id: 1,
        timestamp: nowMs,
        cycle: 0,
        level: "info",
        message: `Initialized "${config.name}" with $${config.initialAud.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} AUD (${config.buyImmediately ? "Buy Immediately" : "Observe in Cash"}).`,
      },
    ],
    createdAt: nowMs,
  };
}

export function resetSimulation(
  sim: SimulationInstance,
  nowMs = Date.now()
): SimulationInstance {
  return createSimulation(sim.config, sim.running, nowMs);
}

export function getFeeRate(orderType: "market" | "instant"): number {
  return orderType === "instant" ? 0.01 : 0.001;
}

export function getSimulationEquity(
  sim: SimulationInstance,
  currentSellRate?: number
): number {
  const rate = currentSellRate ?? sim.lastSellRate ?? sim.lastMidRate ?? 0;
  return sim.cashAud + sim.coinQty * rate;
}

export function getBuyAndHoldEquity(
  sim: SimulationInstance,
  currentMidRate?: number
): number {
  const start = sim.firstMidRate;
  const curr = currentMidRate ?? sim.lastMidRate;
  if (!start || !curr || start <= 0) {
    return sim.config.initialAud;
  }
  const feeRate = getFeeRate(sim.config.orderType);
  const netInitial = sim.config.initialAud * (1 - feeRate);
  return (netInitial / start) * curr;
}

function computeNextEma(
  prevEma: number | null,
  prevSamples: number,
  emaPeriod: number | null,
  price: number
): { emaValue: number | null; emaSamples: number } {
  if (emaPeriod === null || emaPeriod < 2) {
    return { emaValue: null, emaSamples: 0 };
  }
  const samples = prevSamples + 1;
  let newEma: number;
  if (prevEma === null || samples === 1) {
    newEma = price;
  } else if (samples <= emaPeriod) {
    newEma = (prevEma * (samples - 1) + price) / samples;
  } else {
    const k = 2 / (emaPeriod + 1);
    newEma = price * k + prevEma * (1 - k);
  }
  return { emaValue: newEma, emaSamples: samples };
}

function fmtAud(val: number): string {
  return `$${val.toLocaleString("en-AU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtCoin(val: number): string {
  return val.toFixed(6).replace(/\.?0+$/, "");
}

export function stepSimulation(
  sim: SimulationInstance,
  quote: CoinQuote,
  nowMs = Date.now()
): SimulationInstance {
  const cfg = sim.config;
  const buyRate = quote.buyRate;
  const sellRate = quote.sellRate;
  const midRate = quote.midRate;

  if (buyRate <= 0 || sellRate <= 0) {
    return sim;
  }

  const nextCycle = sim.cycleCount + 1;
  const isFirstCycle = sim.cycleCount === 0;
  const feeRate = getFeeRate(cfg.orderType);

  const { emaValue, emaSamples } = computeNextEma(
    sim.emaValue,
    sim.emaSamples,
    cfg.emaPeriod,
    midRate
  );

  const cooldownElapsed =
    sim.lastTradeTs === 0 ||
    nowMs - sim.lastTradeTs >= cfg.cooldownSeconds * 1000;

  let position = sim.position;
  let cashAud = sim.cashAud;
  let coinQty = sim.coinQty;
  let peakPrice = sim.peakPrice;
  let troughPrice = sim.troughPrice;
  let entryPrice = sim.entryPrice;
  let lastTradeTs = sim.lastTradeTs;
  let totalFeesAud = sim.totalFeesAud;
  let trades = sim.trades;
  let logs = sim.logs;

  const appendLog = (
    level: SimLogEntry["level"],
    message: string,
    currentLogs: SimLogEntry[]
  ): SimLogEntry[] => {
    const nextId = (currentLogs[0]?.id ?? 0) + 1;
    const entry: SimLogEntry = {
      id: nextId,
      timestamp: nowMs,
      cycle: nextCycle,
      level,
      message,
    };
    return [entry, ...currentLogs].slice(0, 120);
  };

  let action: SimTickPoint["action"] =
    position === "HOLDING" ? "HOLD" : "WAIT_CASH";
  let anchorPrice = 0;
  let triggerPrice = 0;

  const formatBal = (cAud: number, cQty: number): string => {
    const eq = cAud + cQty * sellRate;
    if (cQty > 0) {
      return `Bal: ${fmtAud(eq)} (${fmtAud(cAud)} AUD + ${fmtCoin(cQty)} ${cfg.coin})`;
    }
    return `Bal: ${fmtAud(eq)} AUD`;
  };

  // Optional immediate buy on cycle 1 if explicitly requested
  if (isFirstCycle && position === "CASH" && cfg.buyImmediately) {
    const spendAud = Math.min(cfg.tradeSizeAud, cashAud);
    if (spendAud >= 1) {
      const feeAud = spendAud * feeRate;
      const netAud = spendAud - feeAud;
      const boughtQty = netAud / buyRate;

      cashAud -= spendAud;
      coinQty += boughtQty;
      totalFeesAud += feeAud;
      position = "HOLDING";
      peakPrice = sellRate;
      troughPrice = null;
      entryPrice = buyRate;
      lastTradeTs = nowMs;
      action = "BUY";

      const stopPrice = sellRate * (1 - cfg.sellDropPct / 100);
      anchorPrice = sellRate;
      triggerPrice = stopPrice;

      const trade: SimTrade = {
        id: trades.length + 1,
        timestamp: nowMs,
        side: "BUY",
        coin: cfg.coin,
        coinAmount: boughtQty,
        rate: buyRate,
        audAmount: spendAud,
        feeAud,
        balanceAfterAud: cashAud + coinQty * sellRate,
      };
      trades = [trade, ...trades];
      logs = appendLog(
        "buy",
        `[Cycle #${nextCycle}] Initial BUY ${fmtCoin(boughtQty)} ${cfg.coin} @ ${fmtAud(buyRate)} (Fee ${fmtAud(feeAud)}). Stop: ${fmtAud(stopPrice)} | ${formatBal(cashAud, coinQty)}`,
        logs
      );
    }
  } else if (position === "HOLDING") {
    const nextPeak = Math.max(peakPrice ?? sellRate, sellRate);
    peakPrice = nextPeak;
    const stopPrice = nextPeak * (1 - cfg.sellDropPct / 100);
    anchorPrice = nextPeak;
    triggerPrice = stopPrice;

    if (sellRate <= stopPrice && cooldownElapsed && coinQty > 0) {
      const grossAud = coinQty * sellRate;
      const feeAud = grossAud * feeRate;
      const netAud = grossAud - feeAud;
      const soldQty = coinQty;

      cashAud += netAud;
      coinQty = 0;
      totalFeesAud += feeAud;
      position = "CASH";
      peakPrice = null;
      troughPrice = buyRate;
      entryPrice = null;
      lastTradeTs = nowMs;
      action = "SELL";

      anchorPrice = buyRate;
      triggerPrice = buyRate * (1 + cfg.buyBouncePct / 100);

      const trade: SimTrade = {
        id: trades.length + 1,
        timestamp: nowMs,
        side: "SELL",
        coin: cfg.coin,
        coinAmount: soldQty,
        rate: sellRate,
        audAmount: netAud,
        feeAud,
        balanceAfterAud: cashAud,
      };
      trades = [trade, ...trades];
      logs = appendLog(
        "sell",
        `[Cycle #${nextCycle}] TRAILING STOP SELL ${fmtCoin(soldQty)} ${cfg.coin} @ ${fmtAud(sellRate)} (Peak ${fmtAud(nextPeak)}, -${cfg.sellDropPct}%). Received ${fmtAud(netAud)} | ${formatBal(cashAud, coinQty)}`,
        logs
      );
    } else {
      logs = appendLog(
        "info",
        `[Cycle #${nextCycle}] HOLD ${cfg.coin} | Sell: ${fmtAud(sellRate)} | Peak: ${fmtAud(nextPeak)} | Stop (-${cfg.sellDropPct}%): ${fmtAud(stopPrice)} | ${formatBal(cashAud, coinQty)}`,
        logs
      );
    }
  } else {
    // CASH state — observe market and track trough
    const nextTrough = Math.min(troughPrice ?? buyRate, buyRate);
    troughPrice = nextTrough;
    const reentryPrice = nextTrough * (1 + cfg.buyBouncePct / 100);
    anchorPrice = nextTrough;
    triggerPrice = reentryPrice;

    let emaOk = true;
    let emaNote = "";
    if (cfg.emaPeriod !== null && cfg.emaPeriod >= 2) {
      if (emaSamples < cfg.emaPeriod) {
        emaOk = false;
        emaNote = ` | EMA(${cfg.emaPeriod}) warming ${emaSamples}/${cfg.emaPeriod}`;
      } else if (emaValue !== null) {
        emaOk = buyRate > emaValue;
        emaNote = ` | EMA(${cfg.emaPeriod}): ${fmtAud(emaValue)}`;
      }
    }

    const spendAud = Math.min(cfg.tradeSizeAud, cashAud);
    if (
      buyRate >= reentryPrice &&
      emaOk &&
      cooldownElapsed &&
      spendAud >= 1
    ) {
      const feeAud = spendAud * feeRate;
      const netAud = spendAud - feeAud;
      const boughtQty = netAud / buyRate;

      cashAud -= spendAud;
      coinQty += boughtQty;
      totalFeesAud += feeAud;
      position = "HOLDING";
      peakPrice = sellRate;
      troughPrice = null;
      entryPrice = buyRate;
      lastTradeTs = nowMs;
      action = "BUY";

      const stopPrice = sellRate * (1 - cfg.sellDropPct / 100);
      anchorPrice = sellRate;
      triggerPrice = stopPrice;

      const trade: SimTrade = {
        id: trades.length + 1,
        timestamp: nowMs,
        side: "BUY",
        coin: cfg.coin,
        coinAmount: boughtQty,
        rate: buyRate,
        audAmount: spendAud,
        feeAud,
        balanceAfterAud: cashAud + coinQty * sellRate,
      };
      trades = [trade, ...trades];
      logs = appendLog(
        "buy",
        `[Cycle #${nextCycle}] BOUNCE BUY ${fmtCoin(boughtQty)} ${cfg.coin} @ ${fmtAud(buyRate)} (Trough ${fmtAud(nextTrough)}, +${cfg.buyBouncePct}%${emaNote}). Stop: ${fmtAud(stopPrice)} | ${formatBal(cashAud, coinQty)}`,
        logs
      );
    } else {
      logs = appendLog(
        "info",
        `[Cycle #${nextCycle}] WAIT (CASH) ${cfg.coin} | Buy: ${fmtAud(buyRate)} | Trough: ${fmtAud(nextTrough)} | Re-buy (+${cfg.buyBouncePct}%): ${fmtAud(reentryPrice)}${emaNote} | ${formatBal(cashAud, coinQty)}`,
        logs
      );
    }
  }

  const equityAud = cashAud + coinQty * sellRate;
  const point: SimTickPoint = {
    cycle: nextCycle,
    timestamp: nowMs,
    buyRate,
    sellRate,
    midRate,
    equityAud,
    position,
    action,
    anchorPrice,
    triggerPrice,
    emaValue,
  };

  return {
    ...sim,
    position,
    cycleCount: nextCycle,
    cashAud,
    coinQty,
    peakPrice,
    troughPrice,
    entryPrice,
    firstMidRate: sim.firstMidRate ?? midRate,
    lastMidRate: midRate,
    lastBuyRate: buyRate,
    lastSellRate: sellRate,
    lastTradeTs,
    lastCheckTs: nowMs,
    emaValue,
    emaSamples,
    totalFeesAud,
    trades,
    history: [...sim.history, point].slice(-180),
    logs,
  };
}

export function generateSyntheticQuotes(
  prevQuotes: Record<string, CoinQuote>,
  stepNumber: number,
  volatilityPct = 0.8
): Record<string, CoinQuote> {
  const next: Record<string, CoinQuote> = {};
  for (const coin of SUPPORTED_COINS) {
    const base = prevQuotes[coin] ?? FALLBACK_QUOTES[coin];
    // Combine smooth market wave with stochastic jitter so trailing stops & bounces trigger naturally
    const wave = Math.sin(stepNumber * 0.45 + coin.charCodeAt(0)) * (volatilityPct * 0.65);
    const noise = (Math.random() - 0.49) * volatilityPct;
    const pctChange = (wave + noise) / 100;
    const newMid = Math.max(0.0001, base.midRate * (1 + pctChange));
    const spreadRatio =
      base.midRate > 0 ? (base.buyRate - base.sellRate) / base.midRate : 0.002;
    const halfSpread = Math.max(0.0005, spreadRatio / 2);

    next[coin] = {
      coin,
      buyRate: newMid * (1 + halfSpread),
      sellRate: newMid * (1 - halfSpread),
      midRate: newMid,
    };
  }
  return next;
}

export function buildComparisonPresets(): SimulationConfig[] {
  return [
    {
      id: "preset-btc-tight",
      name: "BTC Tight 0.2%",
      coin: "BTC",
      initialAud: 5000,
      tradeSizeAud: 5000,
      sellDropPct: 0.2,
      buyBouncePct: 0.2,
      intervalSeconds: 15,
      orderType: "market",
      emaPeriod: null,
      cooldownSeconds: 0,
      buyImmediately: false,
    },
    {
      id: "preset-btc-balanced",
      name: "BTC Balanced 1.0%",
      coin: "BTC",
      initialAud: 5000,
      tradeSizeAud: 5000,
      sellDropPct: 1.0,
      buyBouncePct: 1.0,
      intervalSeconds: 15,
      orderType: "market",
      emaPeriod: null,
      cooldownSeconds: 0,
      buyImmediately: false,
    },
    {
      id: "preset-btc-hybrid",
      name: "BTC Hybrid 1.5% + EMA(8)",
      coin: "BTC",
      initialAud: 5000,
      tradeSizeAud: 5000,
      sellDropPct: 1.5,
      buyBouncePct: 1.5,
      intervalSeconds: 15,
      orderType: "market",
      emaPeriod: 8,
      cooldownSeconds: 0,
      buyImmediately: false,
    },
    {
      id: "preset-eth-swing",
      name: "ETH Swing 2.0%",
      coin: "ETH",
      initialAud: 5000,
      tradeSizeAud: 5000,
      sellDropPct: 2.0,
      buyBouncePct: 2.0,
      intervalSeconds: 15,
      orderType: "market",
      emaPeriod: null,
      cooldownSeconds: 0,
      buyImmediately: false,
    },
  ];
}
