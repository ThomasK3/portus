import { addMetal } from "./actions";
import { MetalFields } from "./MetalFields";

export function MetalForm() {
  return (
    <form action={addMetal} className="grid grid-cols-2 gap-3">
      <MetalFields />
      <div className="col-span-2">
        <button
          type="submit"
          className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white"
        >
          Přidat nákup
        </button>
      </div>
    </form>
  );
}
