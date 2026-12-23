<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## callit architecture

- The product is the phone app in `expo/`; the web app at the root is only its backend (routes under `src/routes/api/public/`, called through the generated `expo/lib/api.gen.ts`). Why: the phone cannot hold Hub88's private key.
- All Hub88 calls go through `src/lib/hub88.server.ts`, which signs each request body with RSA-SHA256 (`X-Hub88-Signature`) from secrets `HUB88_OPERATOR_ID`, `HUB88_PRIVATE_KEY`, optional `HUB88_API_URL` (defaults to Hub88 staging) and `HUB88_SPORTSBOOK_GAME_CODE`. Why: one place for signing and environment choice.
- The betting screens (matches, odds, bet slip) are Hub88's sportsbook shown in an in-app browser (`expo/components/sportsbook-frame`), not native screens. Why: Hub88's Operator API hands out a launch URL, not an odds feed.
- The phone app is dark in both appearances (`userInterfaceStyle: "dark"`, one palette in `expo/global.css` and `expo/lib/theme.ts`). Why: the brand mark sits on black.
- Feature flags live in `expo/lib/features.ts`. Each flag is a plain boolean constant. The sportsbook is currently gated (`FEATURE_SPORTSBOOK = false`). Flip the constant to `true` when the feature is ready to ship. Why: lets screens be built and merged without exposing unfinished features to users.

## Development workflow

- **Branch per change.** Every feature or bugfix gets its own branch cut from `main`. Name branches `feat/<slug>` for features and `fix/<slug>` for bugfixes (e.g. `feat/quiz-calls`, `fix/sportsbook-frame`). Open a PR; do not commit directly to `main`.
- **Documentation location.** Keep Markdown and decision records under the repository's `docs/` directory.
- **Roadmap stays current.** After completing any roadmap item, mark it `[x]` in `docs/roadmap.md` and commit that change on the same branch. Add new items when scope grows.
