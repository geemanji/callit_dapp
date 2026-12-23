import { SiteFooter, SiteHeader } from "@/player/SiteChrome";
import { createFileRoute } from "@tanstack/react-router";
import { TERMS_VERSION, sections } from "../../../mobile/lib/terms";
import "@/player/player.css";
export const Route = createFileRoute("/terms")({ component: Terms });
function Terms() {
  return (
    <div className="player">
      <div className="wrap">
        <SiteHeader title="Terms" />
        <main className="legal">
          <h1>Terms and Conditions</h1>
          <p>Version {TERMS_VERSION}</p>
          {sections.map(([title, text]) => (
            <section key={title}>
              <h2>{title}</h2>
              <p>{text}</p>
            </section>
          ))}
        </main>
        <SiteFooter />
      </div>
    </div>
  );
}
