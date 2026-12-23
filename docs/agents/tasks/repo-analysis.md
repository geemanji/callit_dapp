# callit_dapp — Repository Analysis

## Summary

callit is a **mobile betting app** (React Native / Expo) where players stake real (Nigerian Naira / kobo) or test money on quiz questions and sports outcomes. The architecture splits into two distinct halves that share a Supabase database: a **web backend** (TanStack Start / Nitro, at the repo root) that holds secrets and signs Hub88 sportsbook requests, and a **phone app** (`expo/`) that talks to that backend exclusively through a generated typed API client. The product is early-stage: the sportsbook is wired up in practice mode but has not had a live check against Hub88's test environment yet, and most of the roadmap features (quiz calls, group sessions, wallet UI, leaderboard, profile) are API-complete but have no native phone screens built for them yet.

---

## 1. What the product is

callit lets players:

- Watch and bet on Hub88's sportsbook (currently practice/play-money mode).
- Take solo timed quiz calls: stake kobo on a multiple-choice question; answer within 20 seconds to win a multiplier.
- Create or join group quiz sessions with a stake pot and a winner-takes-most payout.
- Stake on future-event questions (markets) that staff open and settle.
- Track a wallet balance, transaction history, leaderboard rank, and bet history.

The app targets adults aged 18+, is dark-themed, and is branded around a "floodlit pitch at night" palette (black ground, yellow primary `#eef20a`). The currency is Nigerian Naira stored as kobo (integers), not USD cents despite the `Cents` suffix in naming.

---

## 2. Architecture

### Two-app split

| Layer       | Location           | Role                                                                                               |
| ----------- | ------------------ | -------------------------------------------------------------------------------------------------- |
| Web backend | repo root (`src/`) | API server; holds Hub88 private key; signs sportsbook requests; runs Supabase RPCs as service-role |
| Phone app   | `expo/`            | All user-visible UI; calls the web backend only via `expo/lib/api.gen.ts`                          |

The split exists because the phone cannot safely hold the Hub88 RSA private key (`AGENTS.md`).

### Request flow

```
Phone app
  → HTTPS → web backend (/api/public/*)
                → Supabase RPC (authenticated, row-level security)
                → Hub88 API (signed with RSA-SHA256, server-only)
```

### API generation pipeline

`scripts/gen-api.ts` reads every `src/routes/api/public/*.ts` file, extracts the `API_CONTRACT` symbol from each `apiHandlers(...)` call, and writes `expo/lib/api.gen.ts`. The generated file is the phone's only data layer — no direct Supabase calls from the phone. Regenerate with `bun run gen:api`.

### Auth model

Both sides use Supabase Auth (email/password). The phone authenticates via `expo/lib/supabase-auth.ts` and passes the JWT as a Bearer token in every API call. The web backend's `src/lib/api-auth.server.ts` verifies that JWT and constructs a per-request Supabase client scoped to that user (RLS enforced). Service-role operations (question generation, session payout) import `supabaseAdmin` inside handlers after `userId` is confirmed.

---

## 3. Tech stack

### Web backend (root)

- **Framework**: TanStack Start (`@tanstack/react-start` 1.168, `@tanstack/react-router` 1.170) with Nitro as the SSR/server runtime
- **Build**: Vite 8.1 + `@lovable.dev/vite-tanstack-config`
- **Language**: TypeScript 5.8
- **Database ORM/migrations**: Drizzle Kit (`drizzle-kit 0.x`, `drizzle-orm 0.x`) — migrations only; `drizzle/schema.ts` is intentionally blank (Lovable manages schema)
- **Database**: Supabase (PostgreSQL); JS client `@supabase/supabase-js ^2.120`
- **Validation**: Zod v4 (`zod/v4` import path)
- **UI** (web shell only, not the phone): Radix UI primitives, Tailwind CSS v4, shadcn-style components, TanStack Query, Recharts
- **AI**: `@lovable.dev/ai-gateway` (wraps OpenAI `gpt-6-astra`) for question generation
- **Testing**: Vitest + jsdom + Testing Library

