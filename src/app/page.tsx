"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Layers,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  buildComparisonPresets,
  createSimulation,
  FALLBACK_QUOTES,
  generateSyntheticQuotes,
  getBuyAndHoldEquity,
  getSimulationEquity,
  resetSimulation,
  stepSimulation,
  SUPPORTED_COINS,
} from "@/lib/simulator";
import type {
  CoinQuote,
  FeedMode,
  PricesResponse,
  SimulationConfig,
  SimulationInstance,
} from "@/lib/types";
import { NewSimModal } from "@/components/NewSimModal";
import { SimulationCard } from "@/components/SimulationCard";

const STORAGE_KEY = "coinspot_web_simulator_v1";

function fmtAud(val: number): string {
  return `$${val.toLocaleString("en-AU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function SimulatorDashboard() {
  const [sims, setSims] = useState<SimulationInstance[]>(() =>
    buildComparisonPresets().map((cfg) => createSimulation(cfg, true))
  );
  const [hydrated, setHydrated] = useState(false);

  const [feedMode, setFeedMode] = useState<FeedMode>("live");
  const [volatilityPct, setVolatilityPct] = useState<number>(0.8);
  const [quotes, setQuotes] = useState<Record<string, CoinQuote>>(FALLBACK_QUOTES);
  const [priceSource, setPriceSource] = useState<string>("initializing");
  const [lastFetchAt, setLastFetchAt] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [modalOpen, setModalOpen] = useState(false);
  const [cloneTemplate, setCloneTemplate] = useState<
    Partial<SimulationConfig> | undefined
  >(undefined);

  const syntheticStepRef = useRef(0);
  const quotesRef = useRef(quotes);
  quotesRef.current = quotes;

  // Load persisted simulations on client mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as SimulationInstance[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSims(parsed);
        }
      }
    } catch {
      // Ignore storage parse issues
    } finally {
      setHydrated(true);
    }
  }, []);

  // Save simulations to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sims));
    } catch {
      // Ignore quota errors
    }
  }, [sims, hydrated]);

  // Fetch live CoinSpot prices (or step synthetic feed)
  const refreshFeed = useCallback(async () => {
    if (feedMode === "synthetic") {
      syntheticStepRef.current += 1;
      const next = generateSyntheticQuotes(
        quotesRef.current,
        syntheticStepRef.current,
        volatilityPct
      );
      setQuotes(next);
      setPriceSource("synthetic-wave");
      setLastFetchAt(Date.now());
      return;
    }

    try {
      const res = await fetch("/api/prices", { cache: "no-store" });
      const data = (await res.json()) as PricesResponse;
      if (data?.prices) {
        setQuotes(data.prices);
        setPriceSource(data.source);
        setLastFetchAt(data.fetchedAt || Date.now());
      }
    } catch {
      setPriceSource("fallback");
    }
  }, [feedMode, volatilityPct]);

  // Poll price feed every 5 seconds
  useEffect(() => {
    refreshFeed();
    const id = setInterval(refreshFeed, 5000);
    return () => clearInterval(id);
  }, [refreshFeed]);

  // 1-second scheduler checking each simulation's independent interval
  useEffect(() => {
    const id = setInterval(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);
      const currentQuotes = quotesRef.current;

      setSims((prev) => {
        let changed = false;
        const next = prev.map((sim) => {
          if (!sim.running) return sim;
          const dueMs = sim.config.intervalSeconds * 1000;
          if (sim.lastCheckTs === 0 || tickNow - sim.lastCheckTs >= dueMs) {
            const q = currentQuotes[sim.config.coin];
            if (q) {
              changed = true;
              return stepSimulation(sim, q, tickNow);
            }
          }
          return sim;
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Manual shock injector for synthetic stress testing
  const injectShock = (pctDelta: number) => {
    setFeedMode("synthetic");
    setQuotes((prev) => {
      const next: Record<string, CoinQuote> = {};
      for (const coin of SUPPORTED_COINS) {
        const q = prev[coin] ?? FALLBACK_QUOTES[coin];
        const factor = 1 + pctDelta / 100;
        next[coin] = {
          coin,
          buyRate: q.buyRate * factor,
          sellRate: q.sellRate * factor,
          midRate: q.midRate * factor,
        };
      }
      return next;
    });
    setPriceSource("manual-shock");
    setLastFetchAt(Date.now());
  };

  // Simulation actions
  const handleToggleRun = (id: string) => {
    setSims((prev) =>
      prev.map((s) =>
        s.config.id === id ? { ...s, running: !s.running } : s
      )
    );
  };

  const handleStepOnce = (id: string) => {
    const tickNow = Date.now();
    setSims((prev) =>
      prev.map((s) => {
        if (s.config.id !== id) return s;
        const q = quotes[s.config.coin];
        return q ? stepSimulation(s, q, tickNow) : s;
      })
    );
  };

  const handleStepAll = () => {
    const tickNow = Date.now();
    setSims((prev) =>
      prev.map((s) => {
        const q = quotes[s.config.coin];
        return q ? stepSimulation(s, q, tickNow) : s;
      })
    );
  };

  const handleReset = (id: string) => {
    setSims((prev) =>
      prev.map((s) => (s.config.id === id ? resetSimulation(s) : s))
    );
  };

  const handleClone = (sim: SimulationInstance) => {
    setCloneTemplate({
      ...sim.config,
      name: `${sim.config.name} (Copy)`,
    });
    setModalOpen(true);
  };

  const handleDelete = (id: string) => {
    setSims((prev) => prev.filter((s) => s.config.id !== id));
  };

  const handleCreate = (config: SimulationConfig) => {
    setSims((prev) => [createSimulation(config, true), ...prev]);
  };

  const handleStartAll = () => {
    setSims((prev) => prev.map((s) => ({ ...s, running: true })));
  };

  const handlePauseAll = () => {
    setSims((prev) => prev.map((s) => ({ ...s, running: false })));
  };

  const handleLoadComparisonPack = () => {
    setSims(buildComparisonPresets().map((cfg) => createSimulation(cfg, true)));
  };

  // Aggregate summary stats
  const summary = useMemo(() => {
    let totalInitial = 0;
    let totalEquity = 0;
    let totalTrades = 0;
    let runningCount = 0;
    let bestName = "--";
    let bestPct = -Infinity;

    for (const s of sims) {
      if (s.running) runningCount += 1;
      const q = quotes[s.config.coin];
      const eq = getSimulationEquity(s, q?.sellRate);
      const pct =
        s.config.initialAud > 0
          ? ((eq - s.config.initialAud) / s.config.initialAud) * 100
          : 0;
      totalInitial += s.config.initialAud;
      totalEquity += eq;
      totalTrades += s.trades.length;
      if (pct > bestPct) {
        bestPct = pct;
        bestName = s.config.name;
      }
    }
    return {
      totalInitial,
      totalEquity,
      totalPnl: totalEquity - totalInitial,
      totalTrades,
      runningCount,
      bestName,
      bestPct: sims.length > 0 ? bestPct : 0,
    };
  }, [sims, quotes]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">
                CoinSpot Multi-Strategy Simulator
              </h1>
              <p className="text-xs text-slate-400">
                Observe multiple simultaneous trailing-trend strategies in real time (zero real funds).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Feed selector */}
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setFeedMode("live")}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                  feedMode === "live"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Radio className="h-3.5 w-3.5" />
                Live CoinSpot
              </button>
              <button
                type="button"
                onClick={() => setFeedMode("synthetic")}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                  feedMode === "synthetic"
                    ? "bg-violet-500/20 text-violet-300"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                Synthetic Wave
              </button>
            </div>

            <button
              type="button"
              onClick={handleStartAll}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-slate-800"
            >
              <Play className="h-3.5 w-3.5" />
              Start All
            </button>
            <button
              type="button"
              onClick={handlePauseAll}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-slate-800"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause All
            </button>
            <button
              type="button"
              onClick={handleStepAll}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Check All Now
            </button>
            <button
              type="button"
              onClick={() => {
                setCloneTemplate(undefined);
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" />
              New Simulation
            </button>
          </div>
        </div>

        {/* Live Market Ticker Bar */}
        <div className="border-t border-slate-800/70 bg-slate-900/50">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs sm:px-6">
            <div className="flex flex-wrap items-center gap-4 overflow-x-auto">
              {(["BTC", "ETH", "SOL", "XRP", "DOGE"] as const).map((sym) => {
                const q = quotes[sym];
                return (
                  <div key={sym} className="flex items-center gap-1.5 font-mono">
                    <span className="font-semibold text-slate-300">{sym}</span>
                    <span className="text-slate-100">
                      {q ? fmtAud(q.midRate) : "--"}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {feedMode === "synthetic" && (
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] text-slate-400">
                    Vol {volatilityPct.toFixed(1)}%
                  </label>
                  <input
                    type="range"
                    min="0.2"
                    max="3.5"
                    step="0.2"
                    value={volatilityPct}
                    onChange={(e) => setVolatilityPct(Number(e.target.value))}
                    className="w-16 accent-violet-400"
                  />
                  <button
                    type="button"
                    onClick={() => injectShock(2.0)}
                    className="flex items-center gap-0.5 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
                  >
                    <TrendingUp className="h-3 w-3" /> +2%
                  </button>
                  <button
                    type="button"
                    onClick={() => injectShock(-2.0)}
                    className="flex items-center gap-0.5 rounded bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/25"
                  >
                    <TrendingDown className="h-3 w-3" /> -2%
                  </button>
                </div>
              )}

              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                Feed: {priceSource}
                {lastFetchAt > 0
                  ? ` @ ${new Date(lastFetchAt).toLocaleTimeString("en-AU", {
                      hour12: false,
                    })}`
                  : ""}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Global KPI Strip */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
            <div className="text-xs text-slate-400">Running Simulations</div>
            <div className="mt-1 font-mono text-xl font-semibold text-white">
              {summary.runningCount}{" "}
              <span className="text-sm font-normal text-slate-500">
                / {sims.length}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
            <div className="text-xs text-slate-400">Combined Sim Equity</div>
            <div className="mt-1 font-mono text-xl font-semibold text-white">
              {fmtAud(summary.totalEquity)}
            </div>
            <div
              className={`font-mono text-xs ${
                summary.totalPnl >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {summary.totalPnl >= 0 ? "+" : ""}
              {fmtAud(summary.totalPnl)} total P&amp;L
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
            <div className="text-xs text-slate-400">Top Performer</div>
            <div className="mt-1 truncate text-base font-semibold text-white">
              {summary.bestName}
            </div>
            <div
              className={`font-mono text-xs ${
                summary.bestPct >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {summary.bestPct >= 0 ? "+" : ""}
              {summary.bestPct.toFixed(2)}% ROI
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
            <div>
              <div className="text-xs text-slate-400">Total Simulated Trades</div>
              <div className="mt-1 font-mono text-xl font-semibold text-white">
                {summary.totalTrades}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLoadComparisonPack}
              className="mt-1 flex items-center gap-1 self-start text-[11px] font-medium text-sky-400 hover:text-sky-300"
            >
              <Layers className="h-3.5 w-3.5" />
              Reset to 4-Strategy Comparison Pack
            </button>
          </div>
        </section>

        {/* Side-by-Side Comparison Leaderboard */}
        {sims.length > 0 && (
          <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
            <div className="border-b border-slate-800 px-4 py-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Simultaneous Strategy Comparison
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800/80 bg-slate-950/50 text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Strategy</th>
                    <th className="px-4 py-2.5">Coin</th>
                    <th className="px-4 py-2.5">Rules</th>
                    <th className="px-4 py-2.5">State</th>
                    <th className="px-4 py-2.5 text-right">Start AUD</th>
                    <th className="px-4 py-2.5 text-right">Current Equity</th>
                    <th className="px-4 py-2.5 text-right">ROI %</th>
                    <th className="px-4 py-2.5 text-right">Buy &amp; Hold %</th>
                    <th className="px-4 py-2.5 text-right">Trades</th>
                    <th className="px-4 py-2.5 text-right">Fees</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {sims.map((s) => {
                    const q = quotes[s.config.coin];
                    const eq = getSimulationEquity(s, q?.sellRate);
                    const roi =
                      s.config.initialAud > 0
                        ? ((eq - s.config.initialAud) / s.config.initialAud) * 100
                        : 0;
                    const bhEq = getBuyAndHoldEquity(s, q?.midRate);
                    const bhRoi =
                      s.config.initialAud > 0
                        ? ((bhEq - s.config.initialAud) / s.config.initialAud) * 100
                        : 0;
                    return (
                      <tr key={s.config.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-2 font-sans font-medium text-white">
                          {s.config.name}
                        </td>
                        <td className="px-4 py-2 text-slate-300">{s.config.coin}</td>
                        <td className="px-4 py-2 font-sans text-slate-400">
                          -{s.config.sellDropPct}% / +{s.config.buyBouncePct}% •{" "}
                          {s.config.intervalSeconds}s
                          {s.config.emaPeriod ? ` • EMA(${s.config.emaPeriod})` : ""}
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              s.position === "HOLDING"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-sky-500/15 text-sky-300"
                            }`}
                          >
                            {s.position}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right text-slate-300">
                          {fmtAud(s.config.initialAud)}
                        </td>
                        <td className="px-4 py-2 text-right font-semibold text-white">
                          {fmtAud(eq)}
                        </td>
                        <td
                          className={`px-4 py-2 text-right font-semibold ${
                            roi >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {roi >= 0 ? "+" : ""}
                          {roi.toFixed(2)}%
                        </td>
                        <td
                          className={`px-4 py-2 text-right ${
                            bhRoi >= 0 ? "text-slate-300" : "text-slate-400"
                          }`}
                        >
                          {bhRoi >= 0 ? "+" : ""}
                          {bhRoi.toFixed(2)}%
                        </td>
                        <td className="px-4 py-2 text-right text-slate-200">
                          {s.trades.length}
                        </td>
                        <td className="px-4 py-2 text-right text-slate-400">
                          {fmtAud(s.totalFeesAud)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Simulation Cards Grid */}
        {sims.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 py-16 text-center">
            <p className="text-sm text-slate-300">No active simulations yet.</p>
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={handleLoadComparisonPack}
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700"
              >
                Load 4-Strategy Comparison Pack
              </button>
              <button
                type="button"
                onClick={() => {
                  setCloneTemplate(undefined);
                  setModalOpen(true);
                }}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                + New Simulation
              </button>
            </div>
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {sims.map((sim) => (
              <SimulationCard
                key={sim.config.id}
                sim={sim}
                liveQuote={quotes[sim.config.coin]}
                nowMs={nowMs}
                onToggleRun={handleToggleRun}
                onStepOnce={handleStepOnce}
                onReset={handleReset}
                onClone={handleClone}
                onDelete={handleDelete}
              />
            ))}
          </section>
        )}
      </main>

      <NewSimModal
        key={modalOpen ? cloneTemplate?.name ?? "new" : "closed"}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreate={handleCreate}
        initialTemplate={cloneTemplate}
      />
    </div>
  );
}
