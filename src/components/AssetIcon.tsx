"use client";

import { useState } from "react";

// Asset icon, top-right of each page header (spec §7). Sources:
//   - equities/ETFs: FMP `image` URL
//   - BTC / Fingood: bundled SVGs
//   - fallback: ticker monogram on a deterministic colored circle
const FALLBACK_COLORS = [
  "#6366F1", "#22C55E", "#F59E0B", "#EF4444", "#06B6D4",
  "#EC4899", "#8B5CF6", "#14B8A6", "#F97316", "#3B82F6",
];

function colorFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return FALLBACK_COLORS[h % FALLBACK_COLORS.length];
}

export function AssetIcon({
  symbol,
  src,
  size = 64,
  className = "",
}: {
  symbol: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const [errored, setErrored] = useState(false);

  const resolvedSrc =
    symbol.toUpperCase() === "BTC"
      ? "/icons/btc.svg"
      : symbol.toLowerCase() === "fingood"
        ? "/icons/fingood.svg"
        : src || null;

  if (resolvedSrc && !errored) {
    // Logos come from arbitrary external hosts (FMP) plus local SVGs; a plain
    // <img> with a client-side error fallback is simpler than next/image here.
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={resolvedSrc}
        alt={symbol}
        width={size}
        height={size}
        onError={() => setErrored(true)}
        className={`rounded-xl object-contain opacity-90 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  const mono = symbol.slice(0, 2).toUpperCase();
  return (
    <div
      className={`flex items-center justify-center rounded-xl font-semibold text-white opacity-90 ${className}`}
      style={{ width: size, height: size, background: colorFor(symbol), fontSize: size * 0.34 }}
    >
      {mono}
    </div>
  );
}