### Phone app (`expo/`)

- **Framework**: Expo SDK 58, Expo Router 58
- **Language**: TypeScript ~6.0
- **React Native**: 0.88.2
- **Styling**: NativeWind 4.2 (Tailwind CSS v3 for RN) + `tailwind-merge`
- **Auth**: `@supabase/supabase-js ^2.120` + `expo-secure-store` for session persistence
- **Navigation**: Expo Router (file-based, Stack navigator)
- **WebView**: `react-native-webview 14.0.1` (used for the sportsbook iframe)
- **Linting**: oxlint

---

## 4. Database schema

All migrations live in `drizzle/migrations/`. The schema is in PostgreSQL; Supabase Auth provides `auth.users`.

### Core tables (migration 0000)

| Table                 | Key columns                                                                                                                   | Purpose                                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`            | `id` (FK auth.users), `display_name`, `topics text[]`                                                                         | Player profile; auto-created on first sign-in                                                                                         |
| `wallets`             | `user_id`, `balance_cents bigint ≥ 0`                                                                                         | One wallet per player; enforces non-negative balance                                                                                  |
| `wallet_transactions` | `user_id`, `kind`, `amount_cents`, `note`                                                                                     | Ledger; kinds include `deposit`, `withdrawal`, `stake`, `win`, `session_stake`, `session_win`, `refund`, `market_stake`, `market_win` |
| `questions`           | `topic`, `body`, `options jsonb`, `correct_index`, `difficulty`                                                               | AI-generated quiz questions; never shown to the same player twice                                                                     |
| `predictions`         | `user_id`, `question_id`, `stake_cents`, `multiplier`, `status` (open/won/lost), `picked_index`, `payout_cents`               | Solo quiz calls                                                                                                                       |
| `game_sessions`       | `code`, `creator_id`, `topic`, `stake_cents`, `funding` (creator/each), `status` (lobby/live/finished/cancelled), `pot_cents` | Group sessions (up to 8 players)                                                                                                      |
| `session_players`     | `session_id`, `user_id`, `score`, `time_ms`, `current_index`, `payout_cents`                                                  | Player state inside a session                                                                                                         |
| `session_invites`     | `session_id`, `email`                                                                                                         | Email invitations; matched against JWT email at login                                                                                 |
| `session_questions`   | `session_id`, `idx`, `body`, `options jsonb`, `correct_index`                                                                 | Questions written per session at start                                                                                                |
| `session_answers`     | `session_id`, `user_id`, `idx`, `picked_index`, `correct`, `ms`                                                               | Per-player answers                                                                                                                    |

### Markets / roles / staff (migrations 0001–0002)

| Table              | Purpose                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| `user_roles`       | ENUM `app_role` ('staff'); one row per role grant                                                   |
| `staff_emails`     | Allow-list of email addresses auto-promoted to staff on first sign-in; seed: `callitdapp@gmail.com` |
| `markets`          | Future-event questions; `status` open/settled/void, `result_index`                                  |
| `market_positions` | Player stakes on a market option                                                                    |

### Session preview (migration 0003)

Adds `peek_session(p_code)` RPC — returns session metadata before the player joins, so the app can show cost and host name.

### Key database functions (all SECURITY DEFINER)

- `ensure_account_for` — creates profile + wallet lazily; auto-grants staff role if email is in `staff_emails`
- `wallet_move` — atomic balance update + ledger insert; raises `INSUFFICIENT_FUNDS` if balance would go negative
- `start_round` / `answer_round` — solo quiz call lifecycle; 24-second answer window; multipliers 1.4× / 1.7× / 2.2×
- `create_session` / `join_session` / `leave_session` / `begin_session` / `get_session_state` / `answer_session_question` / `session_tick` — full group session lifecycle; `session_tick` auto-advances timed-out questions and pays out winners
- `list_markets` / `create_market` / `place_market_stake` / `settle_market` — prediction market lifecycle (staff-gated create/settle)
- `get_me` / `get_leaderboard` / `list_my_sessions` — read views

### RLS policy pattern

All tables have RLS enabled. `authenticated` users can read their own rows. `service_role` has unrestricted access. `anon` has no access. The `SECURITY DEFINER` functions run as the owner, bypassing RLS internally, which is intentional.

---

## 5. API surface (`src/routes/api/public/`)

All routes are under `/api/public/`. Every route uses `apiHandlers()` from `src/lib/api-route.ts`, which handles: CORS preflight, JWT authentication, per-request Supabase client creation, Zod input/output validation, versioned schema negotiation (HTTP 426 for retired schemas), and uniform error mapping.

| Route file                | HTTP  | Function name           | What it does                                                                                       |
| ------------------------- | ----- | ----------------------- | -------------------------------------------------------------------------------------------------- |
| `version.ts`              | GET   | —                       | Returns `{allowed, updateAvailable}`; 426 if app version is below minimum floor. No auth required. |
| `me.ts`                   | GET   | `getMe`                 | Returns signed-in player's profile, balance, stats, topic catalog                                  |
| `me.ts`                   | PATCH | `updateProfile`         | Updates display name or favourite topics                                                           |
| `wallet.ts`               | GET   | `getWallet`             | Returns balance + last 50 transactions                                                             |
| `wallet.deposit.ts`       | POST  | `depositFunds`          | Credits wallet; min ₦500 (50,000 kobo), max ₦1,000,000                                             |
| `wallet.withdraw.ts`      | POST  | `withdrawFunds`         | Debits wallet; min ₦500                                                                            |
| `rounds.ts`               | GET   | `listRounds`            | Last 20 solo quiz calls                                                                            |
| `rounds.ts`               | POST  | `startRound`            | Deducts stake, deals one unseen question, starts 20-second clock                                   |
| `rounds.$id.answer.ts`    | POST  | `answerRound`           | Settles a call; `pickedIndex: null` = clock expired                                                |
| `sessions.ts`             | GET   | `listSessions`          | Sessions the player is in + pending email invites                                                  |
| `sessions.ts`             | POST  | `createSession`         | Opens group session, deducts creator's stake                                                       |
| `sessions.$id.ts`         | GET   | `getSession`            | Current session state; deals next question if live                                                 |
| `sessions.$id.start.ts`   | POST  | `startSession`          | Creator starts session; AI writes questions                                                        |
| `sessions.$id.answer.ts`  | POST  | `answerSessionQuestion` | Records answer for current question                                                                |
| `sessions.$id.leave.ts`   | POST  | `leaveSession`          | Leaves lobby (refunds stake; creator leaving cancels session)                                      |
| `sessions.$id.invites.ts` | POST  | `inviteToSession`       | Creator invites by email                                                                           |
| `sessions.join.ts`        | POST  | `joinSession`           | Join by 6-character code                                                                           |
| `sessions.preview.ts`     | GET   | `previewSession`        | Preview session cost/host before joining                                                           |
| `markets.ts`              | GET   | `listMarkets`           | Future-event questions + player's stakes                                                           |
| `markets.ts`              | POST  | `createMarket`          | Staff: add a question (gated by `isStaff` flag)                                                    |
| `markets.$id.stake.ts`    | POST  | `stakeOnMarket`         | Stake on one outcome                                                                               |
| `markets.$id.settle.ts`   | POST  | `settleMarket`          | Staff: enter result, pay out winners                                                               |
| `leaderboard.ts`          | GET   | `getLeaderboard`        | Top 50 players + self; `period: "week"                                                             | "all"` |
| `sportsbook.ts`           | POST  | `openSportsbook`        | Calls Hub88 for a launch URL; returns `{connected, url, practice}`                                 |

The `deposit` and `withdraw` routes have no payment gateway integration yet — they call the Supabase RPC directly, effectively giving test money.

---

## 6. Hub88 integration (`src/lib/hub88.server.ts`)

Hub88 is callit's sportsbook provider. The integration is intentionally minimal and practice-mode only.

### Configuration (`hub88Config()`)

Reads four environment variables:

- `HUB88_OPERATOR_ID` — numeric operator ID
- `HUB88_PRIVATE_KEY` — RSA private key (PKCS#1 or PKCS#8 PEM)
- `HUB88_API_URL` — optional override; defaults to `https://api.server1.ih.testenv.io` (Hub88 staging)
- `HUB88_SPORTSBOOK_GAME_CODE` — optional; if unset, the first enabled game in the "Sportsbook" category is used

