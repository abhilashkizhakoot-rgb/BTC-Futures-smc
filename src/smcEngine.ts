/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Candlestick } from "./types.js";

export interface SwingPoint {
  index: number;
  price: number;
  time: number;
  type: "HH" | "HL" | "LH" | "LL";
}

export interface MarketStructureSMC {
  bias: "BULLISH" | "BEARISH" | "NEUTRAL";
  current_HH: SwingPoint | null;
  prev_HH: SwingPoint | null;
  current_HL: SwingPoint | null;
  prev_HL: SwingPoint | null;
  current_LH: SwingPoint | null;
  prev_LH: SwingPoint | null;
  current_LL: SwingPoint | null;
  prev_LL: SwingPoint | null;
  swingHigh: number;
  swingLow: number;
  isBOS: boolean;
  bosDirection: "LONG" | "SHORT" | null;
  bosLevel: number | null;
  isCHoCH: boolean;
  chochDirection: "LONG" | "SHORT" | null;
  chochLevel: number | null;
  description: string;
}

export interface OrderBlock {
  type: "BULLISH" | "BEARISH";
  high: number;
  low: number;
  openPrice: number;
  closePrice: number;
  time: number;
  isMitigated: boolean;
  strengthScore: number; // 0.0 - 1.0
}

export interface FairValueGap {
  type: "BULLISH" | "BEARISH";
  top: number;
  bottom: number;
  consequentEncroachment: number; // 50% midpoint
  time: number;
  isMitigated: boolean;
  gapAtrRatio: number;
}

export interface LiquiditySweep {
  isSweep: boolean;
  direction: "LONG" | "SHORT" | null; // LONG sweep = swept low & reclaimed up; SHORT sweep = swept high & reclaimed down
  sweptLevel: number;
  reclaimPrice: number;
  wickRatio: number;
  volumeMult: number;
  sweptType: "EQL" | "EQH" | "SWING_LOW" | "SWING_HIGH" | "SESSION_LOW" | "SESSION_HIGH";
  description: string;
}

export interface InstitutionalOrderFlow {
  takerBuyRatio: number;
  imbalanceRatio: number;
  orderFlowBias: "BULLISH" | "BEARISH" | "NEUTRAL";
  volumeDelta: number;
}

export interface PremiumDiscountZone {
  zone: "DISCOUNT" | "PREMIUM" | "EQUILIBRIUM";
  equilibrium: number;
  rangeHigh: number;
  rangeLow: number;
  percentile: number; // 0% (at low) to 100% (at high)
  isDiscountForLong: boolean;
  isPremiumForShort: boolean;
  description: string;
}

export interface BreakerBlock {
  type: "BULLISH" | "BEARISH";
  high: number;
  low: number;
  brokenLevel: number;
  time: number;
  description: string;
}

export interface InternalStructureSMC {
  internalBias: "BULLISH" | "BEARISH" | "NEUTRAL";
  isInternalCHoCH: boolean;
  internalChochDirection: "LONG" | "SHORT" | null;
  internalChochLevel: number | null;
  isInternalBOS: boolean;
  internalBosDirection: "LONG" | "SHORT" | null;
  internalBosLevel: number | null;
  description: string;
}

export interface HTFLiquidityTarget {
  targetType: "PDH" | "PDL" | "ASIA_HIGH" | "ASIA_LOW" | "LONDON_HIGH" | "LONDON_LOW" | "EQH" | "EQL" | "EXTERNAL_SWING";
  price: number;
  distancePct: number;
  description: string;
}

export interface SmcSetupEvaluation {
  isSetupValid: boolean;
  direction: "LONG" | "SHORT" | "NEUTRAL";
  score: number; // 0-100 probability/confluence score
  primaryTrigger: "BOS_RETEST" | "CHOCH_RETEST" | "LIQUIDITY_SWEEP" | "ORDER_BLOCK" | "BREAKER_BLOCK" | "FVG_CE" | "NONE";
  reasons: string[];
  structure: MarketStructureSMC;
  internalStructure: InternalStructureSMC;
  orderBlock: OrderBlock | null;
  breakerBlock: BreakerBlock | null;
  fvg: FairValueGap | null;
  sweep: LiquiditySweep | null;
  valuationZone: PremiumDiscountZone;
  orderFlow: InstitutionalOrderFlow;
  tpTarget: HTFLiquidityTarget | null;
}

