// Holding episodes: split a position's movement history into periods. A position
// runs from the first buy after being flat (qty 0) until it returns to flat. The
// last, still-open episode is the current holding; earlier ones are closed periods
// (e.g. bought in 2024, sold out later → its own "od–do" period).

export interface Movement {
  side: "buy" | "sell";
  quantity: number;
  price: number;
  executedAt: string;
}

export interface Episode {
  start: string;
  end: string | null; // null while open
  open: boolean;
  movements: Movement[]; // chronological
  boughtQty: number;
  soldQty: number;
}

const EPS = 1e-8;

export function buildEpisodes(movements: Movement[]): Episode[] {
  const sorted = [...movements].sort(
    (a, b) => new Date(a.executedAt).getTime() - new Date(b.executedAt).getTime(),
  );

  const episodes: Episode[] = [];
  let current: Movement[] = [];
  let qty = 0;

  for (const m of sorted) {
    current.push(m);
    qty += m.side === "buy" ? m.quantity : -m.quantity;
    if (qty <= EPS) {
      episodes.push(makeEpisode(current, false));
      current = [];
      qty = 0;
    }
  }
  if (current.length) episodes.push(makeEpisode(current, true));

  return episodes;
}

function makeEpisode(movements: Movement[], open: boolean): Episode {
  return {
    start: movements[0].executedAt,
    end: open ? null : movements[movements.length - 1].executedAt,
    open,
    movements,
    boughtQty: movements.filter((m) => m.side === "buy").reduce((s, m) => s + m.quantity, 0),
    soldQty: movements.filter((m) => m.side === "sell").reduce((s, m) => s + m.quantity, 0),
  };
}
