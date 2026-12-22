import type { Solve } from "./types";

// The only seam for a future fullstack mode: add a server-backed Storage and swap it in main.tsx.
export interface Storage {
  loadSolves(): Promise<Solve[]>;
  saveSolve(s: Solve): Promise<void>;
  deleteSolve(at: number): Promise<void>;
  clearSolves(): Promise<void>;
  getSetting(key: string): string | null;
  setSetting(key: string, value: string): void;
}

const SOLVES = "solves";

export const localStorageBackend: Storage = {
  async loadSolves() {
    return JSON.parse(localStorage.getItem(SOLVES) ?? "[]");
  },
  async saveSolve(s) {
    const all = await this.loadSolves();
    localStorage.setItem(SOLVES, JSON.stringify([...all, s]));
  },
  async deleteSolve(at) {
    const all = await this.loadSolves();
    localStorage.setItem(SOLVES, JSON.stringify(all.filter((s) => s.at !== at)));
  },
  async clearSolves() {
    localStorage.removeItem(SOLVES);
  },
  getSetting: (k) => localStorage.getItem(`setting:${k}`),
  setSetting: (k, v) => localStorage.setItem(`setting:${k}`, v),
};
