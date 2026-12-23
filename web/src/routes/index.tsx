import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Player, Status, useRead, useAction } from "@/player/ui";
import { Markets } from "@/player/markets";
import { request } from "@/player/client";
import { useWallet } from "@/player/assets";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  return (
    <Player title="Call it before it happens">
      <Sportsbook />
      <Markets />
    </Player>
  );
}
function Sportsbook() {
  const { asset } = useWallet();
  const flags = useRead<{ flags: Record<string, boolean> }>("features");
  const [url, setUrl] = useState("");
  const launch = useAction();
  if (asset.id !== "NGN" || !flags.data?.flags["sportsbook"]) return null;
  return (
    <article>
      <h2>Practice sportsbook</h2>
      <Status state={launch} />
      {url ? (
        <iframe title="Sportsbook" src={url} className="w-full h-[70vh] rounded-xl" />
      ) : (
        <button
          disabled={launch.isPending}
          onClick={() =>
            launch.mutate(async () => {
              const result = await request<{
                connected: boolean;
                url: string | null;
                practice: boolean;
              }>("sportsbook", undefined, "POST");
              if (!result.connected || !result.practice || !result.url?.startsWith("https://"))
                throw Error("Practice sportsbook is unavailable.");
              setUrl(result.url);
            })
          }
        >
          Open sportsbook
        </button>
      )}
    </article>
  );
}
