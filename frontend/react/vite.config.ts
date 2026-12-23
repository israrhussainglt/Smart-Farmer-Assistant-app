import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development (`npm run dev`, http://localhost:5173) API calls are forwarded to the Flask server on :5000.
// `npm run build` writes the site to dist/, which Flask serves at http://localhost:5000.
const API = ["/health", "/documents", "/ingest", "/query", "/transcribe", "/speak", "/weather", "/forecast"];

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: Object.fromEntries(API.map((p) => [p, { target: "http://127.0.0.1:5000", changeOrigin: true }])),
  },
  build: { outDir: "dist", emptyOutDir: true, sourcemap: false },
});