Returns `null` if keys are missing, allowing graceful degradation (`connected: false` in the API response).

### Signing (`signBody`, `privateKeyToPkcs8`)

- Every request body is JSON-serialized once with `operator_id` appended.
- The exact bytes are signed with RSA-SHA256 using Web Crypto API (`RSASSA-PKCS1-v1_5`).
- The base64 signature goes in `X-Hub88-Signature` header.
- `privateKeyToPkcs8` handles both PKCS#1 (`BEGIN RSA PRIVATE KEY`) and PKCS#8 (`BEGIN PRIVATE KEY`) PEM formats by converting PKCS#1 to PKCS#8 DER in-process (Web Crypto requires PKCS#8).

### Calls made

1. `POST /operator/generic/v2/game/list` — lists the operator's games to find the sportsbook game code (if `HUB88_SPORTSBOOK_GAME_CODE` is unset).
2. `POST /operator/generic/v2/game/url` — gets a launch URL in DEMO mode: currency `XXX`, no user/token, no wallet callbacks.

### Current state

Only `practiceSportsbookUrl` is called. The practice mode uses fake currency (`XXX`) and never touches a player's wallet. The roadmap shows connecting Hub88 to the callit wallet as a pending item blocked on a live operator credential check.

---

## 7. Expo phone app

