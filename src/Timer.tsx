import { useEffect, useState } from "react";
import { formatTime } from "./stats";

export function Timer({ phase, startedAt, lastTime }: { phase: string; startedAt: number; lastTime: number | null }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (phase !== "solving") return;
    let id = requestAnimationFrame(function tick() { setNow(performance.now()); id = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(id);
  }, [phase]);
  const ms = phase === "solving" ? Math.max(0, now - startedAt) : phase === "ready" ? 0 : lastTime;
  return <div className={`timer ${phase}`}>{formatTime(ms)}</div>;
}
