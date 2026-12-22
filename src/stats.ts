/** Average of the last n times without best and worst; null until n solves exist. */
export function ao(times: number[], n: number): number | null {
  if (times.length < n) return null;
  const w = times.slice(-n).sort((a, b) => a - b).slice(1, -1);
  return w.reduce((a, b) => a + b, 0) / w.length;
}

export function formatTime(ms: number | null): string {
  if (ms == null) return "-";
  const s = ms / 1000;
  return s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}` : s.toFixed(2);
}
