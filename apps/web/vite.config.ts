import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.GITHUB_PAGES === "true" ? "/LifeVerse/" : "/",
  plugins: [react()],
  server: {
    host: "0.0.0.0", // Expose on local Wi-Fi / LAN so phones & other laptops can connect
    port: 5173,
    strictPort: true,
    cors: true,
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
      },
      "/health": {
        target: "http://127.0.0.1:2567",
        changeOrigin: true,
      },
      "/matchmake": {
        target: "http://127.0.0.1:2567",
        changeOrigin: true,
      },
      "/ws": {
        target: "http://127.0.0.1:2567",
        ws: true,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ws/, ""),
      },
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    cors: true,
    allowedHosts: true,
  },
  build: {
    outDir: "dist",
    sourcemap: true,
    chunkSizeWarningLimit: 5000,
  },
});
