"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { SUPPORTED_COINS } from "@/lib/simulator";
import type { CoinSymbol, OrderType, SimulationConfig } from "@/lib/types";

interface NewSimModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (config: SimulationConfig) => void;
  initialTemplate?: Partial<SimulationConfig>;
}

export function NewSimModal({
  open,
  onClose,
  onCreate,
  initialTemplate,
}: NewSimModalProps) {
  const [name, setName] = useState(
    initialTemplate?.name ?? "Custom BTC Strategy"
  );
  const [coin, setCoin] = useState<CoinSymbol>(initialTemplate?.coin ?? "BTC");
  const [initialAud, setInitialAud] = useState(
    String(initialTemplate?.initialAud ?? 5000)
  );
  const [tradeSizeAud, setTradeSizeAud] = useState(
    String(initialTemplate?.tradeSizeAud ?? 5000)
  );
  const [sellDropPct, setSellDropPct] = useState(
    String(initialTemplate?.sellDropPct ?? 1.0)
  );
  const [buyBouncePct, setBuyBouncePct] = useState(
    String(initialTemplate?.buyBouncePct ?? 1.0)
  );
  const [intervalSeconds, setIntervalSeconds] = useState(
    String(initialTemplate?.intervalSeconds ?? 15)
  );
  const [orderType, setOrderType] = useState<OrderType>(
    initialTemplate?.orderType ?? "market"
  );
  const [emaPeriod, setEmaPeriod] = useState(
    initialTemplate?.emaPeriod ? String(initialTemplate.emaPeriod) : ""
  );
  const [cooldownSeconds, setCooldownSeconds] = useState(
    String(initialTemplate?.cooldownSeconds ?? 0)
  );
  const [buyImmediately, setBuyImmediately] = useState(
    initialTemplate?.buyImmediately ?? false
  );
  const [error, setError] = useState("");

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const initVal = Number(initialAud);
    const sizeVal = Number(tradeSizeAud);
    const dropVal = Number(sellDropPct);
    const bounceVal = Number(buyBouncePct);
    const intVal = Number(intervalSeconds);
    const emaVal = emaPeriod.trim() ? Number(emaPeriod) : null;
    const coolVal = Number(cooldownSeconds) || 0;

    if (!name.trim()) {
      setError("Please enter a simulation name.");
      return;
    }
    if (initVal < 10 || sizeVal < 1) {
      setError("Initial AUD must be >= $10 and trade size >= $1.");
      return;
    }
    if (dropVal <= 0 || bounceVal <= 0) {
      setError("Sell drop % and Buy bounce % must both be greater than 0.");
      return;
    }
    if (intVal < 2) {
      setError("Check interval must be at least 2 seconds.");
      return;
    }
    if (emaVal !== null && (!Number.isInteger(emaVal) || emaVal < 2)) {
      setError("EMA period must be a whole number >= 2 (or leave blank).");
      return;
    }

    onCreate({
      id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim(),
      coin,
      initialAud: initVal,
      tradeSizeAud: sizeVal,
      sellDropPct: dropVal,
      buyBouncePct: bounceVal,
      intervalSeconds: intVal,
      orderType,
      emaPeriod: emaVal,
      cooldownSeconds: Math.max(0, coolVal),
      buyImmediately,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Add Simultaneous Simulation
            </h2>
            <p className="text-xs text-slate-400">
              Configure independent rules and interval to compare side-by-side.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Simulation Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                placeholder="e.g. BTC 0.5% Scalper"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Coin
              </label>
              <select
                value={coin}
                onChange={(e) => setCoin(e.target.value as CoinSymbol)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {SUPPORTED_COINS.map((c) => (
                  <option key={c} value={c}>
                    {c} / AUD
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Starting Cash (AUD)
              </label>
              <input
                type="number"
                step="any"
                value={initialAud}
                onChange={(e) => setInitialAud(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Trade Size (AUD)
              </label>
              <input
                type="number"
                step="any"
                value={tradeSizeAud}
                onChange={(e) => setTradeSizeAud(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Sell Drop (%)
              </label>
              <input
                type="number"
                step="0.05"
                value={sellDropPct}
                onChange={(e) => setSellDropPct(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Buy Bounce (%)
              </label>
              <input
                type="number"
                step="0.05"
                value={buyBouncePct}
                onChange={(e) => setBuyBouncePct(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Interval (sec)
              </label>
              <input
                type="number"
                min="2"
                value={intervalSeconds}
                onChange={(e) => setIntervalSeconds(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Order Type
              </label>
              <select
                value={orderType}
                onChange={(e) => setOrderType(e.target.value as OrderType)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="market">Market (0.1% fee)</option>
                <option value="instant">Instant (1.0% fee)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                EMA Filter (opt)
              </label>
              <input
                type="number"
                min="2"
                placeholder="Off"
                value={emaPeriod}
                onChange={(e) => setEmaPeriod(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Cooldown (sec)
              </label>
              <input
                type="number"
                min="0"
                value={cooldownSeconds}
                onChange={(e) => setCooldownSeconds(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={buyImmediately}
              onChange={(e) => setBuyImmediately(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
            />
            <span>
              Buy immediately on Cycle #1{" "}
              <span className="text-slate-500">
                (unchecked = observe market in cash and wait for first +bounce%)
              </span>
            </span>
          </label>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Launch Simulation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
