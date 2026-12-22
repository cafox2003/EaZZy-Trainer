import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" so the build works from any GitHub Pages subpath.
// cubing runs its scramble search in a module worker whose entry chunk must not import the app's own chunk
// (that code touches `document`, which a worker does not have), so the pieces it shares are split out on their own.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    modulePreload: false, // its helper reads `document` and would run inside the worker
    rollupOptions: {
      output: {
        manualChunks(id) {
          // the worker entry and the search code it loads stay separate chunks; the rest of cubing is shared by name
          if (id.includes("node_modules/cubing/") && !/search-worker-entry|inside-|search-dynamic|twips|puzzles-dynamic|big-puzzle/.test(id)) return "cubing";
        },
      },
    },
  },
});
