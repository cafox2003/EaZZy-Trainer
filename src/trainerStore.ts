import { useCallback, useRef, useState } from "react";
import type { Storage } from "./storage";
import { defaultTrainer, type TrainerState } from "./trainer";

const KEY = "trainer";

function load(storage: Storage): TrainerState {
  const d = defaultTrainer();
  try {
    const saved = JSON.parse(storage.getSetting(KEY) ?? "null");
    return saved ? { ...d, ...saved, settings: { ...d.settings, ...saved.settings } } : d;
  } catch {
    return d;
  }
}

export function useTrainer(storage: Storage) {
  const [state, set] = useState(() => load(storage));
  const latest = useRef(state);
  // takes a function so callers that outlive a render (the solve callback) never overwrite newer state
  const update = useCallback((f: (t: TrainerState) => TrainerState) => {
    latest.current = f(latest.current);
    storage.setSetting(KEY, JSON.stringify(latest.current));
    set(latest.current);
  }, [storage]);
  return [state, update] as const;
}
