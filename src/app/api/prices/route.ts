import { NextResponse } from "next/server";
import { FALLBACK_QUOTES, SUPPORTED_COINS } from "@/lib/simulator";
import type { CoinQuote, PricesResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const response = await fetch("https://www.coinspot.com.au/pubapi/v2/latest", {
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`CoinSpot returned HTTP ${response.status}`);
    }

    const data = await response.json();
    if (data?.status !== "ok" || !data?.prices) {
      throw new Error("Unexpected payload from CoinSpot public API");
    }

    const parsed: Record<string, CoinQuote> = {};
    for (const sym of SUPPORTED_COINS) {
      const raw = data.prices[sym.toLowerCase()] ?? data.prices[sym];
      if (raw) {
        const sellRate = Number(raw.bid) || 0;
        const buyRate = Number(raw.ask) || 0;
        const lastRate = Number(raw.last) || 0;
        const midRate =
          buyRate > 0 && sellRate > 0
            ? (buyRate + sellRate) / 2
            : lastRate || buyRate || sellRate;

        parsed[sym] = {
          coin: sym,
          buyRate: buyRate || midRate,
          sellRate: sellRate || midRate,
          midRate,
        };
      } else {
        parsed[sym] = FALLBACK_QUOTES[sym];
      }
    }

    const payload: PricesResponse = {
      status: "ok",
      source: "coinspot-live",
      fetchedAt: Date.now(),
      prices: parsed,
    };
    return NextResponse.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reach CoinSpot";
    const payload: PricesResponse = {
      status: "ok",
      source: "fallback",
      fetchedAt: Date.now(),
      prices: FALLBACK_QUOTES,
      error: message,
    };
    return NextResponse.json(payload);
  }
}
