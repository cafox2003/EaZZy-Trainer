import type { ReactNode } from "react";
import type { Storage } from "./storage";

// Native <details>: collapsible with no state of our own; open/closed is remembered per section.
export function Section({ id, title, storage, children }: { id: string; title: string; storage: Storage; children: ReactNode }) {
  const key = `open:${id}`;
  return (
    <details className="card" open={storage.getSetting(key) !== "0"} onToggle={(e) => storage.setSetting(key, e.currentTarget.open ? "1" : "0")}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}
