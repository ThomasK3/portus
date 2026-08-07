import { Input, Label, Select } from "@/components/forms/Field";
import type { MetalHolding } from "@/lib/types";

// Shared input markup for both the new-purchase form and the edit form. Weight is
// entered in grams or troy ounces; the action converts to grams on save.
export function MetalFields({ holding }: { holding?: MetalHolding }) {
  return (
    <>
      <div>
        <Label>Kov</Label>
        <Select name="metal" defaultValue={holding?.metal ?? "gold"}>
          <option value="gold">Zlato</option>
          <option value="silver">Stříbro</option>
          <option value="platinum">Platina</option>
          <option value="palladium">Paladium</option>
        </Select>
      </div>
      <div>
        <Label>Datum nákupu</Label>
        <Input
          type="date"
          name="purchased_at"
          defaultValue={holding?.purchased_at?.slice(0, 10)}
          required
        />
      </div>
      <div className="col-span-2">
        <Label>Popis (mince / slitek)</Label>
        <Input
          type="text"
          name="description"
          defaultValue={holding?.description ?? ""}
          placeholder="např. 1oz Krugerrand"
        />
      </div>
      <div>
        <Label>Hmotnost</Label>
        <Input
          type="number"
          name="weight"
          step="0.0001"
          defaultValue={holding?.weight_g ?? ""}
          required
        />
      </div>
      <div>
        <Label>Jednotka</Label>
        <Select name="unit" defaultValue="g">
          <option value="g">gramy</option>
          <option value="oz">troy oz</option>
        </Select>
      </div>
      <div>
        <Label>Cena celkem</Label>
        <Input
          type="number"
          name="purchase_price"
          step="0.01"
          defaultValue={holding?.purchase_price ?? ""}
          required
        />
      </div>
      <div>
        <Label>Měna</Label>
        <Select name="currency" defaultValue={holding?.currency ?? "CZK"}>
          <option value="CZK">CZK</option>
          <option value="EUR">EUR</option>
          <option value="USD">USD</option>
        </Select>
      </div>
    </>
  );
}
