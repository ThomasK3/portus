import type { MetalHolding, MetalType } from "./types";
import { toCzk } from "./fx";

// Precious metals are valued at cost (purchase price) in CZK. Physical metal is
// illiquid and sells at a premium/discount to spot, so cost basis is the honest
// default; a live spot price can be layered on later (same pattern as crypto).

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

export function metalValueCzk(h: MetalHolding, fxRates: Map<string, number>): number {
  return toCzk(h.purchase_price, h.currency, fxRates);
}

export function metalsValueCzk(holdings: MetalHolding[], fxRates: Map<string, number>): number {
  return holdings.reduce((sum, h) => sum + metalValueCzk(h, fxRates), 0);
}

/** Total grams held per metal, for the holdings summary. */
export function weightByMetal(holdings: MetalHolding[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const h of holdings) out[h.metal] = (out[h.metal] ?? 0) + h.weight_g;
  return out;
}
