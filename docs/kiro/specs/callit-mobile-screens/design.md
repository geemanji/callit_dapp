# Design Document — callit Mobile Screens

## Overview

This document covers the implementation of four "Coming soon" tab screens, an enhancement to the Account screen, and web app meta tags for the callit prediction gaming platform. All backend logic is already in place: `expo/lib/api.gen.ts` exposes every API call needed. The work is entirely in the mobile UI layer plus one web file (`src/routes/__root.tsx`).

**Key decisions:**

- callit is a prediction gaming platform. UI copy uses "call", "ticket", "prediction", "back", "accuracy", and "streak". Words like "bet" are avoided throughout.
- Each screen is a pure consumer of `api.gen.ts` — no new backend routes.
- Local state management only (no global state store); each screen fetches on mount and on pull-to-refresh.
- Shared UI primitives from `components/ui/` (`Button`, `Text`, `Input`, `Card`) are used throughout. New small components are added in `components/` as needed.
- All monetary values use `lib/money.ts` `formatCents`.
- The dark palette is defined in `lib/theme.ts` / `global.css`; no new colors are introduced.
- Feature-flag gating: the sportsbook is already gated; the new screens are always visible (the APIs are unblocked).
- Meta tag copy is taken from the callit MVP (`callit-mvp/src/routes/__root.tsx` and `index.tsx`) which established the brand voice.

## Architecture

```mermaid
graph TD
    subgraph "Tab Screens (expo/app/(tabs)/)"
        C[calls.tsx] --> AR[api.gen: startRound / answerRound / listRounds / listMarkets / stakeOnMarket]
        W[wallet.tsx] --> AW[api.gen: getWallet / listRounds]
        M[multiplayer.tsx] --> AS[api.gen: listSessions / createSession / joinSession / previewSession / getSession / answerSessionQuestion / leaveSession / inviteToSession / startSession]
        L[leaderboard.tsx] --> AL[api.gen: getLeaderboard]
        AC[account.tsx] --> AM[api.gen: getMe / updateProfile]
    end

    subgraph "Reusable Components (expo/components/)"
        TC[TopicChips]
        SC[StakeSelector]
        QV[QuestionView]
        RR[RoundResult]
        SL[SessionLobby]
        SQ[SessionQuestion]
        SF[SessionFinished]
        MK[MarketCard]
        MKS[MarketStakeSheet]
    end

    C --> TC & SC & QV & RR & MK & MKS
    M --> TC & SC & SL & SQ & SF
```

## Components and Interfaces

### `components/TopicChips.tsx`

```typescript
interface TopicChipsProps {
  selected: string | null; // single-select mode (Quiz Calls, Sessions)
  onSelect: (topic: string) => void;
  multiSelect?: boolean; // Account screen topic preferences
  selectedTopics?: string[]; // used in multiSelect mode
  onToggle?: (topic: string) => void;
}
```

Renders ten pill chips in a wrapping row. Pressed state uses the primary colour. All ten topic values come from the `StartRoundInput` union in `api.gen.ts`.

### `components/StakeSelector.tsx`

```typescript
interface StakeSelectorProps {
  value: number; // cents
  onChange: (cents: number) => void;
  presets?: number[]; // defaults: [10, 25, 50, 100]
}
```

Row of preset buttons; tapping one highlights it and updates `value`.

### `components/QuestionView.tsx`

```typescript
interface QuestionViewProps {
  question: string;
  options: string[];
  secondsLeft: number;
  onAnswer: (index: number | null) => void;
}
```

Displays question text, four option buttons, and an animated ring countdown. When `secondsLeft` hits 0 the component calls `onAnswer(null)` and disables all buttons.

### `components/RoundResult.tsx`

```typescript
interface RoundResultProps {
  status: "won" | "lost";
  correctIndex: number;
  options: string[];
  pickedIndex: number | null;
  payoutCents: number;
  onPlayAgain: () => void;
}
```

Full-screen result card: green "Correct call!" or red "Wrong call", correct answer highlighted, payout line, "Call again" button.

### `components/SessionLobby.tsx` / `SessionQuestion.tsx` / `SessionFinished.tsx`

Handle the three phases of a session: waiting room, live question, final scoreboard. `SessionLobby` renders the code badge, player list, invite-by-email input, and conditional Start/Leave buttons. `SessionQuestion` reuses `QuestionView`. `SessionFinished` renders ranked player list with payouts.

### `components/MarketCard.tsx` / `MarketStakeSheet.tsx`

