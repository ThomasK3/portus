import { addPayment } from "./actions";
import { Input } from "@/components/forms/Field";

// Compact inline payment entry per loan row.
export function AddPaymentForm({ loanId }: { loanId: string }) {
  return (
    <form action={addPayment} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="loan_id" value={loanId} />
      <Input type="date" name="paid_at" required aria-label="Datum splátky" />
      <Input
        type="number"
        name="principal_amount"
        step="0.01"
        placeholder="Jistina"
        aria-label="Jistina"
      />
      <Input
        type="number"
        name="interest_amount"
        step="0.01"
        placeholder="Úrok"
        aria-label="Úrok"
      />
      <button
        type="submit"
        className="rounded-lg border border-border px-3 py-2 text-sm text-muted hover:text-fg"
      >
        + Splátka
      </button>
    </form>
  );
}
