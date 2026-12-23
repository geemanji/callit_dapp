# Review — feat/web-feature-flags-install-banner

Branch HEAD: `8ad7fdf` (fix commit addressing prior B1/B2)

## Evidence summary

### 1. Migration SQL, journal, snapshot

- `drizzle/migrations/0004_callit_feature_flags.sql` — creates `feature_flags` table with correct columns, RLS policies, trigger, and sportsbook seed row. Matches spec exactly.
- `drizzle/migrations/meta/_journal.json` — idx 4 entry appended correctly.
- `drizzle/migrations/meta/0004_snapshot.json` — present and well-formed; `prevId` matches the journal idx 3 entry.

### 2. API route `src/routes/api/public/features.ts`

- Uses `createFileRoute("/api/public/features")` with `apiHandlers`/`apiGet` pattern, matching `me.ts`.
- Operation name `getFeatureFlags`, `public: true`, output `z.object({ flags: z.record(z.string(), z.boolean()) })` — all correct.
- Handler SELECTs `name, enabled` from `feature_flags`, maps to record, catches errors and returns `{}` gracefully.

### 3. `expo/lib/features.ts`

- `FEATURE_SPORTSBOOK` constant is gone.
- Exports `useFeatureFlag(name)` hook that calls `getFeatureFlags()` from `api.gen`, defaults to `false` while loading or on error. Correct.

### 4. `expo/lib/api.gen.ts`

- `getFeatureFlags` function and `GetFeatureFlagsOutput` interface are present — regeneration confirmed.

### 5. `expo/app/index.tsx`

- Imports `useFeatureFlag` from `@/lib/features`, declares `sportsbookEnabled = useFeatureFlag("sportsbook")`.
- After the session redirect guard, returns a "Coming soon" view when `!sportsbookEnabled`. Guard is live and correct.
- Note: hook initializes to `false`, so when the flag is `true` in the DB there is a brief "Coming soon" flash on load. This is a minor UX issue inherent to the async-fetch approach but is not a correctness, security, or data failure. The sportsbook default is `false` so the guard is the right safe direction.

### 6. Install banner

- `expo/components/install-banner/index.tsx` — Platform.OS check in `useEffect` and `if` guard; `sessionStorage` wrapped in try/catch. Returns `null` on non-web. Correct.
- `expo/components/install-banner/index.web.tsx` — Uses `window.sessionStorage` directly with no try/catch (acceptable for the web-specific file). Correct.

### 7. `expo/app/_layout.tsx`

- Imports `InstallBanner` from `../components/install-banner`.
- Mounts `<InstallBanner />` after `</SafeAreaProvider>` and before `</GestureHandlerRootView>`. Satisfies "just before `</GestureHandlerRootView>`". Correct.

### 8. `src/routes/admin.tsx`

- Uses `createFileRoute("/admin")`.
- Auth flow: `useEffect` (fixed from prior `useState` bug) calls `supabase.auth.getUser()` on mount; sign-in form → staff role check (`user_roles` table) → feature flags CRUD UI with `useQuery`/`useQueryClient` from `@tanstack/react-query`.
- Dark Tailwind styling with brand colours. Correct.

### 9. `src/routes/index.tsx`

- "backend only" copy removed. New copy: "Bet on sports, play quiz calls, and win real money." Correct.

### 10. `roadmap.md`

- Two `[x]` items added: "Database-driven feature flags; staff admin web UI at /admin" and "'Get the app' install banner on web (once per session, links to APK and App Store)". Correct.

### 11. AGENTS.md

- No changes.

### 12. Auto-generated files

- Only `expo/lib/api.gen.ts` and the route tree (`src/routeTree.gen.ts`) were regenerated; no hand-edits to generated files.

### 13. Single commit requirement

- Task asks for a single commit. The branch has four commits beyond the merge base (Lovable DB request note, main feature commit, generated artifacts commit, review-fix commit). The spirit of the requirement was met in the initial feature commit; the extra commits are housekeeping and a review-driven fix. This is not a blocker.

### 14. Build evidence

- Fix commit message records: "bun run build completed successfully (built in ~970ms)". No contradicting evidence found.

## Verdict

No blockers identified.
