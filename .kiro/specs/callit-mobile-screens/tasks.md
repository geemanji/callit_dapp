# Implementation Plan: callit Mobile Screens

## Overview

Replace the five "Coming soon" placeholder tab screens with working implementations that call the existing `api.gen.ts` backend client. Work is entirely in the Expo mobile layer — no backend changes required.

## Tasks

- [x] 1. Create TopicChips shared component
  - [x] 1.1 Create `expo/components/TopicChips.tsx` — ten pill chips, single-select and multi-select modes
        _Requirements: 1.1, 3.3, 5.4_

- [x] 2. Create StakeSelector shared component
  - [x] 2.1 Create `expo/components/StakeSelector.tsx` — four preset stake buttons ($0.10/$0.25/$0.50/$1.00)
        _Requirements: 1.2, 3.3_

- [x] 3. Create QuestionView and RoundResult shared components
  - [x] 3.1 Create `expo/components/QuestionView.tsx` — question text, four option buttons, animated countdown ring; calls `onAnswer(null)` at zero
        _Requirements: 1.3, 1.4, 1.5, 1.6, 3.8_
  - [x] 3.2 Create `expo/components/RoundResult.tsx` — correct/incorrect result card with correct answer, payout, and "Call again" button
        _Requirements: 1.5, 1.6, 1.8_
  - [x] 3.3 Write unit test for `QuestionView` countdown timer: assert `onAnswer(null)` fires exactly once after `N` ticks and not before
        _Requirements: 1.6_

- [~] 4. Create Market shared components
  - [ ] 4.1 Create `expo/components/MarketCard.tsx` — compact list item: question, topic chip, closes date, pool size, status badge
        _Requirements: 6.2, 6.5_
  - [ ] 4.2 Create `expo/components/MarketStakeSheet.tsx` — bottom sheet with option rows, pool sizes, cent input, confirm button, inline error
        _Requirements: 6.3, 6.4, 6.6_

- [~] 5. Create Session shared components
  - [ ] 5.1 Create `expo/components/SessionLobby.tsx` — session code, player list, invite-by-email input that calls `inviteToSession`, Start button (creator only, calls `startSession`), Leave button (calls `leaveSession` with cancel warning for creator)
        _Requirements: 3.6, 3.7, 3.10_
  - [ ] 5.2 Create `expo/components/SessionQuestion.tsx` — reuses `QuestionView`; calls `answerSessionQuestion` on answer or timeout; polls `getSession` to advance question index
        _Requirements: 3.8_
  - [ ] 5.3 Create `expo/components/SessionFinished.tsx` — ranked player list with payouts and "Back to sessions" button
        _Requirements: 3.9_

- [~] 6. Implement Quiz Calls screen
  - [ ] 6.1 Replace stub with `TopicChips` and `StakeSelector` plus a "Make your call" button that calls `startRound`
        _Requirements: 1.1, 1.2, 1.3_
  - [ ] 6.2 On `startRound` success, transition to `QuestionView`; on answer or timeout call `answerRound` and transition to `RoundResult`
        _Requirements: 1.3, 1.5, 1.6_
  - [ ] 6.3 On `startRound` error, display inline error message and re-enable the "Make your call" button
        _Requirements: 1.7_
  - [ ] 6.4 After round settles, update WalletBadge using `balanceCents` from `answerRound` response
        _Requirements: 1.9_
  - [ ] 6.5 Add Markets section below quiz calls: fetch `listMarkets`, render `MarketCard` list; tap opens `MarketStakeSheet`; confirm calls `stakeOnMarket` and updates balance and pool figures
        _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [ ] 7. Implement Wallet tab screen
  - [ ] 7.1 Replace stub with balance card and transactions list by calling `getWallet` on mount
        _Requirements: 2.1, 2.2_
  - [ ] 7.2 Add "My Calls" section calling `listRounds`; show topic, stake, status badge (correct/incorrect/open), and payout per row
        _Requirements: 2.3_
  - [ ] 7.3 Add pull-to-refresh that re-fetches `getWallet` and `listRounds` concurrently
        _Requirements: 2.4_
  - [ ] 7.4 Show inline error per section on failure; retain stale data
        _Requirements: 2.5_
  - [ ] 7.5 Add "Add Funds" and "Withdraw" buttons that navigate to `app/wallet.tsx`
        _Requirements: 2.6_

