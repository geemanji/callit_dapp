import { useProfile } from "@/hooks/useProfile";
import { createFileRoute, Link } from "@tanstack/react-router";

import { Player, Status } from "@/player/ui";

export const Route = createFileRoute("/account")({
  component: () => (
    <Player title="Account">
      <Profile />
    </Player>
  ),
});
function Profile() {
  const { me, money, save, update, toggleTopic, signOut } = useProfile();
  if (!me) return null;
  return (
    <div className="grid-cards">
      <article>
        <h2>{me.displayName}</h2>
        <p>{me.email}</p>
        <form
          key={me.displayName}
          onSubmit={(e) => {
            e.preventDefault();
            const displayName = String(new FormData(e.currentTarget).get("name")).trim();
            update({ displayName });
          }}
        >
          <label>
            Display name
            <input
              name="name"
              defaultValue={me.displayName}
              required
              minLength={2}
              maxLength={24}
            />
          </label>
          <button disabled={save.isPending}>Save name</button>
        </form>
        <h2>Favourite topics</h2>
        <div className="chips">
          {me.topicCatalog.map((t) => {
            const active = me.topics.includes(t.id);
            return (
              <button
                key={t.id}
                disabled={save.isPending}
                aria-pressed={active}
                onClick={() => toggleTopic(t.id)}
              >
                {t.name}
              </button>
            );
          })}
        </div>
        <Status state={save} />
      </article>
      <article>
        <h2>Lifetime stats</h2>
        <p>
          {me.correct} correct out of {me.played} calls ·{" "}
          {me.played ? Math.round((me.correct * 100) / me.played) : 0}% accuracy
        </p>
        <p>{me.sessionsWon} sessions won</p>
        <strong>{money(me.wonCents)} total winnings</strong>
        <Link to="/terms">Terms and Conditions</Link>
        <button className="secondary" disabled={save.isPending} onClick={() => signOut()}>
          Sign out
        </button>
      </article>
    </div>
  );
}
