import assert from "node:assert/strict";
import test from "node:test";
import {
  createSimulation,
  getSimulationEquity,
  stepSimulation,
} from "./simulator.ts";
import type { CoinQuote, SimulationConfig } from "./types.ts";

function makeQuote(price: number, coin = "BTC"): CoinQuote {
  return {
    coin,
    buyRate: price,
    sellRate: price,
    midRate: price,
  };
}

function makeConfig(overrides: Partial<SimulationConfig> = {}): SimulationConfig {
  return {
    id: "test-sim",
    name: "Test BTC",
    coin: "BTC",
    initialAud: 5000,
    tradeSizeAud: 5000,
    sellDropPct: 5.0,
    buyBouncePct: 5.0,
    intervalSeconds: 30,
    orderType: "market",
    emaPeriod: null,
    cooldownSeconds: 0,
    buyImmediately: false,
    ...overrides,
  };
}

test("starts in CASH, tracks trough downward, and buys on +bounce%", () => {
  let sim = createSimulation(makeConfig(), true, 1000);

  // Cycle 1: price = 100 -> wait in cash, trough = 100
  sim = stepSimulation(sim, makeQuote(100), 2000);
  assert.equal(sim.position, "CASH");
  assert.equal(sim.troughPrice, 100);
  assert.equal(sim.trades.length, 0);

  // Cycle 2: price falls to 90 -> stay in cash, trough lowers to 90
  sim = stepSimulation(sim, makeQuote(90), 3000);
  assert.equal(sim.position, "CASH");
  assert.equal(sim.troughPrice, 90);
  assert.equal(sim.trades.length, 0);

  // Cycle 3: small bounce to 93 (+3.3% < 5%) -> wait
  sim = stepSimulation(sim, makeQuote(93), 4000);
  assert.equal(sim.position, "CASH");

  // Cycle 4: bounce to 95 (+5.55% >= 5%) -> BUY
  sim = stepSimulation(sim, makeQuote(95), 5000);
  assert.equal(sim.position, "HOLDING");
  assert.equal(sim.trades.length, 1);
  assert.equal(sim.trades[0].side, "BUY");
  assert.equal(sim.peakPrice, 95);
});

test("holds during rally, ratchets peak, and sells on trailing drop", () => {
  let sim = createSimulation(makeConfig({ buyImmediately: true }), true, 1000);

  // Cycle 1: immediate BUY at 100
  sim = stepSimulation(sim, makeQuote(100), 2000);
  assert.equal(sim.position, "HOLDING");
  assert.equal(sim.peakPrice, 100);

  // Cycle 2: rally to 120 -> HOLD, peak = 120
  sim = stepSimulation(sim, makeQuote(120), 3000);
  assert.equal(sim.position, "HOLDING");
  assert.equal(sim.peakPrice, 120);

  // Cycle 3: drop to 113 (-5.83% <= -5% from 120) -> SELL
  sim = stepSimulation(sim, makeQuote(113), 4000);
  assert.equal(sim.position, "CASH");
  assert.equal(sim.trades.length, 2);
  assert.equal(sim.trades[0].side, "SELL");
  assert.ok(getSimulationEquity(sim, 113) > 5000);
});

test("EMA filter blocks rebuy until warmed up and buyRate > EMA", () => {
  let sim = createSimulation(
    makeConfig({ buyBouncePct: 5.0, emaPeriod: 3 }),
    true,
    1000
  );

  // Sample 1: 100 -> EMA=100 (1/3)
  sim = stepSimulation(sim, makeQuote(100), 2000);
  assert.equal(sim.position, "CASH");

  // Sample 2: 110 (+10% bounce!) -> EMA warming (2/3), blocked
  sim = stepSimulation(sim, makeQuote(110), 3000);
  assert.equal(sim.position, "CASH");

  // Sample 3: 112 -> EMA=(100+110+112)/3=107.33, warmed & 112 > 107.33 -> BUY
  sim = stepSimulation(sim, makeQuote(112), 4000);
  assert.equal(sim.position, "HOLDING");
  assert.equal(sim.trades.length, 1);
});

test("simultaneous simulations run independently on the same quote stream", () => {
  let tight = createSimulation(
    makeConfig({ id: "tight", sellDropPct: 1, buyBouncePct: 1 }),
    true,
    1000
  );
  let wide = createSimulation(
    makeConfig({ id: "wide", sellDropPct: 5, buyBouncePct: 5 }),
    true,
    1000
  );

  const ticks = [100, 102, 100.5]; // +2% triggers both? Wait: 100 -> 102 triggers +1% tight only
  for (let i = 0; i < ticks.length; i += 1) {
    const q = makeQuote(ticks[i]);
    tight = stepSimulation(tight, q, 2000 + i * 1000);
    wide = stepSimulation(wide, q, 2000 + i * 1000);
  }

  // Tight bought at 102 and sold at 100.5 (-1.47%); wide stayed in CASH waiting for +5%
  assert.equal(tight.trades.length, 2);
  assert.equal(wide.trades.length, 0);
  assert.equal(wide.position, "CASH");
});
