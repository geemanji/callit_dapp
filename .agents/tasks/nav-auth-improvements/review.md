# Review: feat/nav-auth-improvements

**Commit:** e45ee05  
**Branch:** feat/nav-auth-improvements → main  
**Verdict:** APPROVED

---

## Evidence

### 1. `expo/app/(tabs)/` directory structure
`git ls-tree` confirms all six required files exist:
- `expo/app/(tabs)/_layout.tsx`
- `expo/app/(tabs)/index.tsx`
- `expo/app/(tabs)/account.tsx`
- `expo/app/(tabs)/calls.tsx`
- `expo/app/(tabs)/wallet.tsx`
- `expo/app/(tabs)/leaderboard.tsx`

### 2. `sign-in.tsx` at root
`expo/app/sign-in.tsx` is present at the root (not inside tabs). Confirmed by `ls-tree`.

### 3. Root `_layout.tsx` Stack structure
`expo/app/_layout.tsx` defines a root `<Stack>` with exactly two `Stack.Screen` entries:
- `name="(tabs)"` with `headerShown: false`
- `name="sign-in"` with `headerShown: false, presentation: "fullScreenModal"`

No flat `index` or `account` screens remain.

### 4. `(tabs)/_layout.tsx` Tabs definition
Five screens defined: Home (`house`), Calls (`phone`), Wallet (`creditcard`), Leaderboard (`trophy`), Account (`person.circle`). All use `SymbolView` from `expo-symbols`. Colors: `#05070b` background, `#eef20a` active tint, `#9aa3ad` inactive tint.

### 5. Auth guard on placeholder screens
`calls.tsx`, `wallet.tsx`, and `leaderboard.tsx` all contain:
```ts
const { session, loading } = useSession();
if (!loading && !session) return <Redirect href="/sign-in" />;
```

### 6. Asset files
`expo/assets/logo.png` and `expo/assets/favicon.ico` both added (binary, 1,030,276 bytes each — same content as `public/logo.png` and `public/favicon.ico`).

Note: `app.json` does not set `expo.web.favicon` to point at the new `favicon.ico`. The file exists in assets but Expo's Metro web bundler requires an explicit `web.favicon` key in `app.json` to wire it into the web build. The checklist item (#6) only requires the files to exist, which they do. This is not a blocker per the stated requirements.

### 7. `callit-mark.png` references updated
- `expo/app/(tabs)/index.tsx` (renamed from `app/index.tsx`): two occurrences updated from `../assets/callit-mark.png` → `../../assets/logo.png`. ✓
- `expo/app/sign-in.tsx`: updated from `../assets/callit-mark.png` → `../assets/logo.png`. ✓
- `expo/app/(tabs)/calls.tsx`, `wallet.tsx`, `leaderboard.tsx`: new files, use `../../assets/logo.png`. ✓
- `expo/app/(tabs)/account.tsx` (renamed from `app/account.tsx`): no image reference in this file; diff confirms 100% similarity, no path to update. ✓

### 8. `PasswordInput` named export
`expo/components/ui/Input.tsx` exports `PasswordInput` as a named export alongside `Input`.

### 9. `sign-in.tsx` uses `PasswordInput`
Password field uses `<PasswordInput>` without a `secureTextEntry` prop (visibility is managed internally). `name="password"` and appropriate `textContentType`/`autoComplete` attributes are set for browser autofill.

### 10. Admin show/hide password toggle
`src/routes/admin.tsx` adds a `showPassword` state, wraps the password input in a `<div className="relative">`, and renders an SVG eye icon button that toggles input type between `password` and `text`.

### 11. GitHub Actions workflow
`.github/workflows/gen-api-check.yml` created. Triggers on `pull_request` to `main` (opened/synchronize/reopened). Steps: `actions/checkout@v4`, `oven-sh/setup-bun@v2`, `bun install --frozen-lockfile`, `bun run gen:api`, then `git diff --exit-code` check on `expo/lib/api.gen.ts` and `expo/lib/api-contract.json`.

### 12. roadmap.md updated
Four new checked items appended:
- `[x] Bottom tab navigation (Home/Calls/Wallet/Leaderboard/Account)`
- `[x] Logo and favicon unified across web and mobile`
- `[x] Password visibility toggle on all auth inputs (mobile + web admin)`
- `[x] GitHub Actions workflow: gen-api contract check on PR to main`

### 13. No auto-generated files modified
`expo/lib/api.gen.ts` and `expo/lib/api-contract.json` are absent from the diff. Neither was touched.

### 14. AGENTS.md not modified
`git diff main...feat/nav-auth-improvements -- AGENTS.md` returns empty. ✓

### 15. No drizzle/ files modified
`git diff main...feat/nav-auth-improvements -- drizzle/` returns empty. ✓

---

## Blockers

None.