`MarketCard` is a compact list item. `MarketStakeSheet` is a bottom sheet (using `View` with absolute positioning or a simple modal) with option rows, pool sizes, a cent input, and a "Back this call" confirm button.

## Screen State Machines

### Calls Screen

```
idle → loading (startRound) → live (countdown) → settling (answerRound) → result
result → idle (Play again)
loading → error (API failure) → idle
```

### Multiplayer Screen

```
list → creating | joining
creating → lobby (createSession success)
joining → lobby (joinSession success)
lobby → live (startSession / creator starts)
live → finished (session.status = "finished")
finished → list
```

### Wallet Tab

```
loading → loaded | error
loaded → refreshing (pull-to-refresh) → loaded
```

## Data Models

All data models are derived from `api.gen.ts` interfaces. No new database tables or backend types are introduced.

Key types used by screens:

| Screen      | API calls                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Calls       | `StartRoundOutput`, `AnswerRoundOutput`, `ListRoundsOutput`, `ListMarketsOutput`, `StakeOnMarketOutput` |
| Wallet tab  | `GetWalletOutput`, `ListRoundsOutput`                                                                   |
| Multiplayer | `ListSessionsOutput`, `CreateSessionOutput`, `GetSessionOutput`, `AnswerSessionQuestionOutput`          |
| Leaderboard | `GetLeaderboardOutput`                                                                                  |
| Account     | `GetMeOutput`, `UpdateProfileOutput`                                                                    |

## Error Handling

- Every screen wraps API calls in `try/catch`. On failure, an inline error string replaces or appends to the relevant section. The `ApiError` exported from `lovable-api.ts` is used to extract the message.
- Destructive or money-moving actions (startRound, stakeOnMarket, createSession, joinSession) show the error in the action's UI context (bottom of a sheet or below the action button), never as a toast that could be missed.
- The WalletBadge is refreshed after any action that changes `balanceCents` by calling `getWallet` or using the `balanceCents` returned directly from the action response.

## Testing Strategy

These screens are UI-heavy with no algorithmic logic beyond the countdown timer. Property-based testing does not apply here. Suitable test strategies by layer:

- **Unit tests** (`expo/__tests__/`): countdown timer logic (fires `onAnswer(null)` at 0, decrements correctly), `formatCents` edge cases, topic chip toggle logic.
- **Component tests** (React Native Testing Library): `QuestionView` — verify timer reach-zero calls onAnswer; `RoundResult` — verify won/lost rendering branches; `TopicChips` — multi-select toggling.
- **Integration / E2E** (Detox or manual on-device): full quiz call flow; session lobby join → start → play → finish; leaderboard period switch; profile edit round-trip.

The countdown timer state machine is the only logic worth unit testing; a simple test asserts that after `seconds` ticks of a fake interval, `onAnswer(null)` is called exactly once.

## Web App Meta Tags

The root route `src/routes/__root.tsx` currently carries placeholder copy (`"callit: sports betting on your phone."`) which contradicts the brand. It is updated to match the meta structure established in the callit MVP.

**Target meta content** (derived from `callit-mvp/src/routes/__root.tsx` and `index.tsx`):

| Tag                                     | Value                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| `<title>`                               | `CALLIT — Call it before it happens`                                          |
| `name="description"`                    | `Pick your topics, back live prediction tickets and build a streak on skill.` |
| `og:title`                              | `CALLIT — Call it before it happens`                                          |
| `og:description`                        | `Pick your topics, back live prediction tickets and build a streak on skill.` |
| `og:type`                               | `website`                                                                     |
| `twitter:card`                          | `summary_large_image`                                                         |
| `mobile-web-app-capable`                | `yes`                                                                         |
| `apple-mobile-web-app-capable`          | `yes`                                                                         |
| `apple-mobile-web-app-status-bar-style` | `black`                                                                       |
| `apple-mobile-web-app-title`            | `CALLIT`                                                                      |
| `rel="manifest"`                        | `/manifest.webmanifest`                                                       |
| `rel="apple-touch-icon"`                | `/logo.png`                                                                   |

No new files are created; this is a targeted edit to the `head()` function in `__root.tsx`.

## Correctness Properties

### Property 1: Countdown fires onAnswer(null) exactly once at zero

Given a `QuestionView` mounted with `secondsLeft = N`, after exactly `N` one-second ticks of the interval, `onAnswer` is called with `null` exactly once and the timer does not tick further.

**Validates: Requirements 1.6**
