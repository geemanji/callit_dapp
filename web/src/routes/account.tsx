import { createFileRoute, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useWallet } from "@/player/assets";
import { Player, Status, useAction, useRead } from "@/player/ui";
import type { Me } from "@/lib/api-schemas/game";
export const Route = createFileRoute("/account")({
  component: () => (
    <Player title="Account">
      <Profile />
    </Player>
  ),
});
function Profile() {
  const { money, request } = useWallet();
  const { data: me } = useRead<typeof Me._output>("me"),
    save = useAction();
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
            save.mutate(async () => {
              await request("me", { displayName }, "PATCH");
            });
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
                onClick={() =>
                  save.mutate(async () => {
                    await request(
                      "me",
                      {
                        topics: active
                          ? me.topics.filter((id) => id !== t.id)
                          : [...me.topics, t.id],
                      },
                      "PATCH",
                    );
                  })
                }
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
        <button
          className="secondary"
          disabled={save.isPending}
          onClick={() =>
            save.mutate(async () => {
              const { error } = await supabase.auth.signOut();
              if (error) throw error;
            })
          }
        >
          Sign out
        </button>
      </article>
    </div>
  );
}
