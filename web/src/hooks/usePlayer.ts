import { useState, useEffect } from "react";
import { useWallet } from "@/hooks/useWallet";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Me } from "@/lib/api-schemas/game";
import { useNavigate } from "@tanstack/react-router";
export function useRead<T>(path: string, interval = false as number | false) {
  const { asset, request } = useWallet();
  return useQuery({
    queryKey: ["player", asset.id, path],
    queryFn: () => request<T>(path),
    refetchInterval: interval,
    retry: false,
  });
}
export function useAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onSuccess: () => client.invalidateQueries({ queryKey: ["player"] }),
  });
}
export function useMe() {
  return useRead<typeof Me._output>("me");
}
export function usePlayerId() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [id, setId] = useState("");
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      const next = session?.user.id ?? "";
      if (next !== id) {
        client.removeQueries({ queryKey: ["player"] });
        setId(next);
      }
      if (!next) void navigate({ to: "/sign-in", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate, client, id]);
  return id;
}