export class SmcEngine {
  /**
   * Evaluates 5-minute Market Structure including Swing Highs/Lows, BOS, and CHoCH.
   */
  public static getMarketStructure5m(candles5m: Candlestick[]): MarketStructureSMC {
    const emptyStruct: MarketStructureSMC = {
      bias: "NEUTRAL",
      current_HH: null,
      prev_HH: null,
      current_HL: null,
      prev_HL: null,
      current_LH: null,
      prev_LH: null,
      current_LL: null,
      prev_LL: null,
      swingHigh: 100000,
      swingLow: 100000,
      isBOS: false,
      bosDirection: null,
      bosLevel: null,
      isCHoCH: false,
      chochDirection: null,
      chochLevel: null,
      description: "Insufficient 5m candle history for market structure evaluation.",
    };

    if (!candles5m || candles5m.length < 15) {
      return emptyStruct;
    }

    const lastIdx = candles5m.length - 1;
    const highs = candles5m.map((c) => c.high);
    const lows = candles5m.map((c) => c.low);
    const closes = candles5m.map((c) => c.close);

    // Fractal Window size = 5 candles (2 left, 2 right)
    const rawHighs: SwingPoint[] = [];
    const rawLows: SwingPoint[] = [];

    for (let i = 2; i <= lastIdx - 2; i++) {
      if (highs[i] > highs[i - 1] && highs[i] > highs[i - 2] && highs[i] > highs[i + 1] && highs[i] > highs[i + 2]) {
        rawHighs.push({ index: i, price: highs[i], time: candles5m[i].time, type: "HH" });
      }
      if (lows[i] < lows[i - 1] && lows[i] < lows[i - 2] && lows[i] < lows[i + 1] && lows[i] < lows[i + 2]) {
        rawLows.push({ index: i, price: lows[i], time: candles5m[i].time, type: "LL" });
      }
    }

    const current_HH = rawHighs.length > 0 ? rawHighs[rawHighs.length - 1] : null;
    const prev_HH = rawHighs.length > 1 ? rawHighs[rawHighs.length - 2] : null;
    const current_LL = rawLows.length > 0 ? rawLows[rawLows.length - 1] : null;
    const prev_LL = rawLows.length > 1 ? rawLows[rawLows.length - 2] : null;

    // Filter HL & LH
    let current_HL: SwingPoint | null = null;
    let prev_HL: SwingPoint | null = null;
    let current_LH: SwingPoint | null = null;
    let prev_LH: SwingPoint | null = null;

    if (rawLows.length >= 2) {
      if (rawLows[rawLows.length - 1].price > rawLows[rawLows.length - 2].price) {
        current_HL = { ...rawLows[rawLows.length - 1], type: "HL" };
        prev_HL = { ...rawLows[rawLows.length - 2], type: "HL" };
      }
    }

    if (rawHighs.length >= 2) {
      if (rawHighs[rawHighs.length - 1].price < rawHighs[rawHighs.length - 2].price) {
        current_LH = { ...rawHighs[rawHighs.length - 1], type: "LH" };
        prev_LH = { ...rawHighs[rawHighs.length - 2], type: "LH" };
      }
    }

    const swingHigh = current_HH ? current_HH.price : Math.max(...highs.slice(-15));
    const swingLow = current_LL ? current_LL.price : Math.min(...lows.slice(-15));

    const currentClose = closes[lastIdx];

    // Check BOS (Break of Structure): 5m candle body close beyond recent HH or LL
    let isBOS = false;
    let bosDirection: "LONG" | "SHORT" | null = null;
    let bosLevel: number | null = null;

    if (current_HH && currentClose > current_HH.price) {
      isBOS = true;
      bosDirection = "LONG";
      bosLevel = current_HH.price;
    } else if (current_LL && currentClose < current_LL.price) {
      isBOS = true;
      bosDirection = "SHORT";
      bosLevel = current_LL.price;
    }

    // Check CHoCH (Change of Character): Reversal through recent HL or LH
    let isCHoCH = false;
    let chochDirection: "LONG" | "SHORT" | null = null;
    let chochLevel: number | null = null;

    if (current_LH && currentClose > current_LH.price) {
      isCHoCH = true;
      chochDirection = "LONG";
      chochLevel = current_LH.price;
    } else if (current_HL && currentClose < current_HL.price) {
      isCHoCH = true;
      chochDirection = "SHORT";
      chochLevel = current_HL.price;
    }

    let bias: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
    if (bosDirection === "LONG" || chochDirection === "LONG") bias = "BULLISH";
    else if (bosDirection === "SHORT" || chochDirection === "SHORT") bias = "BEARISH";
    else if (current_HH && current_HL) bias = "BULLISH";
    else if (current_LH && current_LL) bias = "BEARISH";

    const descParts: string[] = [];
    if (isCHoCH) descParts.push(`5m CHoCH (${chochDirection}) at $${chochLevel?.toFixed(2)}`);
    if (isBOS) descParts.push(`5m BOS (${bosDirection}) at $${bosLevel?.toFixed(2)}`);
    if (descParts.length === 0) descParts.push(`5m Structure Bias: ${bias}`);

    return {
      bias,
      current_HH,
      prev_HH,
      current_HL,
      prev_HL,
      current_LH,
      prev_LH,
      current_LL,
      prev_LL,
      swingHigh,
      swingLow,
      isBOS,
      bosDirection,
      bosLevel,
      isCHoCH,
      chochDirection,
      chochLevel,
      description: descParts.join(" | "),
    };
  }

