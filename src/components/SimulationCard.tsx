"use client";

import React, { useState } from "react";
import {
  Copy,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Trash2,
} from "lucide-react";
import {
  getBuyAndHoldEquity,
  getSimulationEquity,
} from "@/lib/simulator";
import type { CoinQuote, SimulationInstance } from "@/lib/types";
import { PriceChart } from "./PriceChart";

interface SimulationCardProps {
  sim: SimulationInstance;
  liveQuote?: CoinQuote;
  nowMs: number;
  onToggleRun: (id: string) => void;
  onStepOnce: (id: string) => void;
  onReset: (id: string) => void;
  onClone: (sim: SimulationInstance) => void;
  onDelete: (id: string) => void;
}

function fmtAud(val: number): string {
  return `$${val.toLocaleString("en-AU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function SimulationCard({
  sim,
  liveQuote,
  nowMs,
  onToggleRun,
  onStepOnce,
  onReset,
  onClone,
  onDelete,
}: SimulationCardProps) {
  const [tab, setTab] = useState<"logs" | "trades">("logs");

  const cfg = sim.config;
  const currentSell = liveQuote?.sellRate ?? sim.lastSellRate ?? 0;
  const currentBuy = liveQuote?.buyRate ?? sim.lastBuyRate ?? 0;
  const currentMid = liveQuote?.midRate ?? sim.lastMidRate ?? 0;

  const equity = getSimulationEquity(sim, currentSell || undefined);
  const pnl = equity - cfg.initialAud;
  const pnlPct = cfg.initialAud > 0 ? (pnl / cfg.initialAud) * 100 : 0;

  const bhEquity = getBuyAndHoldEquity(sim, currentMid || undefined);
  const bhPnlPct =
    cfg.initialAud > 0 ? ((bhEquity - cfg.initialAud) / cfg.initialAud) * 100 : 0;

  const elapsedSec = sim.lastCheckTs > 0 ? (nowMs - sim.lastCheckTs) / 1000 : cfg.intervalSeconds;
  const remainingSec = Math.max(0, Math.ceil(cfg.intervalSeconds - elapsedSec));

  const anchorLabel = sim.position === "HOLDING" ? "Peak" : "Trough";
  const anchorVal =
    sim.position === "HOLDING" ? sim.peakPrice : sim.troughPrice;

  const triggerLabel =
    sim.position === "HOLDING"
      ? `Stop (-${cfg.sellDropPct}%)`
      : `Re-buy (+${cfg.buyBouncePct}%)`;
  const triggerVal =
    sim.position === "HOLDING" && sim.peakPrice !== null
      ? sim.peakPrice * (1 - cfg.sellDropPct / 100)
      : sim.position === "CASH" && sim.troughPrice !== null
      ? sim.troughPrice * (1 + cfg.buyBouncePct / 100)
      : null;

  return (
    <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-lg transition hover:border-slate-700">
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-white">
              {cfg.name}
            </h3>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
              {cfg.coin}/AUD
            </span>
            {sim.position === "HOLDING" ? (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                HOLDING
              </span>
            ) : (
              <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300 ring-1 ring-sky-500/30">
                OBSERVING CASH
              </span>
            )}
            {!sim.running && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                PAUSED
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Trade {fmtAud(cfg.tradeSizeAud)} • -{cfg.sellDropPct}% / +{cfg.buyBouncePct}% •{" "}
            {cfg.intervalSeconds}s • {cfg.orderType === "market" ? "Market 0.1%" : "Instant 1.0%"}
            {cfg.emaPeriod ? ` • EMA(${cfg.emaPeriod})` : ""}
            {cfg.cooldownSeconds > 0 ? ` • ${cfg.cooldownSeconds}s CD` : ""}
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title={sim.running ? "Pause" : "Resume"}
            onClick={() => onToggleRun(cfg.id)}
            className={`rounded-lg p-1.5 transition ${
              sim.running
                ? "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                : "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
            }`}
          >
            {sim.running ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            title="Run 1 check immediately"
            onClick={() => onStepOnce(cfg.id)}
            className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <StepForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Duplicate & edit"
            onClick={() => onClone(sim)}
            className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Reset simulation"
            onClick={() => onReset(cfg.id)}
            className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Delete simulation"
            onClick={() => onDelete(cfg.id)}
            className="rounded-lg bg-slate-800 p-1.5 text-rose-400 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Metrics row */}
      <div className="mb-3 grid grid-cols-4 gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            Balance
          </div>
          <div className="font-mono text-sm font-semibold text-white">
            {fmtAud(equity)}
          </div>
          <div
            className={`font-mono text-[11px] ${
              pnl >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {pnl >= 0 ? "+" : ""}
            {pnlPct.toFixed(2)}%
          </div>
        </div>

        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            {sim.position === "HOLDING" ? "Sell Quote" : "Buy Quote"}
          </div>
          <div className="font-mono text-sm font-semibold text-slate-100">
            {sim.position === "HOLDING"
              ? currentSell > 0
                ? fmtAud(currentSell)
                : "--"
              : currentBuy > 0
              ? fmtAud(currentBuy)
              : "--"}
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            B&H: {bhPnlPct >= 0 ? "+" : ""}
            {bhPnlPct.toFixed(2)}%
          </div>
        </div>

        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            {anchorLabel}
          </div>
          <div className="font-mono text-sm font-semibold text-slate-200">
            {anchorVal !== null ? fmtAud(anchorVal) : "--"}
          </div>
          <div className="truncate font-mono text-[11px] text-slate-400">
            {triggerLabel}: {triggerVal !== null ? fmtAud(triggerVal) : "--"}
          </div>
        </div>

        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            Activity
          </div>
          <div className="font-mono text-sm font-semibold text-slate-200">
            {sim.trades.length} trades
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            {sim.running ? `Next in ${remainingSec}s` : `Cycle #${sim.cycleCount}`}
          </div>
        </div>
      </div>

      {/* Holdings breakdown strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="font-mono">
          Cash: <strong className="text-slate-200">{fmtAud(sim.cashAud)}</strong>{" "}
          • {cfg.coin}:{" "}
          <strong className="text-slate-200">
            {sim.coinQty.toFixed(6).replace(/\.?0+$/, "") || "0"}
          </strong>
        </span>
        <span className="font-mono">
          Fees: <strong className="text-slate-300">{fmtAud(sim.totalFeesAud)}</strong>
          {sim.emaValue !== null && (
            <>
              {" "}
              • EMA({cfg.emaPeriod}):{" "}
              <strong className="text-amber-300">{fmtAud(sim.emaValue)}</strong>
            </>
          )}
        </span>
      </div>

      {/* Interactive Chart */}
      <PriceChart history={sim.history} position={sim.position} />

      {/* Logs / Trades Tabs */}
      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between border-b border-slate-800 pb-1">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab("logs")}
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                tab === "logs"
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Live Log ({sim.logs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("trades")}
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                tab === "trades"
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Trades ({sim.trades.length})
            </button>
          </div>
          <span className="font-mono text-[10px] text-slate-500">
            Cycle #{sim.cycleCount}
          </span>
        </div>

        <div className="h-32 overflow-y-auto rounded-lg border border-slate-800/80 bg-slate-950/70 p-2 font-mono text-[11px]">
          {tab === "logs" ? (
            <div className="space-y-1">
              {sim.logs.map((entry) => {
                const time = new Date(entry.timestamp).toLocaleTimeString("en-AU", {
                  hour12: false,
                });
                const colorClass =
                  entry.level === "buy"
                    ? "text-emerald-300"
                    : entry.level === "sell"
                    ? "text-rose-300"
                    : "text-slate-300";
                return (
                  <div key={entry.id} className={`leading-relaxed ${colorClass}`}>
                    <span className="text-slate-500">[{time}]</span>{" "}
                    {entry.message}
                  </div>
                );
              })}
            </div>
          ) : sim.trades.length === 0 ? (
            <div className="flex h-full items-center justify-center text-slate-500">
              No trades executed yet — observing market.
            </div>
          ) : (
            <div className="space-y-1.5">
              {sim.trades.map((t) => {
                const time = new Date(t.timestamp).toLocaleTimeString("en-AU", {
                  hour12: false,
                });
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between border-b border-slate-800/50 pb-1 last:border-0"
                  >
                    <span>
                      <span
                        className={`mr-1.5 font-semibold ${
                          t.side === "BUY" ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {t.side}
                      </span>
                      <span className="text-slate-200">
                        {t.coinAmount.toFixed(6).replace(/\.?0+$/, "")} {t.coin}
                      </span>{" "}
                      <span className="text-slate-400">@ {fmtAud(t.rate)}</span>
                    </span>
                    <span className="text-slate-400">
                      {time} • Fee {fmtAud(t.feeAud)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
