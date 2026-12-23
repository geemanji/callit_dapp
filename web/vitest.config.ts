import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  server: { fs: { allow: [".", "../mobile"] } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}", "../mobile/__tests__/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    dedupe: ["vitest"],
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