### Screens (`expo/app/`)

| File             | Route        | What it shows                                                                                                                 |
| ---------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `sign-in.tsx`    | `/sign-in`   | Email/password sign-in and account creation; maps Supabase error messages to plain English                                    |
| `index.tsx`      | `/` (root)   | Sportsbook screen: calls `openSportsbook()`, renders a skeleton while loading, then embeds the Hub88 URL in `SportsbookFrame` |
| `account.tsx`    | `/account`   | Shows signed-in email and a sign-out button                                                                                   |
| `+not-found.tsx` | 404 fallback | Not inspected; standard Expo Router not-found screen                                                                          |

There are only three real screens. All the quiz, session, wallet, leaderboard and market API endpoints exist on the server but have **no phone screens yet**.

### Navigation (`expo/app/_layout.tsx`)

- Root layout wraps everything in `GestureHandlerRootView` → `SafeAreaProvider` → error/preview guards → `ThemeProvider` → `Stack`.
- Declared Stack screens: `index` (title "Sportsbook") and `account` (title "Account"). No tab bar.
- Color scheme is forced dark on both appearances (`userInterfaceStyle: "dark"` in `app.json`; both `light` and `dark` palette entries in `theme.ts` are identical dark values).

### `SportsbookFrame` component

Referenced in `expo/app/index.tsx` as `@/components/sportsbook-frame` but the directory `expo/components/sportsbook-frame/` does not exist on disk. This is a **broken import** — the sportsbook screen will fail to render at runtime (see §10).

### Theming (`expo/lib/theme.ts`)

- Palette name: "callit: a floodlit pitch at night". Black ground (`#05070b`), yellow primary (`#eef20a`), dark card (`#10141b`).
- Both light and dark palettes are identical, so appearance switching has no effect on colours.
- NativeWind's `colorScheme` store is seeded from `app.json`'s `userInterfaceStyle` on web; native handles it via `app.json`.
- Navigation themes follow the same palette.

