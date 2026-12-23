import { z } from "zod/v4";
export const assetId = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9:._-]{0,95}$/)
  .refine((id) => id.toUpperCase() !== "NGN");
const positive = z.string().regex(/^[1-9]\d{0,77}$/);
export const assetCatalog = z.object({
  assets: z
    .array(
      z.object({
        id: assetId,
        symbol: z
          .string()
          .regex(/^[A-Z0-9]{2,15}$/)
          .refine((s) => s !== "NGN"),
        decimals: z.number().int().min(0).max(30),
        minStake: positive,
        maxStake: positive,
        balance: z.string().regex(/^(0|[1-9]\d{0,77})$/),
      }),
    )
    .refine(
      (rows) =>
        new Set(rows.map((r) => r.id)).size === rows.length &&
        rows.every((r) => BigInt(r.minStake) <= BigInt(r.maxStake)),
    ),
});
export const assetAction = z
  .object({
    assetId,
    method: z.enum(["GET", "POST"]),
    path: z
      .string()
      .regex(
        /^(?:wallet|me|leaderboard|rounds|markets|sessions|sessions\/(join|preview)|sessions\/[0-9a-f-]{36}(?:\/(answer|start|leave|invites))?|markets\/[0-9a-f-]{36}\/(settle|stake)|rounds\/[0-9a-f-]{36}\/answer)$/,
      ),
    params: z.record(z.string(), z.unknown()),
  })
  .refine(({ method, path, params }) => {
    if (method === "GET")
      return /^(wallet|me|leaderboard|rounds|markets|sessions|sessions\/(preview|[0-9a-f-]{36}))$/.test(
        path,
      );
    if (
      !/^(rounds|markets|sessions|sessions\/join|.+\/(start|leave|invites|answer|stake|settle))$/.test(
        path,
      )
    )
      return false;
    if (
      Object.keys(params).some(
        (key) => key.endsWith("Cents") || key === "assetId" || key === "userId",
      )
    )
      return false;
    return path === "rounds" || path === "sessions" || path.endsWith("/stake")
      ? positive.safeParse(params["stakeUnits"]).success
      : !("stakeUnits" in params);
  });
export const assetReply = z.object({ assetId, data: z.record(z.string(), z.unknown()) });
