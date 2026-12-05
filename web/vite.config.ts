import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build works from any static host subpath.
  base: "./",
  // Keep the BAML web bridge out of pre-bundling so its relative WASM asset
  // URL resolves cleanly in both dev and production builds.
  optimizeDeps: {
    exclude: ["@boundaryml/baml-bridge-web"],
  },
  build: {
    target: "esnext",
    chunkSizeWarningLimit: 4096,
  },
});
