# Repository Guidelines

## Stellar development

Read [skills.stellar.org](https://skills.stellar.org) before you start building on Stellar.

## Project Structure

- `web/` contains the Vite app. Put routes in `src/routes/`, reusable UI in `src/components/`, hooks in `src/hooks/`, and static assets in `public/`. Supabase files live in `web/supabase/`.
- `mobile/` contains the Expo app. Keep file-based routes in `app/`, shared UI in `components/`, utilities in `lib/`, and images and fonts in `assets/`.
- `blockchain/` is a Rust workspace. The Callit Soroban contract lives in `blockchain/contracts/callit/`.
- `docs/` contains the roadmap, wallet notes, and technical documentation.

## Build, Test, and Development Commands

Run `bun install` separately in `web/` and `mobile/` before running the shared test suite.

| Directory | Command | Purpose |
| --- | --- | --- |
| `web/` | `bun run dev` | Start Vite locally. |
| `web/` | `bun run build` | Build the production app. |
| `web/` | `bun run test` | Run web and mobile tests once. |
| `mobile/` | `bun run start` | Start Expo for device development. |
| `mobile/` | `bun run dev` | Start Expo in a browser. |
| `mobile/` | `bun run build` | Export the Expo web app. |
| `mobile/` | `bun run typecheck` | Check both TypeScript configurations. |
| `blockchain/` | `cargo test --workspace` | Run Rust tests across workspace crates. |

## Coding Style and Naming

Use two-space indentation in TypeScript, PascalCase for React components, and camelCase for functions and variables. Prefix hooks with `use`. Run `bun run lint` in each affected app. Web uses ESLint and mobile uses Oxlint. In `web/`, run `bun run format` to apply Prettier's 100-column width, double quotes, semicolons, and trailing commas.

## DRY principle

Follow Don't Repeat Yourself (DRY). Reuse existing components, hooks, and utilities. Extract shared behavior and presentation into one implementation, passing differences through props or parameters.

## Testing Guidelines

Vitest uses jsdom and loads `web/src/test/setup.ts`. Place web tests under `web/src/` and mobile tests in `mobile/__tests__/`. Use `.test.ts`, `.spec.ts`, or their TSX equivalents. Follow names such as `Wallet.helpers.test.ts`. Run `bun run test:watch` from `web/` while developing. Add regression tests for bug fixes. The Vitest configuration sets no numeric coverage threshold.

## Commits and Pull Requests

Recent commits commonly use `feat:` or a scoped prefix such as `feat(database):`. Keep each subject focused on one change. In pull requests, describe the behavior change, link relevant issues, list checks run, and include screenshots for visible UI changes.
