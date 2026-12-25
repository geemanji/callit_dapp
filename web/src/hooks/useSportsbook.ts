import { useState } from "react";
import { request } from "@/player/client";
import { useWallet } from "@/hooks/useWallet";
import { useAction, useRead } from "./usePlayer";
export function useSportsbook() {
  const { asset } = useWallet();
  const flags = useRead<{ flags: Record<string, boolean> }>("features");
  const [url, setUrl] = useState("");
  const launch = useAction();
  function open() {
    launch.mutate(async () => {
      const result = await request<{
        connected: boolean;
        url: string | null;
        practice: boolean;
      }>("sportsbook", undefined, "POST");
      if (!result.connected || !result.practice || !result.url?.startsWith("https://"))
        throw Error("Practice sportsbook is unavailable.");
      setUrl(result.url);
    });
  }
  return { asset, flags, launch, url, open };
}
