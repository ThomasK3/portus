import "server-only";

// Czech National Bank daily FX rates. Authoritative source for CZK conversion
// (spec §4). The feed is a semicolon-separated text file:
//
//   14 Feb 2025 #32
//   země|měna|množství|kód|kurz
//   Austrálie|dolar|1|AUD|14,321
//   ...
//
// `kurz` is CZK per `množství` units of the currency, using a comma decimal.

const CNB_URL =
  "https://www.cnb.cz/en/financial-markets/foreign-exchange-market/central-bank-exchange-rate-fixing/central-bank-exchange-rate-fixing/daily.txt";

export interface CnbRate {
  code: string; // 'USD'
  amount: number; // units the rate is quoted per (usually 1, sometimes 100)
  rate: number; // CZK per `amount` units
}

/** Fetch the current ČNB fixing. Optionally pass a date (YYYY-MM-DD) for history. */
export async function fetchCnbRates(date?: string): Promise<{
  date: string;
  rates: Map<string, number>; // code -> CZK per 1 unit
}> {
  const url = date ? `${CNB_URL}?date=${toCnbDate(date)}` : CNB_URL;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`ČNB fetch failed: ${res.status}`);
  const text = await res.text();

  const lines = text.trim().split("\n");
  const header = lines[0] ?? "";
  const isoDate = date ?? parseCnbHeaderDate(header);

  const rates = new Map<string, number>();
  for (const line of lines.slice(2)) {
    const parts = line.split("|");
    if (parts.length < 5) continue;
    const amount = Number(parts[2]);
    const code = parts[3].trim();
    const rate = Number(parts[4].replace(",", "."));
    if (!code || !Number.isFinite(rate) || !Number.isFinite(amount) || amount === 0) continue;
    rates.set(code, rate / amount); // normalise to CZK per 1 unit
  }
  return { date: isoDate, rates };
}

// ČNB expects DD.MM.YYYY in the `date` query param.
function toCnbDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

// Header looks like "14 Feb 2025 #32".
function parseCnbHeaderDate(header: string): string {
  const m = header.match(/(\d{1,2})\s+(\w{3})\s+(\d{4})/);
  if (!m) return new Date().toISOString().slice(0, 10);
  const months: Record<string, string> = {
    Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
    Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
  };
  const day = m[1].padStart(2, "0");
  const mon = months[m[2]] ?? "01";
  return `${m[3]}-${mon}-${day}`;
}
