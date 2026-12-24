import { createFileRoute } from "@tanstack/react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { apiGet, apiPost, apiHandlers, apiError } from "@/lib/api-route";
import { assetAction, assetReply, assetCatalog } from "@/lib/api-schemas/assets";
import { checkSessionError } from "@/lib/game.server";

// This adapter always runs with the signed-in user's session. The existing
// NGN RPCs must never receive a request for a different asset.
export const Route = createFileRoute("/api/public/assets")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listAssetWallets",
        output: assetCatalog,
        handler: async ({ supabase }) => {
          const db: SupabaseClient = supabase;
          const { data, error } = await db.rpc("list_asset_wallets");
          if (error?.code === "PGRST202") return { assets: [] };
          checkSessionError(error);
          if (error) {
            console.warn("list_asset_wallets failed", error.code);
            throw apiError(503, "Asset wallets are unavailable.");
          }
          return assetCatalog.parse(data);
        },
      }),
      apiPost({
        name: "assetOperation",
        input: assetAction,
        output: assetReply,
        handler: async ({ supabase, input }) => {
          const db: SupabaseClient = supabase;
          const { data, error } = await db.rpc("asset_operation", {
            p_asset_id: input.assetId,
            p_method: input.method,
            p_path: input.path,
            p_params: input.params,
          });
          checkSessionError(error);
          if (error) throw apiError(400, "Asset request failed. Check your balance and try again.");
          const reply = assetReply.parse(data);
          if (reply.assetId !== input.assetId) throw apiError(502, "Unexpected wallet asset.");
          return reply;
        },
      }),
    ),
  },
});
