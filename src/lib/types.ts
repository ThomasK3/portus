export type Source = "t212" | "coinmate" | "manual";
export type AssetClass = "equity" | "etf" | "crypto";
export type Side = "buy" | "sell";
export type Currency = "USD" | "EUR" | "CZK" | "GBP" | "GBX";
export type LoanStatus = "active" | "repaid" | "default" | "delayed";

export interface Trade {
  id: string;
  source: Source;
  external_id: string | null;
  symbol: string;
  asset_class: AssetClass;
  side: Side;
  quantity: number;
  price: number;
  currency: string;
  fee: number;
  fx_rate_czk: number | null;
  executed_at: string;
  created_at: string;
}

export interface FingoodLoan {
  id: string;
  project_name: string;
  project_id: string | null;
  principal: number;
  interest_rate: number;
  invested_at: string;
  term_months: number | null;
  status: LoanStatus;
  note: string | null;
  created_at: string;
  // Legacy columns, still present in DB but no longer used by the form.
  borrower?: string | null;
  maturity_date?: string | null;
  collateral_type?: string | null;
}

export interface FingoodPayment {
  id: string;
  loan_id: string;
  paid_at: string;
  principal_amount: number;
  interest_amount: number;
}

export type CashflowKind = "deposit" | "withdrawal";

export interface FingoodCashflow {
  id: string;
  kind: CashflowKind;
  amount: number;
  occurred_at: string;
  note: string | null;
  created_at: string;
}

export type MetalType = "gold" | "silver" | "platinum" | "palladium";

export interface MetalHolding {
  id: string;
  metal: MetalType;
  description: string | null;
  weight_g: number;
  purchase_price: number;
  currency: string;
  purchased_at: string;
  note: string | null;
  created_at: string;
}

export interface RealEstate {
  id: string;
  name: string | null;
  value_czk: number;
  invested_at: string | null;
  monthly_income_czk: number;
  monthly_expenses_czk: number;
  note: string | null;
  created_at: string;
}

export interface T212DividendRow {
  id: string;
  ticker: string;
  amount: number;
  currency: string;
  quantity: number | null;
  gross_per_share: number | null;
  paid_on: string;
  created_at: string;
}

export interface PortfolioSnapshot {
  id: string;
  taken_at: string;
  total_value_czk: number;
  t212_value_czk: number;
  crypto_value_czk: number;
  fingood_value_czk: number;
  metals_value_czk: number;
  real_estate_value_czk: number;
  cash_czk: number;
  total_cost_basis_czk: number;
}

export interface T212Account {
  id: number;
  currency: string | null;
  total: number | null;
  free: number | null;
  invested: number | null;
  ppl: number | null;
  result: number | null;
  blocked: number | null;
  pie_cash: number | null;
  dividends_total: number;
  updated_at: string;
}

export interface ChartAnnotation {
  id: string;
  start_date: string;
  end_date: string | null;
  note: string;
  created_at: string;
}

export interface QuoteCache {
  symbol: string;
  price: number;
  currency: string;
  change_pct: number | null;
  market_cap: number | null;
  payload: unknown;
  fetched_at: string;
}

export interface FxRate {
  date: string;
  base: string;
  quote: string;
  rate: number;
}
