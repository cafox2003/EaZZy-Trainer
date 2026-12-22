import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" so the build works from any GitHub Pages subpath
export default defineConfig({ base: "./", plugins: [react()] });
