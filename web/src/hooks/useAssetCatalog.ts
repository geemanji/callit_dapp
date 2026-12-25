import { useQuery, useIsMutating } from "@tanstack/react-query";
import { assetCatalog } from "@/lib/api-schemas/assets";
import { request as api } from "@/player/client";
export function useAssetCatalog(owner: string) {
  const pending = useIsMutating();
  const catalog = useQuery({
    queryKey: ["player", "assets", owner],
    queryFn: async () => assetCatalog.parse(await api("assets")).assets,
    retry: false,
  });
  return { pending, catalog };
}
