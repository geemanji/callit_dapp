import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader, SiteFooter } from "@/player/SiteChrome";

export const Route = createFileRoute("/privacy")({ component: Privacy });

function Privacy() {
  return (
    <div className="player">
      <div className="wrap">
        <SiteHeader title="Privacy" />
        <main className="legal">
          <h1>Privacy policy</h1>
          <section>
            <h2>Your account</h2>
            <p>
              Callit uses Supabase to sign you in with your email and password. Your account ID
              connects your profile, game history and wallet. Your email also determines whether you
              have staff access.
            </p>
          </section>
          <section>
            <h2>Games and wallets</h2>
            <p>
              We record calls, answers, stakes and results to score games, update balances and show
              transaction history. Other players can see your display name and scores on
              leaderboards.
            </p>
          </section>
          <section>
            <h2>On this device</h2>
            <p>
              Your browser stores sign-in information and your wallet asset preference. Sign out
              when you finish on a shared device.
            </p>
          </section>
          <section>
            <h2>Questions and requests</h2>
            <p>
              Use the support email below to ask about your data or request access, corrections or
              deletion. Never send your password or wallet recovery phrase.
            </p>
          </section>
        </main>
        <SiteFooter />
      </div>
    </div>
  );
}