### Auth flow (`expo/lib/supabase-auth.ts`)

1. `supabase.auth.getSession()` on mount to restore existing session from Secure Store.
2. `supabase.auth.onAuthStateChange` subscription for reactive updates.
3. `signIn` / `signUp` / `signOut` are thin wrappers over `supabase.auth.*`.
4. `getAccessToken()` reads the current session's JWT and is passed to `setTokenProvider()` in `api.gen.ts`, so every generated API call automatically attaches the Bearer token.

### API client (`expo/lib/api.gen.ts`, `expo/lib/lovable-api.ts`)

- `lovable-api.ts` is the HTTP layer: sets `API-Version`, `App-Version`, `App-Platform`, `App-Env` headers; handles HTTP 426 (update required) app-wide.
- `api.gen.ts` is generated; exports one typed function per server operation. Enum values unknown to this build are coerced to `"__unknown__"` via `_knownEnums`.
- Backend URL comes from `EXPO_PUBLIC_API_URL` environment variable.

### Component library (`expo/components/`)

Extensive: `ui/` has Button, Card, Input, Text, Toast, GlassSurface, GlassButton, FlipCard, SwipeDeck, RollingNumber, etc. `native/` has platform-specific components (Stepper, Toggle, MenuButton, HeaderActions, AnchoredMenu, etc.). Most are unused by the three current screens — they were scaffolded in advance.

---

## 8. Auth flow end-to-end

```
Phone sign-in screen
  → supabase.auth.signInWithPassword(email, password)
  ← Supabase issues JWT (access_token) + refresh_token
  → expo-secure-store persists session

Phone API call (e.g. openSportsbook())
  → Authorization: Bearer <JWT>
  → POST /api/public/sportsbook

Web backend: api-auth.server.ts
  → authenticateApiRequest(request, operation.public)
  → verifies JWT with Supabase, returns userId

Handler runs with userId confirmed
  → Supabase client created with user's token (RLS applies)
  → hub88Config() reads env vars
  → Hub88 call signed with private key
  ← Launch URL returned to phone
```

The first time `get_me` is called (or any RPC that calls `ensure_account_for`), a `profiles` row and a `wallets` row are auto-created. If the email is in `staff_emails`, a `user_roles` row is inserted too.

---

## 9. Roadmap status

From `roadmap.md`:

### Done ✅

- Phone app with sign-in, account screen, sportsbook screen
- Server-side Hub88 request signing; sportsbook opens in practice mode

### Pending (in order) ⏳

- **Live Hub88 check** — blocked on `HUB88_OPERATOR_ID` and `HUB88_PRIVATE_KEY` being saved as secrets
- **Bet settlement against callit wallet** — after the practice-mode check passes
- **My bets** — history of bets and results (after wallet integration)
- **Sharper logo** — blocked on a 1024px+ logo file (current mark is a 32px favicon, upscaled)
- **Home: quiz calls by topic** — stake, answer against clock, instant result
- **Group sessions** — create, join by code / QR / email invite, play, winner takes pot
- **Leaderboard for calls**
- **Profile and wallet** — with test money (add/withdraw)
- **Future-event questions** — on home screen, settled when result known
- **Staff screen** — add future-event questions and enter results
- **Crypto funding/withdrawals** — later build, on request

The backend API for items 5–10 is fully implemented (quiz calls, group sessions, leaderboard, wallet, markets, staff operations all have routes and database functions). What is missing is native phone screens for all of them.

---

## 10. Code quality, missing pieces, and open risks

### Critical issue: broken `SportsbookFrame` import

`expo/app/index.tsx` imports `SportsbookFrame` from `@/components/sportsbook-frame`, but `expo/components/sportsbook-frame/` does not exist. The directory was likely deleted or never committed. This means the main screen of the app — the sportsbook — cannot compile or run. **This needs to be fixed before the app is usable.**

### Missing Hub88 secrets

