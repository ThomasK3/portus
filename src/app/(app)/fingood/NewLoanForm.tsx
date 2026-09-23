import { addLoan } from "./actions";
import { Input, Label, Select } from "@/components/forms/Field";

export function NewLoanForm() {
  return (
    <form action={addLoan} className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <Label>Název projektu</Label>
        <Input type="text" name="project_name" required />
      </div>
      <div className="col-span-2">
        <Label>ID projektu</Label>
        <Input type="text" name="project_id" placeholder="např. FG-2026-014" />
      </div>
      <div>
        <Label>Jistina (CZK)</Label>
        <Input type="number" name="principal" step="0.01" required />
      </div>
      <div>
        <Label>Úrok % p.a. (hrubý, projektová sazba)</Label>
        <Input type="number" name="interest_rate" step="0.01" required />
      </div>
      <div>
        <Label>Datum investice</Label>
        <Input type="date" name="invested_at" required />
      </div>
      <div>
        <Label>Splatnost (měsíců)</Label>
        <Input type="number" name="term_months" step="1" min="1" required />
      </div>
      <div className="col-span-2">
        <Label>Stav</Label>
        <Select name="status" defaultValue="active">
          <option value="active">Aktivní</option>
          <option value="repaid">Splaceno</option>
          <option value="delayed">V prodlení</option>
          <option value="default">Default</option>
        </Select>
      </div>
      <div className="col-span-2">
        <button
          type="submit"
          className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white"
        >
          Přidat půjčku
        </button>
      </div>
    </form>
  );
}