  /**
   * Evaluates 1-minute Internal Market Structure (sub-structure within the 5m dealing range).
   * Used for lower timeframe entry confirmation (Internal CHoCH / Internal BOS).
   */
  public static getInternalStructure1m(candles1m: Candlestick[]): InternalStructureSMC {
    const defaultRes: InternalStructureSMC = {
      internalBias: "NEUTRAL",
      isInternalCHoCH: false,
      internalChochDirection: null,
      internalChochLevel: null,
      isInternalBOS: false,
      internalBosDirection: null,
      internalBosLevel: null,
      description: "Insufficient 1m candle data for internal structure mapping.",
    };

    if (!candles1m || candles1m.length < 10) return defaultRes;

    const recent = candles1m.slice(-30);
    const lastIdx = recent.length - 1;
    const currentClose = recent[lastIdx].close;

    // 3-bar fractal (1 left, 1 right)
    const minorHighs: SwingPoint[] = [];
    const minorLows: SwingPoint[] = [];

    for (let i = 1; i <= lastIdx - 1; i++) {
      if (recent[i].high > recent[i - 1].high && recent[i].high > recent[i + 1].high) {
        minorHighs.push({ index: i, price: recent[i].high, time: recent[i].time, type: "HH" });
      }
      if (recent[i].low < recent[i - 1].low && recent[i].low < recent[i + 1].low) {
        minorLows.push({ index: i, price: recent[i].low, time: recent[i].time, type: "LL" });
      }
    }

    const lastMinorLH = minorHighs.length > 1 && minorHighs[minorHighs.length - 1].price < minorHighs[minorHighs.length - 2].price
      ? minorHighs[minorHighs.length - 1]
      : null;

    const lastMinorHL = minorLows.length > 1 && minorLows[minorLows.length - 1].price > minorLows[minorLows.length - 2].price
      ? minorLows[minorLows.length - 1]
      : null;

    let isInternalCHoCH = false;
    let internalChochDirection: "LONG" | "SHORT" | null = null;
    let internalChochLevel: number | null = null;

    if (lastMinorLH && currentClose > lastMinorLH.price) {
      isInternalCHoCH = true;
      internalChochDirection = "LONG";
      internalChochLevel = lastMinorLH.price;
    } else if (lastMinorHL && currentClose < lastMinorHL.price) {
      isInternalCHoCH = true;
      internalChochDirection = "SHORT";
      internalChochLevel = lastMinorHL.price;
    }

    let isInternalBOS = false;
    let internalBosDirection: "LONG" | "SHORT" | null = null;
    let internalBosLevel: number | null = null;

    const lastMinorHH = minorHighs.length > 0 ? minorHighs[minorHighs.length - 1] : null;
    const lastMinorLL = minorLows.length > 0 ? minorLows[minorLows.length - 1] : null;

    if (lastMinorHH && currentClose > lastMinorHH.price) {
      isInternalBOS = true;
      internalBosDirection = "LONG";
      internalBosLevel = lastMinorHH.price;
    } else if (lastMinorLL && currentClose < lastMinorLL.price) {
      isInternalBOS = true;
      internalBosDirection = "SHORT";
      internalBosLevel = lastMinorLL.price;
    }

    let internalBias: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
    if (internalChochDirection === "LONG" || internalBosDirection === "LONG") internalBias = "BULLISH";
    else if (internalChochDirection === "SHORT" || internalBosDirection === "SHORT") internalBias = "BEARISH";

    const descParts: string[] = [];
    if (isInternalCHoCH) descParts.push(`1m Internal CHoCH (${internalChochDirection}) at $${internalChochLevel?.toFixed(2)}`);
    if (isInternalBOS) descParts.push(`1m Internal BOS (${internalBosDirection}) at $${internalBosLevel?.toFixed(2)}`);
    if (descParts.length === 0) descParts.push(`1m Internal Bias: ${internalBias}`);

    return {
      internalBias,
      isInternalCHoCH,
      internalChochDirection,
      internalChochLevel,
      isInternalBOS,
      internalBosDirection,
      internalBosLevel,
      description: descParts.join(" | "),
    };
  }

