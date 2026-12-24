// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

import { apiContractPlugin } from "./scripts/api-contract";
import { loadEnv, type Plugin } from "vite";

// Map only public Stellar settings into the shared Expo wallet modules.
const stellarEnv: Plugin = {
  name: "callit-stellar-env",
  config(_, { mode }) {
    const env = loadEnv(mode, process.cwd(), "VITE_STELLAR_");
    const keys = ["NETWORK", "CONTRACT_ID", "RPC_URL", "VERIFIER_ID", "ACCOUNT_WASM_HASH"];
    return {
      define: Object.fromEntries(
        keys.map((key) => [
          "process.env.EXPO_PUBLIC_STELLAR_" + key,
          JSON.stringify(env["VITE_STELLAR_" + key] ?? ""),
        ]),
      ),
    };
  },
};

export default defineConfig({
  vite: {
    plugins: [stellarEnv, apiContractPlugin()],
    server: { fs: { allow: [".", "../mobile/lib"] } },
    resolve: { dedupe: ["@supabase/supabase-js", "@stellar/stellar-sdk"] },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
