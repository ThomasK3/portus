"use client";

import { useEffect } from "react";

// Opens the print dialog once the page has rendered (used by the statement page
// when opened via the "PDF" export link). Sets the title so the browser suggests a
// sensible filename for "Save as PDF".
export function AutoPrint({ documentTitle }: { documentTitle: string }) {
  useEffect(() => {
    document.title = documentTitle;
    const id = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(id);
  }, [documentTitle]);
  return null;
}
