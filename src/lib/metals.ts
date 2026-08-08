import type { MetalHolding, MetalType } from "./types";
import { toCzk } from "./fx";

// Precious metals. Cost basis = what you paid. Market value uses a live spot price
// (CZK per gram) when available, falling back to cost. Spot is fetched from a free
// source and stored in quote_cache keyed by SPOT_SYMBOL (see /api/cron/metals).

export const OZT_IN_GRAMS = 31.1035; // troy ounce

export const METAL_LABEL: Record<MetalType, string> = {
  gold: "Zlato",
  silver: "Stříbro",
  platinum: "Platina",
  palladium: "Paladium",
};

export const METAL_COLOR: Record<MetalType, string> = {
  gold: "#EAB308",
  silver: "#9CA3AF",
  platinum: "#67E8F9",
  palladium: "#A78BFA",
};

// quote_cache symbol used to store the spot price (CZK per gram).
export const SPOT_SYMBOL: Record<MetalType, string> = {
  gold: "XAU",
  silver: "XAG",
  platinum: "XPT",
  palladium: "XPD",
};

// Yahoo Finance futures symbols (USD per troy ounce), used by the spot fetcher.
export const YAHOO_SYMBOL: Record<MetalType, string> = {
  gold: "GC=F",
  silver: "SI=F",
  platinum: "PL=F",
  palladium: "PA=F",
};

/** Cost basis of a holding in CZK (what was paid). */
export function metalCostCzk(h: MetalHolding, fxRates: Map<string, number>): number {
  return toCzk(h.purchase_price, h.currency, fxRates);
}

/** Current market value in CZK using spot CZK/gram; falls back to cost basis. */
export function metalMarketCzk(
  h: MetalHolding,
  fxRates: Map<string, number>,
  spotPerGram: Map<MetalType, number>,
): number {
  const spot = spotPerGram.get(h.metal);
  return spot ? h.weight_g * spot : metalCostCzk(h, fxRates);
}

export function metalsMarketCzk(
  holdings: MetalHolding[],
  fxRates: Map<string, number>,
  spotPerGram: Map<MetalType, number>,
): number {
  return holdings.reduce((s, h) => s + metalMarketCzk(h, fxRates, spotPerGram), 0);
}

export function metalsCostCzk(holdings: MetalHolding[], fxRates: Map<string, number>): number {
  return holdings.reduce((s, h) => s + metalCostCzk(h, fxRates), 0);
}

/** Total grams held per metal, for the holdings summary. */
export function weightByMetal(holdings: MetalHolding[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const h of holdings) out[h.metal] = (out[h.metal] ?? 0) + h.weight_g;
  return out;
}