`hub88Config()` returns `null` when `HUB88_OPERATOR_ID` or `HUB88_PRIVATE_KEY` are absent. The sportsbook route handles this gracefully (`connected: false`), but until the secrets are set, the sportsbook just shows a "not connected" message.

### Practice-mode only

The Hub88 integration currently calls `practiceSportsbookUrl` unconditionally, with currency `XXX` and no user identity sent to Hub88. No user wallet is linked to Hub88; bets placed in the sportsbook are Hub88's own demo money, completely disconnected from callit's wallet. The roadmap marks this as pending.

### Deposit/withdraw is not gated

`wallet.deposit.ts` and `wallet.withdraw.ts` call Supabase RPCs that just move numbers in the database. There is no payment gateway (Paystack, Flutterwave, etc.). Any signed-in user can POST a deposit of up to ₦1,000,000 to their own account. This is intentionally test money for now, but it is a production risk if the app goes live without integrating a real payment provider.

### Staff_emails seeded in migration

`callitdapp@gmail.com` is hard-coded in `0002_callit_staff_emails.sql`. Anyone who registers with that email gets the `staff` role. This is a simple but fragile approach — a migration is not a good place to manage an allow-list that may need to change.

### No real-time / polling

Group sessions use a polling model: `getSession` triggers `session_tick` on every read, which auto-advances timed-out questions. There is no WebSocket or Supabase Realtime subscription. Players need to poll to see other players' answers or session state changes. This is functional but will feel laggy in a live session.

### Question generation is on the hot path

When `startRound` is called and the player has exhausted all questions on a topic, the server calls the AI gateway synchronously to generate 8 new questions before answering the API call. This can take several seconds and will time out under load. A background question-prefill queue would improve reliability.

### No app store screens

The app has 3 screens. The API supports quiz calls, group sessions, wallet, markets, leaderboard, and profile updates — none of which are reachable from the phone UI yet.

### `drizzle/schema.ts` is blank

The file has only the comment `// auto-generated and intentionally left blank, do not edit`. Drizzle schema types are not generated for TypeScript use; the app relies entirely on Supabase's generated types (`src/integrations/supabase/types.ts`) for database type safety.

### `isStaff` missing from initial `get_me`

Migration 0000's `get_me` does not include `isStaff`. Migration 0001 adds it via `CREATE OR REPLACE FUNCTION`. The API schema (`src/lib/api-schemas/game.ts`) includes `isStaff: z.boolean()`, which would have failed until migration 0001 was applied. This is correct now but illustrates the migration-dependent schema coupling.

### Version check API is CORS-open

`version.ts` returns `Access-Control-Allow-Origin: *`. This is intentional (the phone's Quick view preview connects from a different origin) but means the version endpoint can be probed from any origin.

---

## Conclusions and recommendations

1. **Fix `SportsbookFrame` immediately.** Create or restore `expo/components/sportsbook-frame/index.tsx` (a `react-native-webview` wrapper). This is blocking the app from rendering at all.

2. **Save Hub88 credentials.** Once `HUB88_OPERATOR_ID` and `HUB88_PRIVATE_KEY` are in Lovable Secrets, the first live check can proceed.

3. **Add a payment gateway before going live.** The current deposit route adds test money with no real transaction. Integrate Paystack or Flutterwave before accepting real money.

4. **Build the missing phone screens.** The backend is well ahead of the frontend. Priority order per roadmap: quiz calls → wallet/profile → group sessions → leaderboard → markets → staff screen.

5. **Move staff email management out of migrations.** Use a Lovable-managed table edit or a Supabase dashboard row edit instead of a SQL migration, so the allow-list can be updated without a schema change.

6. **Add question prefetching.** Generate questions in a background job keyed by topic rather than on the first user request that exhausts the pool, to avoid blocking API calls.

7. **Consider Supabase Realtime for group sessions.** The current polling approach works but will degrade under real concurrent play. Supabase Realtime channels on the `session_players` table would remove the latency.
