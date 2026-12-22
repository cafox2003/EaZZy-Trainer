import type { MethodDef } from "./types";

const get = async (path: string) => {
  const r = await fetch(`${import.meta.env.BASE_URL}data/${path}`);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r;
};

export async function loadMethods(): Promise<Record<string, MethodDef>> {
  const ids: string[] = await (await get("methods/index.json")).json();
  const defs = await Promise.all(ids.map(async (id) => (await get(`methods/${id}.json`)).json()));
  return Object.fromEntries(ids.map((id, i) => [id, defs[i]]));
}

// Alg files are "name: moves" per line; '#' lines are comments.
export function parseAlgs(text: string): { name: string; alg: string }[] {
  return text.split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => {
    const i = l.indexOf(":");
    return { name: l.slice(0, i).trim(), alg: l.slice(i + 1).trim() };
  });
}

export const loadAlgs = async (set: string) => parseAlgs(await (await get(`algs/${set.toLowerCase()}.txt`)).text());
