"use client";

import React, { useMemo, useState } from "react";
import type { PositionState, SimTickPoint } from "@/lib/types";

interface PriceChartProps {
  history: SimTickPoint[];
  position: PositionState;
  height?: number;
}

export function PriceChart({ history, position, height = 132 }: PriceChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 460;
  const padX = 8;
  const padY = 12;

  const chartData = useMemo(() => {
    if (history.length === 0) {
      return null;
    }

    const values: number[] = [];
    for (const pt of history) {
      values.push(pt.midRate, pt.triggerPrice);
      if (pt.emaValue !== null) {
        values.push(pt.emaValue);
      }
    }

    let minVal = Math.min(...values);
    let maxVal = Math.max(...values);
    if (maxVal - minVal < maxVal * 0.0005) {
      const pad = Math.max(1, maxVal * 0.002);
      minVal -= pad;
      maxVal += pad;
    } else {
      const range = maxVal - minVal;
      minVal -= range * 0.12;
      maxVal += range * 0.12;
    }

    const xFor = (idx: number) => {
      if (history.length === 1) return width / 2;
      return padX + (idx / (history.length - 1)) * (width - padX * 2);
    };

    const yFor = (val: number) => {
      const ratio = (val - minVal) / (maxVal - minVal || 1);
      return height - padY - ratio * (height - padY * 2);
    };

    const pricePath = history
      .map((pt, i) => `${i === 0 ? "M" : "L"}${xFor(i).toFixed(1)},${yFor(pt.midRate).toFixed(1)}`)
      .join(" ");

    const areaPath =
      history.length > 1
        ? `${pricePath} L${xFor(history.length - 1).toFixed(1)},${height - padY} L${xFor(0).toFixed(1)},${height - padY} Z`
        : "";

    const emaPoints = history
      .map((pt, i) => (pt.emaValue !== null ? { i, val: pt.emaValue } : null))
      .filter((x): x is { i: number; val: number } => x !== null);

    const emaPath =
      emaPoints.length > 1
        ? emaPoints
            .map((p, idx) => `${idx === 0 ? "M" : "L"}${xFor(p.i).toFixed(1)},${yFor(p.val).toFixed(1)}`)
            .join(" ")
        : "";

    const latest = history[history.length - 1];
    const triggerY = yFor(latest.triggerPrice);

    return {
      minVal,
      maxVal,
      xFor,
      yFor,
      pricePath,
      areaPath,
      emaPath,
      triggerY,
      latest,
    };
  }, [history, height]);

  if (!chartData || history.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-slate-800/80 bg-slate-950/50 text-xs text-slate-500"
        style={{ height }}
      >
        Waiting for first price check...
      </div>
    );
  }

  const hovered = hoverIdx !== null ? history[hoverIdx] : null;
  const gradId = `priceGrad-${position}-${history.length}`;

  return (
    <div className="relative rounded-lg border border-slate-800/80 bg-slate-950/60 p-1.5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor={position === "HOLDING" ? "#10b981" : "#38bdf8"}
              stopOpacity="0.25"
            />
            <stop
              offset="100%"
              stopColor={position === "HOLDING" ? "#10b981" : "#38bdf8"}
              stopOpacity="0"
            />
          </linearGradient>
        </defs>

        {/* Trigger threshold line */}
        <line
          x1={padX}
          y1={chartData.triggerY}
          x2={width - padX}
          y2={chartData.triggerY}
          stroke={position === "HOLDING" ? "#f43f5e" : "#10b981"}
          strokeWidth="1.2"
          strokeDasharray="4 4"
          opacity="0.75"
        />

        {chartData.areaPath && (
          <path d={chartData.areaPath} fill={`url(#${gradId})`} />
        )}

        {chartData.emaPath && (
          <path
            d={chartData.emaPath}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1.4"
            strokeDasharray="2 2"
            opacity="0.85"
          />
        )}

        {history.length > 1 ? (
          <path
            d={chartData.pricePath}
            fill="none"
            stroke={position === "HOLDING" ? "#34d399" : "#38bdf8"}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : (
          <circle
            cx={chartData.xFor(0)}
            cy={chartData.yFor(history[0].midRate)}
            r="3.5"
            fill="#38bdf8"
          />
        )}

        {/* Buy / Sell event markers */}
        {history.map((pt, idx) => {
          if (pt.action !== "BUY" && pt.action !== "SELL") return null;
          const cx = chartData.xFor(idx);
          const cy = chartData.yFor(pt.midRate);
          const isBuy = pt.action === "BUY";
          return (
            <g key={`marker-${pt.cycle}`}>
              <circle
                cx={cx}
                cy={cy}
                r="5"
                fill={isBuy ? "#10b981" : "#f43f5e"}
                stroke="#020617"
                strokeWidth="1.5"
              />
            </g>
          );
        })}

        {/* Hover targets */}
        {history.map((pt, idx) => {
          const cx = chartData.xFor(idx);
          const sliceW = history.length > 1 ? (width - padX * 2) / (history.length - 1) : width;
          return (
            <rect
              key={`hover-${pt.cycle}`}
              x={cx - sliceW / 2}
              y={0}
              width={Math.max(4, sliceW)}
              height={height}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          );
        })}

        {hoverIdx !== null && hovered && (
          <line
            x1={chartData.xFor(hoverIdx)}
            y1={padY / 2}
            x2={chartData.xFor(hoverIdx)}
            y2={height - padY / 2}
            stroke="#94a3b8"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}
      </svg>

      {/* Legend / Hover bar */}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
        {hovered ? (
          <span className="font-mono text-slate-200">
            #{hovered.cycle} • Mid ${hovered.midRate.toLocaleString("en-AU", { maximumFractionDigits: 2 })} •{" "}
            {hovered.action} • Eq ${hovered.equityAud.toLocaleString("en-AU", { maximumFractionDigits: 2 })}
          </span>
        ) : (
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  position === "HOLDING" ? "bg-emerald-400" : "bg-sky-400"
                }`}
              />
              Price
            </span>
            <span className="flex items-center gap-1">
              <span
                className={`inline-block h-0.5 w-3 border-t border-dashed ${
                  position === "HOLDING" ? "border-rose-400" : "border-emerald-400"
                }`}
              />
              {position === "HOLDING" ? "Stop" : "Re-buy"}
            </span>
            {chartData.emaPath && (
              <span className="flex items-center gap-1">
                <span className="inline-block h-0.5 w-3 border-t border-dashed border-amber-400" />
                EMA
              </span>
            )}
          </span>
        )}
        <span className="font-mono text-slate-500">{history.length} ticks</span>
      </div>
    </div>
  );
}
