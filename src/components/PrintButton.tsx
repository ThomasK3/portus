"use client";

// Triggers the browser's print dialog → "Save as PDF". The print stylesheet in
// globals.css strips the app chrome and switches to a light, A4-friendly layout, so
// the output reads as a clean report rather than a screenshot. `documentTitle` sets
// the default filename the browser suggests in the save dialog.
export function PrintButton({
  label = "Stáhnout PDF",
  documentTitle,
}: {
  label?: string;
  documentTitle?: string;
}) {
  function print() {
    if (!documentTitle) {
      window.print();
      return;
    }
    const prev = document.title;
    document.title = documentTitle;
    const restore = () => {
      document.title = prev;
      window.removeEventListener("afterprint", restore);
    };
    window.addEventListener("afterprint", restore);
    window.print();
  }

  return (
    <button
      onClick={print}
      className="no-print rounded-lg border border-border px-3 py-1.5 text-sm text-muted transition-colors hover:bg-card-hover hover:text-fg"
    >
      ↓ {label}
    </button>
  );
}