- [ ] 8. Implement Group Sessions screen
  - [ ] 8.1 Replace stub with sessions list and invites list by calling `listSessions` on mount
        _Requirements: 3.2_
  - [ ] 8.2 Add "Create session" and "Join session" entry-point buttons
        _Requirements: 3.1_
  - [ ] 8.3 Implement create-session sheet with `TopicChips`, `StakeSelector`, and funding toggle; call `createSession` on confirm; show inline error on failure
        _Requirements: 3.3, 3.11_
  - [ ] 8.4 Implement join-session sheet with code input; call `joinSession` on submit; show inline error on failure
        _Requirements: 3.4, 3.11_
  - [ ] 8.5 Allow tapping an invite to call `previewSession` then `joinSession`
        _Requirements: 3.5_
  - [ ] 8.6 Wire session navigation: list to `SessionLobby` to `SessionQuestion` to `SessionFinished`, driven by `session.status`
        _Requirements: 3.6, 3.7, 3.8, 3.9_

- [ ] 9. Implement Leaderboard screen
  - [ ] 9.1 Replace stub with weekly/all-time toggle and leaderboard list by calling `getLeaderboard`
        _Requirements: 4.1, 4.2_
  - [ ] 9.2 Highlight the row where `entry.isMe` is true
        _Requirements: 4.3_
  - [ ] 9.3 On period toggle call `getLeaderboard` with the new period and replace the list
        _Requirements: 4.4_
  - [ ] 9.4 Show loading skeleton while fetching and an error state with retry button on failure
        _Requirements: 4.5, 4.6_

- [ ] 10. Implement Account screen
  - [ ] 10.1 Call `getMe` on mount and display display name, email, and favourite topic chips
        _Requirements: 5.1_
  - [ ] 10.2 Display stats card: games played, correct answers, total winnings
        _Requirements: 5.2_
  - [ ] 10.3 Inline edit for display name: show text input on "Edit" tap, call `updateProfile` on save, revert on error
        _Requirements: 5.3, 5.5_
  - [ ] 10.4 Render `TopicChips` in multiSelect mode; on chip toggle call `updateProfile` with updated topics, revert on error
        _Requirements: 5.4, 5.5_
  - [ ] 10.5 Keep existing sign-out button, ensuring it navigates to `/sign-in` after `signOut`
        _Requirements: 5.6_

- [ ] 11. Update web app meta tags
  - [ ] 11.1 Edit `src/routes/__root.tsx` `head()` to set title to `CALLIT — Call it before it happens`, description to `Pick your topics, back live prediction tickets and build a streak on skill.`, and matching `og:title` / `og:description`
        _Requirements: 7.1, 7.2, 7.3_
  - [ ] 11.2 Add `og:type`, `twitter:card`, `mobile-web-app-capable`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, and `apple-mobile-web-app-title` meta tags to `__root.tsx`
        _Requirements: 7.4, 7.5, 7.6_
  - [ ] 11.3 Add `rel="manifest"` link to `/manifest.webmanifest` and `rel="apple-touch-icon"` link to `/logo.png` in the `links` array in `__root.tsx`
        _Requirements: 7.7_

## Notes

- Staff "Manage" link on the markets section (Requirement 6.7) is deferred; staff access the web admin at `/admin`.
- The session live-play flow polls `getSession`; real-time updates via Supabase Realtime are a future enhancement.
- All screens must redirect to `/sign-in` when `session` is null, matching the existing pattern.
- The existing full wallet screen at `app/wallet.tsx` (deposit/withdraw) is already implemented; tasks 7.1–7.5 only address the tab stub.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "11.1", "11.2", "11.3"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["3.1", "3.2", "3.3"] },
    { "id": 3, "tasks": ["4.1", "4.2"] },
    { "id": 4, "tasks": ["5.1", "5.2", "5.3"] },
    {
      "id": 5,
      "tasks": [
        "6.1",
        "6.2",
        "6.3",
        "6.4",
        "6.5",
        "7.1",
        "7.2",
        "7.3",
        "7.4",
        "7.5",
        "8.1",
        "8.2",
        "8.3",
        "8.4",
        "8.5",
        "8.6",
        "9.1",
        "9.2",
        "9.3",
        "9.4",
        "10.1",
        "10.2",
        "10.3",
        "10.4",
        "10.5"
      ]
    }
  ]
}
```