  /**
   * Identifies Higher Timeframe (HTF) and Session Liquidity Targets (PDH, PDL, Asia High/Low, EQH/EQL).
   */
  public static getHTFLiquidityTargets(
    candles1m: Candlestick[],
    currentPrice: number,
    direction: "LONG" | "SHORT"
  ): HTFLiquidityTarget | null {
    if (!candles1m || candles1m.length < 50) return null;

    const targets: HTFLiquidityTarget[] = [];

    // 1. Previous Day High (PDH) & Low (PDL) - calculated over past 1440 1m candles (24h)
    const dayCandles = candles1m.slice(-1440);
    const pdh = Math.max(...dayCandles.map((c) => c.high));
    const pdl = Math.min(...dayCandles.map((c) => c.low));

    if (pdh > currentPrice) {
      targets.push({
        targetType: "PDH",
        price: pdh,
        distancePct: ((pdh - currentPrice) / currentPrice) * 100,
        description: `Previous Day High (PDH) Liquidity Pool at $${pdh.toFixed(2)} (+${(((pdh - currentPrice) / currentPrice) * 100).toFixed(2)}%)`,
      });
    }

    if (pdl < currentPrice) {
      targets.push({
        targetType: "PDL",
        price: pdl,
        distancePct: ((currentPrice - pdl) / currentPrice) * 100,
        description: `Previous Day Low (PDL) Liquidity Pool at $${pdl.toFixed(2)} (-${(((currentPrice - pdl) / currentPrice) * 100).toFixed(2)}%)`,
      });
    }

    // 2. Asian Session Range (UTC 00:00 to 08:00 approx, or last 480 candles)
    const asianCandles = candles1m.slice(-480, -240);
    if (asianCandles.length > 20) {
      const asiaHigh = Math.max(...asianCandles.map((c) => c.high));
      const asiaLow = Math.min(...asianCandles.map((c) => c.low));

      if (asiaHigh > currentPrice) {
        targets.push({
          targetType: "ASIA_HIGH",
          price: asiaHigh,
          distancePct: ((asiaHigh - currentPrice) / currentPrice) * 100,
          description: `Asian Session High Liquidity Target at $${asiaHigh.toFixed(2)}`,
        });
      }

      if (asiaLow < currentPrice) {
        targets.push({
          targetType: "ASIA_LOW",
          price: asiaLow,
          distancePct: ((currentPrice - asiaLow) / currentPrice) * 100,
          description: `Asian Session Low Liquidity Target at $${asiaLow.toFixed(2)}`,
        });
      }
    }

    // 3. External Swing High / Swing Low Liquidity Targets (past 60-120 candles)
    const recent = candles1m.slice(-120);
    if (recent.length > 10) {
      const extHigh = Math.max(...recent.map((c) => c.high));
      const extLow = Math.min(...recent.map((c) => c.low));

      if (extHigh > currentPrice * 1.0005) {
        targets.push({
          targetType: "EXTERNAL_SWING",
          price: extHigh,
          distancePct: ((extHigh - currentPrice) / currentPrice) * 100,
          description: `External Swing High Liquidity Target at $${extHigh.toFixed(2)} (+${(((extHigh - currentPrice) / currentPrice) * 100).toFixed(2)}%)`,
        });
      }

      if (extLow < currentPrice * 0.9995) {
        targets.push({
          targetType: "EXTERNAL_SWING",
          price: extLow,
          distancePct: ((currentPrice - extLow) / currentPrice) * 100,
          description: `External Swing Low Liquidity Target at $${extLow.toFixed(2)} (-${(((currentPrice - extLow) / currentPrice) * 100).toFixed(2)}%)`,
        });
      }
    }

    // 4. Filter targets according to position direction
    if (direction === "LONG") {
      const longTargets = targets.filter((t) => t.price > currentPrice).sort((a, b) => a.price - b.price);
      return longTargets.length > 0 ? longTargets[0] : null;
    } else {
      const shortTargets = targets.filter((t) => t.price < currentPrice).sort((a, b) => b.price - a.price);
      return shortTargets.length > 0 ? shortTargets[0] : null;
    }
  }

  /**
   * Detects 5-minute Liquidity Sweeps (EQH/EQL, swing high/low, session sweeps).
   */
  public static detectLiquiditySweep5m(
    candles5m: Candlestick[],
    currentPrice: number
  ): LiquiditySweep {
    const noSweep: LiquiditySweep = {
      isSweep: false,
      direction: null,
      sweptLevel: 0,
      reclaimPrice: 0,
      wickRatio: 0,
      volumeMult: 0,
      sweptType: "SWING_LOW",
      description: "No active 5m liquidity sweep detected.",
    };

    if (!candles5m || candles5m.length < 10) return noSweep;

    const lastIdx = candles5m.length - 1;
    const current = candles5m[lastIdx];
    const range = current.high - current.low;
    if (range <= 0) return noSweep;

    const lowerWick = Math.min(current.open, current.close) - current.low;
    const upperWick = current.high - Math.max(current.open, current.close);
    const lowerWickRatio = lowerWick / range;
    const upperWickRatio = upperWick / range;

    const pastCandles = candles5m.slice(-15, -1);
    const pastLows = pastCandles.map((c) => c.low);
    const pastHighs = pastCandles.map((c) => c.high);
    const keyLow = Math.min(...pastLows);
    const keyHigh = Math.max(...pastHighs);

    const volumes = candles5m.map((c) => c.volume);
    const avgVol = volumes.slice(-10).reduce((a, b) => a + b, 0) / 10 || 1;
    const volumeMult = current.volume / avgVol;

    // Bullish Liquidity Sweep: Wick piercing below key low and closing back above
    if (current.low < keyLow && current.close > keyLow && lowerWickRatio >= 0.35) {
      return {
        isSweep: true,
        direction: "LONG",
        sweptLevel: keyLow,
        reclaimPrice: current.close,
        wickRatio: lowerWickRatio,
        volumeMult,
        sweptType: "SWING_LOW",
        description: `Bullish 5m Liquidity Sweep: Swept key low ($${keyLow.toFixed(2)}) with ${(lowerWickRatio * 100).toFixed(0)}% lower wick reclaim ($${current.close.toFixed(2)}).`,
      };
    }

    // Bearish Liquidity Sweep: Wick piercing above key high and closing back below
    if (current.high > keyHigh && current.close < keyHigh && upperWickRatio >= 0.35) {
      return {
        isSweep: true,
        direction: "SHORT",
        sweptLevel: keyHigh,
        reclaimPrice: current.close,
        wickRatio: upperWickRatio,
        volumeMult,
        sweptType: "SWING_HIGH",
        description: `Bearish 5m Liquidity Sweep: Swept key high ($${keyHigh.toFixed(2)}) with ${(upperWickRatio * 100).toFixed(0)}% upper wick reclaim ($${current.close.toFixed(2)}).`,
      };
    }

    // Check Equal Highs / Equal Lows (EQH / EQL) Liquidity Pools Sweep
    for (let i = 0; i < pastCandles.length - 1; i++) {
      for (let j = i + 1; j < pastCandles.length; j++) {
        // EQL Sweep: Two past lows within 0.05% of each other
        const lowDiff = Math.abs(pastCandles[i].low - pastCandles[j].low);
        if (lowDiff <= pastCandles[i].low * 0.0005) {
          const eqlLevel = (pastCandles[i].low + pastCandles[j].low) / 2;
          if (current.low < eqlLevel && current.close > eqlLevel) {
            return {
              isSweep: true,
              direction: "LONG",
              sweptLevel: eqlLevel,
              reclaimPrice: current.close,
              wickRatio: lowerWickRatio,
              volumeMult,
              sweptType: "EQL",
              description: `Bullish 5m EQL Sweep: Swept equal lows pool ($${eqlLevel.toFixed(2)}) with lower wick reclaim ($${current.close.toFixed(2)}).`,
            };
          }
        }

        // EQH Sweep: Two past highs within 0.05% of each other
        const highDiff = Math.abs(pastCandles[i].high - pastCandles[j].high);
        if (highDiff <= pastCandles[i].high * 0.0005) {
          const eqhLevel = (pastCandles[i].high + pastCandles[j].high) / 2;
          if (current.high > eqhLevel && current.close < eqhLevel) {
            return {
              isSweep: true,
              direction: "SHORT",
              sweptLevel: eqhLevel,
              reclaimPrice: current.close,
              wickRatio: upperWickRatio,
              volumeMult,
              sweptType: "EQH",
              description: `Bearish 5m EQH Sweep: Swept equal highs pool ($${eqhLevel.toFixed(2)}) with upper wick reclaim ($${current.close.toFixed(2)}).`,
            };
          }
        }
      }
    }

    return noSweep;
  }

