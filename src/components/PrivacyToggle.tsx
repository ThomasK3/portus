"use client";

import { useEffect, useState } from "react";

// Toggles a blur over "my money" figures (.sensitive) — percentages and market
// prices stay visible. Persisted in localStorage, applied via a data attribute
// on <html> so plain server-rendered .sensitive spans blur without extra wiring.
export function PrivacyToggle() {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("portus-privacy") === "on";
    document.documentElement.dataset.privacy = saved ? "on" : "";
    window.dispatchEvent(new Event("privacychange"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setOn(saved);
  }, []);

  function toggle() {
    const next = !on;
    setOn(next);
    document.documentElement.dataset.privacy = next ? "on" : "";
    localStorage.setItem("portus-privacy", next ? "on" : "off");
    window.dispatchEvent(new Event("privacychange"));
  }

  return (
    <button
      onClick={toggle}
      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-card hover:text-fg"
      title="Skrýt/zobrazit částky"
    >
      <span>{on ? "🙈" : "👁"}</span>
      {on ? "Částky skryté" : "Skrýt částky"}
    </button>
  );
}
