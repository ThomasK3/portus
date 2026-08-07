import { type ReactNode } from "react";
import { AssetIcon } from "./AssetIcon";

// Page header with the fixed asset icon top-right (spec §7). `iconSymbol` drives
// the monogram fallback; `iconSrc` is an optional logo URL (FMP profile image).
export function PageHeader({
  title,
  subtitle,
  iconSymbol,
  iconSrc,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  iconSymbol?: string;
  iconSrc?: string | null;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
      </div>
      <div className="flex items-center gap-3">
        {actions}
        {iconSymbol && <AssetIcon symbol={iconSymbol} src={iconSrc} size={64} />}
      </div>
    </header>
  );
}
