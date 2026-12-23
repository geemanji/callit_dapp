import { createElement } from "react";

/** Hub88's sportsbook, shown inside the page in Quick view. */
export function SportsbookFrame({ url }: { url: string; onError: () => void }) {
  return createElement("iframe", {
    src: url,
    title: "Sportsbook",
    allow: "fullscreen; autoplay",
    style: { flex: 1, width: "100%", height: "100%", border: 0 },
  });
}
