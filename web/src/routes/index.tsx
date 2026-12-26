import { useSportsbook } from "@/hooks/useSportsbook";
import { createFileRoute } from "@tanstack/react-router";
import { Player, Status } from "@/player/ui";
import { Markets } from "@/player/markets";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  return (
    <Player title="Call it before it happens" supportsXlm>
      <Sportsbook />
      <Markets />
    </Player>
  );
}
function Sportsbook() {
  const { asset, previewXlm, flags, launch, url, open } = useSportsbook();
  if (previewXlm || asset.id !== "NGN" || !flags.data?.flags["sportsbook"]) return null;
  return (
    <article>
      <h2>Practice sportsbook</h2>
      <Status state={launch} />
      {url ? (
        <iframe title="Sportsbook" src={url} className="w-full h-[70vh] rounded-xl" />
      ) : (
        <button disabled={launch.isPending} onClick={() => open()}>
          Open sportsbook
        </button>
      )}
    </article>
  );
}
