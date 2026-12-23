import { createFileRoute, Link } from "@tanstack/react-router";
import { TERMS_VERSION, sections, supportEmail } from "../../../mobile/lib/terms";
import "@/player/player.css";
export const Route = createFileRoute("/terms")({ component: Terms });
function Terms() {
  return (
    <div className="player">
      <main className="wrap" style={{ maxWidth: 760 }}>
        <Link to="/" className="brand">
          callit
        </Link>
        <h1>Terms and Conditions</h1>
        <p>Version {TERMS_VERSION}</p>
        {sections.map(([title, text]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{text}</p>
          </section>
        ))}
        <a href={"mailto:" + supportEmail}>Contact support · {supportEmail}</a>
      </main>
    </div>
  );
}