  /**
   * Calculates 5-minute Premium vs. Discount Valuation Zone (Institutional 50% Equilibrium).
   */
  public static getPremiumDiscountZone5m(
    candles5m: Candlestick[],
    currentPrice: number
  ): PremiumDiscountZone {
    const emptyZone: PremiumDiscountZone = {
      zone: "EQUILIBRIUM",
      equilibrium: currentPrice,
      rangeHigh: currentPrice,
      rangeLow: currentPrice,
      percentile: 50,
      isDiscountForLong: true,
      isPremiumForShort: true,
      description: "Insufficient data for Premium/Discount valuation range.",
    };

    if (!candles5m || candles5m.length < 10) return emptyZone;

    const recent = candles5m.slice(-20);
    const rangeHigh = Math.max(...recent.map((c) => c.high));
    const rangeLow = Math.min(...recent.map((c) => c.low));
    const totalRange = rangeHigh - rangeLow;

    if (totalRange <= 0) return emptyZone;

    const equilibrium = rangeLow + totalRange * 0.5;
    const percentile = ((currentPrice - rangeLow) / totalRange) * 100;

    let zone: "DISCOUNT" | "PREMIUM" | "EQUILIBRIUM" = "EQUILIBRIUM";
    if (percentile <= 48) {
      zone = "DISCOUNT";
    } else if (percentile >= 52) {
      zone = "PREMIUM";
    }

    const isDiscountForLong = percentile <= 52; // Allow near equilibrium (below 52%)
    const isPremiumForShort = percentile >= 48; // Allow near equilibrium (above 48%)

    const description = `Valuation Zone: ${zone} (${percentile.toFixed(1)}% of 5m dealing range $${rangeLow.toFixed(2)} - $${rangeHigh.toFixed(2)}, EQ: $${equilibrium.toFixed(2)}).`;

    return {
      zone,
      equilibrium,
      rangeHigh,
      rangeLow,
      percentile,
      isDiscountForLong,
      isPremiumForShort,
      description,
    };
  }

  /**
   * Evaluates 5-minute Breaker Blocks (former OB / Swing High/Low broken forcefully).
   */
  public static evaluateBreakerBlock5m(
    candles5m: Candlestick[],
    currentPrice: number,
    atr: number
  ): {
    bullishBreaker: BreakerBlock | null;
    bearishBreaker: BreakerBlock | null;
  } {
    if (!candles5m || candles5m.length < 12) {
      return { bullishBreaker: null, bearishBreaker: null };
    }

    let bullishBreaker: BreakerBlock | null = null;
    let bearishBreaker: BreakerBlock | null = null;

    const recent = candles5m.slice(-15);

    // Bullish Breaker: A recent swing high that was broken up with strong momentum, and price is retesting it as support
    for (let i = 2; i < recent.length - 3; i++) {
      const c = recent[i];
      if (c.high > recent[i - 1].high && c.high > recent[i - 2].high) {
        const brokenUp = recent.slice(i + 1).some((nc) => nc.close > c.high + 0.25 * atr);
        if (brokenUp) {
          const inZone = currentPrice <= c.high + 0.2 * atr && currentPrice >= c.low - 0.1 * atr;
          if (inZone) {
            bullishBreaker = {
              type: "BULLISH",
              high: c.high,
              low: c.low,
              brokenLevel: c.high,
              time: c.time,
              description: `Bullish 5m Breaker Block Retest: Retesting broken swing high level ($${c.high.toFixed(2)}) as support.`,
            };
            break;
          }
        }
      }
    }

    // Bearish Breaker: A recent swing low that was broken down, and price is retesting it as resistance
    for (let i = 2; i < recent.length - 3; i++) {
      const c = recent[i];
      if (c.low < recent[i - 1].low && c.low < recent[i - 2].low) {
        const brokenDown = recent.slice(i + 1).some((nc) => nc.close < c.low - 0.25 * atr);
        if (brokenDown) {
          const inZone = currentPrice >= c.low - 0.2 * atr && currentPrice <= c.high + 0.1 * atr;
          if (inZone) {
            bearishBreaker = {
              type: "BEARISH",
              high: c.high,
              low: c.low,
              brokenLevel: c.low,
              time: c.time,
              description: `Bearish 5m Breaker Block Retest: Retesting broken swing low level ($${c.low.toFixed(2)}) as resistance.`,
            };
            break;
          }
        }
      }
    }

    return { bullishBreaker, bearishBreaker };
  }

