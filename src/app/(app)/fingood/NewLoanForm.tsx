import { addLoan } from "./actions";
import { Input, Label, Select } from "@/components/forms/Field";

export function NewLoanForm() {
  return (
    <form action={addLoan} className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <Label>Název projektu</Label>
        <Input type="text" name="project_name" required />
      </div>
      <div>
        <Label>Dlužník</Label>
        <Input type="text" name="borrower" />
      </div>
      <div>
        <Label>Typ zajištění</Label>
        <Input type="text" name="collateral_type" />
      </div>
      <div>
        <Label>Jistina (CZK)</Label>
        <Input type="number" name="principal" step="0.01" required />
      </div>
      <div>
        <Label>Úrok % p.a.</Label>
        <Input type="number" name="interest_rate" step="0.01" required />
      </div>
      <div>
        <Label>Datum investice</Label>
        <Input type="date" name="invested_at" required />
      </div>
      <div>
        <Label>Splatnost</Label>
        <Input type="date" name="maturity_date" />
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
