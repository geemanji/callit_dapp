# Contributing to callit

Start with the [local setup guide](../README.md#run-locally). Check the [roadmap](roadmap.md) for related work and describe any change to wallet behavior or API compatibility in your pull request.

## Make a change

1. Create a branch for one feature or fix. Use a descriptive name such as `fix/wallet-refresh`.
2. Keep shared React components in `web/src/components/` or `mobile/components/`. Follow existing TypeScript conventions, including two-space indentation and PascalCase component names.
3. Add regression tests beside the affected code or under `web/src/test/` or `mobile/__tests__/`. For UI changes, check narrow screens, keyboard navigation, loading and error states.
4. Keep project documentation and decision records under `docs/`. Update the relevant guide when behavior changes.

## Data and API changes

- Add new SQL migrations under `web/supabase/migrations/` and test them against a disposable database. Check access with both staff and player accounts.
- After editing public API operations, run `bun run gen:api` from `web/`. Review and include changes to the generated mobile contract and client.
- Use Paystack test credentials and verify that retrying a deposit credits the wallet once. See the [payment guide](web/PAYSTACK.md).
- Keep secrets in local environment files. Never include tokens, service keys, real payment details or player data in commits, logs or screenshots.

## Run checks

Run commands from the indicated directory. Choose the checks for the areas you changed.

| Directory | Commands |
| --- | --- |
| `web/` | `bun run lint`, `bun run test`, `bun run tsc --noEmit`, `bun run build` |
| `mobile/` | `bun run lint`, `bun run typecheck` |
| `blockchain/` | `cargo test --workspace` |

## Submit a pull request

Review the staged diff with `git diff --cached`. Use a focused commit subject such as `fix(wallet): refresh the selected payment`. Explain what changed, link the relevant issue and list the checks you ran. Include screenshots for UI changes and mention any required migrations or environment variables.
