import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": import.meta.dirname },
  },
  server: {
    port: 3000,
    // The API runs in the Worker: start it with `npm run dev:wrangler`.
    proxy: { "/api": "http://localhost:8787" },
  },
});