  /**
   * Evaluates 5-minute Institutional Order Blocks (OB).
   */
  public static evaluateOrderBlock5m(
    candles5m: Candlestick[],
    currentPrice: number,
    atr: number
  ): {
    bullishOB: OrderBlock | null;
    bearishOB: OrderBlock | null;
  } {
    if (!candles5m || candles5m.length < 10) {
      return { bullishOB: null, bearishOB: null };
    }

    let bullishOB: OrderBlock | null = null;
    let bearishOB: OrderBlock | null = null;
    const lastIdx = candles5m.length - 1;

    // Search last 15 candles for OB setups
    for (let i = lastIdx - 1; i >= Math.max(0, lastIdx - 15); i--) {
      const c = candles5m[i];
      const nextC = candles5m[i + 1];
      if (!c || !nextC) continue;

      // Bullish OB: Bearish candle followed by strong bullish displacement
      if (!bullishOB && c.close < c.open && nextC.close > nextC.open && (nextC.close - nextC.open) >= 0.7 * atr) {
        const isMitigated = candles5m.slice(i + 2, lastIdx).some((mc) => mc.close < c.low);
        if (!isMitigated) {
          const inZone = currentPrice <= c.high + 0.15 * atr && currentPrice >= c.low - 0.1 * atr;
          if (inZone) {
            bullishOB = {
              type: "BULLISH",
              high: c.high,
              low: c.low,
              openPrice: c.open,
              closePrice: c.close,
              time: c.time,
              isMitigated: false,
              strengthScore: Math.min(1.0, (nextC.close - nextC.open) / (1.5 * atr)),
            };
          }
        }
      }

      // Bearish OB: Bullish candle followed by strong bearish displacement
      if (!bearishOB && c.close > c.open && nextC.close < nextC.open && (nextC.open - nextC.close) >= 0.7 * atr) {
        const isMitigated = candles5m.slice(i + 2, lastIdx).some((mc) => mc.close > c.high);
        if (!isMitigated) {
          const inZone = currentPrice >= c.low - 0.15 * atr && currentPrice <= c.high + 0.1 * atr;
          if (inZone) {
            bearishOB = {
              type: "BEARISH",
              high: c.high,
              low: c.low,
              openPrice: c.open,
              closePrice: c.close,
              time: c.time,
              isMitigated: false,
              strengthScore: Math.min(1.0, (nextC.open - nextC.close) / (1.5 * atr)),
            };
          }
        }
      }
    }

    return { bullishOB, bearishOB };
  }

  /**
   * Evaluates 5-minute Fair Value Gaps (FVG) and Consequent Encroachment (CE).
   */
  public static evaluateFVG5m(
    candles5m: Candlestick[],
    currentPrice: number,
    atr: number
  ): {
    bullishFVG: FairValueGap | null;
    bearishFVG: FairValueGap | null;
  } {
    if (!candles5m || candles5m.length < 10) {
      return { bullishFVG: null, bearishFVG: null };
    }

    let bullishFVG: FairValueGap | null = null;
    let bearishFVG: FairValueGap | null = null;
    const lastIdx = candles5m.length - 1;
    const minGap = 0.1 * atr;

    for (let i = lastIdx; i >= Math.max(2, lastIdx - 12); i--) {
      const c1 = candles5m[i - 2];
      const c3 = candles5m[i];
      if (!c1 || !c3) continue;

      // Bullish FVG: c3 low > c1 high
      if (!bullishFVG && c3.low - c1.high >= minGap) {
        const bottom = c1.high;
        const top = c3.low;
        const isMitigated = candles5m.slice(i + 1, lastIdx).some((mc) => mc.close < bottom);
        if (!isMitigated) {
          const ce = bottom + (top - bottom) * 0.5;
          const inZone = currentPrice <= top && currentPrice >= bottom - 0.1 * atr;
          if (inZone) {
            bullishFVG = {
              type: "BULLISH",
              top,
              bottom,
              consequentEncroachment: ce,
              time: c3.time,
              isMitigated: false,
              gapAtrRatio: (top - bottom) / atr,
            };
          }
        }
      }

      // Bearish FVG: c1 low > c3 high
      if (!bearishFVG && c1.low - c3.high >= minGap) {
        const top = c1.low;
        const bottom = c3.high;
        const isMitigated = candles5m.slice(i + 1, lastIdx).some((mc) => mc.close > top);
        if (!isMitigated) {
          const ce = bottom + (top - bottom) * 0.5;
          const inZone = currentPrice >= bottom && currentPrice <= top + 0.1 * atr;
          if (inZone) {
            bearishFVG = {
              type: "BEARISH",
              top,
              bottom,
              consequentEncroachment: ce,
              time: c3.time,
              isMitigated: false,
              gapAtrRatio: (top - bottom) / atr,
            };
          }
        }
      }
    }

    return { bullishFVG, bearishFVG };
  }

