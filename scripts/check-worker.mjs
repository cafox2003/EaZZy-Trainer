// Starts the built search worker the way a browser would (a worker has no `document`) and waits for its ready message.
// A bundling mistake that makes the worker pull in app code shows up here, not as a page stuck on "Generating scramble…".
import { Worker } from "node:worker_threads";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.argv[2] ?? "dist/assets");
const file = fs.readdirSync(dir).find((f) => f.startsWith("search-worker-entry-"));
if (!file) { console.error("no search-worker-entry chunk in", dir); process.exit(1); }
const w = new Worker(pathToFileURL(path.join(dir, file)));
const timer = setTimeout(() => { console.error("search worker did not start"); process.exit(1); }, 20000);
w.on("message", (m) => { if (m === "comlink-exposed") { clearTimeout(timer); console.log("search worker starts fine"); process.exit(0); } });
w.on("error", (e) => { console.error("search worker failed:", e.message); process.exit(1); });
