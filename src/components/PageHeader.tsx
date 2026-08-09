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
    <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {actions}
        {iconSymbol && (
          <div className="hidden sm:block">
            <AssetIcon symbol={iconSymbol} src={iconSrc} size={64} />
          </div>
        )}
      </div>
    </header>
  );
}