  /**
   * Main setup evaluation combining all Smart Money Concepts (SMC) elements.
   */
  public static evaluateSMC(
    candles5m: Candlestick[],
    currentPrice: number,
    orderFlowStats: { takerBuyRatio: number; volumeDelta: number },
    orderBookStats: { imbalanceRatio: number },
    atr: number,
    candles1m: Candlestick[] = []
  ): SmcSetupEvaluation {
    const structure = this.getMarketStructure5m(candles5m);
    const internalStructure = this.getInternalStructure1m(candles1m.length > 0 ? candles1m : candles5m);
    const sweep = this.detectLiquiditySweep5m(candles5m, currentPrice);
    const valuationZone = this.getPremiumDiscountZone5m(candles5m, currentPrice);
    const { bullishOB, bearishOB } = this.evaluateOrderBlock5m(candles5m, currentPrice, atr);
    const { bullishBreaker, bearishBreaker } = this.evaluateBreakerBlock5m(candles5m, currentPrice, atr);
    const { bullishFVG, bearishFVG } = this.evaluateFVG5m(candles5m, currentPrice, atr);

    const safeTakerBuyRatio = orderFlowStats?.takerBuyRatio ?? 0.50;
    const safeImbalanceRatio = orderBookStats?.imbalanceRatio ?? 0.0;
    const safeVolumeDelta = orderFlowStats?.volumeDelta ?? 0;

    const orderFlowBias: "BULLISH" | "BEARISH" | "NEUTRAL" =
      safeTakerBuyRatio >= 0.55 || safeImbalanceRatio >= 0.15
        ? "BULLISH"
        : safeTakerBuyRatio <= 0.45 || safeImbalanceRatio <= -0.15
        ? "BEARISH"
        : "NEUTRAL";

    const orderFlow: InstitutionalOrderFlow = {
      takerBuyRatio: safeTakerBuyRatio,
      imbalanceRatio: safeImbalanceRatio,
      orderFlowBias,
      volumeDelta: safeVolumeDelta,
    };

    let scoreLong = 0;
    const reasonsLong: string[] = [];

    if (structure.bias === "BULLISH") {
      scoreLong += 25;
      reasonsLong.push("5m Market Structure Bullish");
    }
    if (internalStructure.isInternalCHoCH && internalStructure.internalChochDirection === "LONG") {
      scoreLong += 20;
      reasonsLong.push("1m Internal CHoCH Reversal");
    }
    if (structure.isCHoCH && structure.chochDirection === "LONG") {
      scoreLong += 20;
      reasonsLong.push("5m Bullish CHoCH Reversal");
    } else if (structure.isBOS && structure.bosDirection === "LONG") {
      scoreLong += 15;
      reasonsLong.push("5m Bullish BOS Expansion");
    }
    if (valuationZone.isDiscountForLong) {
      scoreLong += 15;
      reasonsLong.push(`Discount Valuation Zone (${valuationZone.percentile.toFixed(0)}%)`);
    }
    if (sweep.isSweep && sweep.direction === "LONG") {
      scoreLong += 25;
      reasonsLong.push(`5m Liquidity Sweep ($${sweep.sweptLevel.toFixed(2)})`);
    }
    if (bullishOB) {
      scoreLong += 20;
      reasonsLong.push(`Bullish OB Retest ($${bullishOB.low.toFixed(2)} - $${bullishOB.high.toFixed(2)})`);
    }
    if (bullishBreaker) {
      scoreLong += 15;
      reasonsLong.push(`Bullish Breaker Block ($${bullishBreaker.brokenLevel.toFixed(2)})`);
    }
    if (bullishFVG) {
      scoreLong += 15;
      reasonsLong.push(`Bullish FVG Retest (CE: $${bullishFVG.consequentEncroachment.toFixed(2)})`);
    }
    if (orderFlowBias === "BULLISH") {
      scoreLong += 15;
      reasonsLong.push(`Institutional Order Flow Buy Imbalance (${(orderFlow.takerBuyRatio * 100).toFixed(0)}%)`);
    }

    let scoreShort = 0;
    const reasonsShort: string[] = [];

    if (structure.bias === "BEARISH") {
      scoreShort += 25;
      reasonsShort.push("5m Market Structure Bearish");
    }
    if (internalStructure.isInternalCHoCH && internalStructure.internalChochDirection === "SHORT") {
      scoreShort += 20;
      reasonsShort.push("1m Internal CHoCH Reversal");
    }
    if (structure.isCHoCH && structure.chochDirection === "SHORT") {
      scoreShort += 20;
      reasonsShort.push("5m Bearish CHoCH Reversal");
    } else if (structure.isBOS && structure.bosDirection === "SHORT") {
      scoreShort += 15;
      reasonsShort.push("5m Bearish BOS Expansion");
    }
    if (valuationZone.isPremiumForShort) {
      scoreShort += 15;
      reasonsShort.push(`Premium Valuation Zone (${valuationZone.percentile.toFixed(0)}%)`);
    }
    if (sweep.isSweep && sweep.direction === "SHORT") {
      scoreShort += 25;
      reasonsShort.push(`5m Liquidity Sweep ($${sweep.sweptLevel.toFixed(2)})`);
    }
    if (bearishOB) {
      scoreShort += 20;
      reasonsShort.push(`Bearish OB Retest ($${bearishOB.low.toFixed(2)} - $${bearishOB.high.toFixed(2)})`);
    }
    if (bearishBreaker) {
      scoreShort += 15;
      reasonsShort.push(`Bearish Breaker Block ($${bearishBreaker.brokenLevel.toFixed(2)})`);
    }
    if (bearishFVG) {
      scoreShort += 15;
      reasonsShort.push(`Bearish FVG Retest (CE: $${bearishFVG.consequentEncroachment.toFixed(2)})`);
    }
    if (orderFlowBias === "BEARISH") {
      scoreShort += 15;
      reasonsShort.push(`Institutional Order Flow Sell Imbalance (${(orderFlow.takerBuyRatio * 100).toFixed(0)}%)`);
    }

    // High probability threshold >= 55
    if (scoreLong >= 55 && scoreLong > scoreShort) {
      let primaryTrigger: SmcSetupEvaluation["primaryTrigger"] = "NONE";
      if (internalStructure.isInternalCHoCH && internalStructure.internalChochDirection === "LONG") primaryTrigger = "CHOCH_RETEST";
      else if (structure.isCHoCH && structure.chochDirection === "LONG") primaryTrigger = "CHOCH_RETEST";
      else if (sweep.isSweep && sweep.direction === "LONG") primaryTrigger = "LIQUIDITY_SWEEP";
      else if (bullishOB) primaryTrigger = "ORDER_BLOCK";
      else if (bullishBreaker) primaryTrigger = "BREAKER_BLOCK";
      else if (bullishFVG) primaryTrigger = "FVG_CE";
      else if (structure.isBOS && structure.bosDirection === "LONG") primaryTrigger = "BOS_RETEST";

      const tpTarget = this.getHTFLiquidityTargets(candles1m.length > 0 ? candles1m : candles5m, currentPrice, "LONG");

      return {
        isSetupValid: true,
        direction: "LONG",
        score: Math.min(100, scoreLong),
        primaryTrigger,
        reasons: reasonsLong,
        structure,
        internalStructure,
        orderBlock: bullishOB,
        breakerBlock: bullishBreaker,
        fvg: bullishFVG,
        sweep: sweep.isSweep && sweep.direction === "LONG" ? sweep : null,
        valuationZone,
        orderFlow,
        tpTarget,
      };
    } else if (scoreShort >= 55 && scoreShort > scoreLong) {
      let primaryTrigger: SmcSetupEvaluation["primaryTrigger"] = "NONE";
      if (internalStructure.isInternalCHoCH && internalStructure.internalChochDirection === "SHORT") primaryTrigger = "CHOCH_RETEST";
      else if (structure.isCHoCH && structure.chochDirection === "SHORT") primaryTrigger = "CHOCH_RETEST";
      else if (sweep.isSweep && sweep.direction === "SHORT") primaryTrigger = "LIQUIDITY_SWEEP";
      else if (bearishOB) primaryTrigger = "ORDER_BLOCK";
      else if (bearishBreaker) primaryTrigger = "BREAKER_BLOCK";
      else if (bearishFVG) primaryTrigger = "FVG_CE";
      else if (structure.isBOS && structure.bosDirection === "SHORT") primaryTrigger = "BOS_RETEST";

      const tpTarget = this.getHTFLiquidityTargets(candles1m.length > 0 ? candles1m : candles5m, currentPrice, "SHORT");

      return {
        isSetupValid: true,
        direction: "SHORT",
        score: Math.min(100, scoreShort),
        primaryTrigger,
        reasons: reasonsShort,
        structure,
        internalStructure,
        orderBlock: bearishOB,
        breakerBlock: bearishBreaker,
        fvg: bearishFVG,
        sweep: sweep.isSweep && sweep.direction === "SHORT" ? sweep : null,
        valuationZone,
        orderFlow,
        tpTarget,
      };
    }

    return {
      isSetupValid: false,
      direction: "NEUTRAL",
      score: Math.max(scoreLong, scoreShort),
      primaryTrigger: "NONE",
      reasons: ["No high-probability 5m SMC setup detected."],
      structure,
      internalStructure,
      orderBlock: null,
      breakerBlock: null,
      fvg: null,
      sweep: null,
      valuationZone,
      orderFlow,
      tpTarget: null,
    };
  }
}
