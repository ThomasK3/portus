"use client";

import { useEffect, useState } from "react";

// Reactive read of the privacy toggle (data-privacy on <html>). Used by charts to
// mask money (axis ticks, tooltip values) while keeping dates/percentages visible.
export function usePrivacy(): boolean {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const read = () => setHidden(document.documentElement.dataset.privacy === "on");
    window.addEventListener("privacychange", read);
    read();
    return () => window.removeEventListener("privacychange", read);
  }, []);

  return hidden;
}

export const MASK = "•••";
