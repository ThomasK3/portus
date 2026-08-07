import { addManualCryptoTrade } from "@/app/(app)/crypto/actions";
import { Input, Label, Select } from "./Field";

export function ManualTradeForm() {
  return (
    <form action={addManualCryptoTrade} className="grid grid-cols-2 gap-3">
      <div>
        <Label>Strana</Label>
        <Select name="side" defaultValue="buy">
          <option value="buy">Nákup</option>
          <option value="sell">Prodej</option>
        </Select>
      </div>
      <div>
        <Label>Datum</Label>
        <Input type="date" name="executed_at" required />
      </div>
      <div>
        <Label>Množství (BTC)</Label>
        <Input type="number" name="quantity" step="0.00000001" required />
      </div>
      <div>
        <Label>Cena / BTC</Label>
        <Input type="number" name="price" step="0.01" required />
      </div>
      <div>
        <Label>Měna</Label>
        <Select name="currency" defaultValue="CZK">
          <option value="CZK">CZK</option>
          <option value="EUR">EUR</option>
          <option value="USD">USD</option>
        </Select>
      </div>
      <div>
        <Label>Poplatek</Label>
        <Input type="number" name="fee" step="0.01" defaultValue="0" />
      </div>
      <div className="col-span-2">
        <button
          type="submit"
          className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white"
        >
          Přidat obchod
        </button>
      </div>
    </form>
  );
}
