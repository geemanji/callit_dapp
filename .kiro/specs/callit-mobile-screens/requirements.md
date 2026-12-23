# Requirements Document

## Introduction

The callit mobile app (Expo, React Native) has five bottom-tab screens. The backend API is fully implemented and exposed through the generated `expo/lib/api.gen.ts` client. All five tabs are currently "Coming soon" placeholders (or bare stubs). This feature replaces every stub with a working implementation that calls the existing API, displays data, and lets players act.

The app is a **prediction gaming platform** — players make calls on outcomes, back prediction tickets, and compete on accuracy and skill. The sportsbook (Hub88) is a secondary feature gated behind a feature flag. Language throughout the app must reflect this: use "call", "ticket", "prediction",  and "back" rather than "bet".

The screens in scope are:

1. **Home / Quiz Calls** (`calls.tsx`) — start a quiz call, answer against the clock, see the result.
2. **Wallet** tab (`(tabs)/wallet.tsx`) — shows balance and transaction history; delegates to the existing full wallet screen at `app/wallet.tsx` for deposit/withdraw; also exposes a **My Calls** history via `listRounds`.
3. **Group Sessions / Multiplayer** (`multiplayer.tsx`) — create, join, and play group sessions.
4. **Leaderboard** (`leaderboard.tsx`) — weekly and all-time rankings.
5. **Account** (`account.tsx`) — full profile with display name, favourite topics, stats, and sign-out.

Future-event **Markets** (prediction markets) surface on the Home tab as a secondary section below quiz calls, using `listMarkets` and `stakeOnMarket`. Staff market management (`createMarket`, `settleMarket`) is already accessible through the web admin and is out of scope here.

## Glossary

| Term            | Definition                                                                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Quiz Call**   | A solo, single-question prediction. The player picks a topic and stake, receives one timed question, and wins a multiplied payout on a correct answer. API: `startRound` / `answerRound`. |
| **Round**       | The server record of one Quiz Call. `status` is `open`, `won`, or `lost`.                                                                                                                 |
| **Ticket**      | The in-app representation of a completed Quiz Call or market prediction, shown in call history.                                                                                           |
| **Call**        | The act of picking an answer or outcome. "Make a call", "back a ticket", "lock in a prediction" are all equivalent in-app phrases.                                                        |
| **Session**     | A group quiz where 2–8 players compete on the same questions and the winner takes the pot.                                                                                                |
| **Lobby**       | The waiting state of a Session before the creator starts it (`status: "lobby"`).                                                                                                          |
| **Market**      | A future-event question. Players back an outcome with a stake; staff settle the result later.                                                                                             |
| **Wallet**      | The player's on-platform balance in test money (cents).                                                                                                                                   |
| **WalletBadge** | Existing component `components/WalletBadge.tsx` showing the balance in the header.                                                                                                        |
| **Topic**       | One of: `football`, `basketball`, `music`, `movies`, `science`, `history`, `geography`, `tech`, `crypto`, `general`.                                                                      |
| **App**         | The Expo React Native application in `expo/`.                                                                                                                                             |
| **API Client**  | Generated TypeScript functions in `expo/lib/api.gen.ts`.                                                                                                                                  |
| **Accuracy**    | The player's ratio of correct calls to total settled calls, expressed as a percentage.                                                                                                    |
| **Streak**      | The player's current run of consecutive correct calls without an incorrect one.                                                                                                           |

## Requirements

### Requirement 1: Quiz Calls Screen

**User Story:** As a player I want to pick a topic and stake, answer one timed question, and immediately see whether my call was correct so I can play again.

#### Acceptance Criteria

1.1 THE App SHALL display a topic picker on the Calls screen showing all ten topics as selectable chips.

1.2 THE App SHALL display a stake selector showing at least four preset amounts (e.g. 10 ¢, 25 ¢, 50 ¢, $1).

1.3 WHEN the player taps "Make your call", THE App SHALL call `startRound` with the selected topic and stake, then display the returned question text, answer options, and a countdown timer equal to `seconds`.

1.4 WHILE a round is live, THE App SHALL decrement the countdown every second and visually indicate urgency when fewer than five seconds remain.

1.5 WHEN the player selects an answer option, THE App SHALL immediately freeze the timer, call `answerRound` with the chosen index, and display a result card showing whether the call was correct, the right answer, and the payout.

1.6 WHEN the countdown reaches zero before the player answers, THE App SHALL call `answerRound` with `pickedIndex: null` and display a "Time's up — call missed" result card.

1.7 IF `startRound` returns an error, THEN THE App SHALL display an inline error message and re-enable the "Make your call" button.

1.8 WHEN a result is shown, THE App SHALL display a "Call again" button that resets the screen to the topic/stake picker.

1.9 THE App SHALL update the WalletBadge balance after a round settles using the `balanceCents` returned by `answerRound`.

### Requirement 2: Wallet Tab

**User Story:** As a player I want to see my balance and recent transactions from the tab bar so I can track my funds without navigating away.

#### Acceptance Criteria

2.1 THE App SHALL display the player's current balance prominently on the Wallet tab.

2.2 THE App SHALL display the player's ten most recent transactions, each showing kind, amount (green for credit, red for debit), and date.

2.3 THE App SHALL display a "My Calls" section below the balance listing the player's latest rounds via `listRounds`, each showing topic, stake, status badge (correct/incorrect/open), and payout.

2.4 WHEN the player pulls to refresh, THE App SHALL re-fetch both `getWallet` and `listRounds` concurrently and update all displayed data.

2.5 IF either `getWallet` or `listRounds` fails, THEN THE App SHALL show a non-blocking inline error below the affected section and retain previously loaded data.

2.6 THE App SHALL display Add Funds and Withdraw buttons that navigate to the existing `app/wallet.tsx` full screen for those operations.

### Requirement 3: Group Sessions Screen

**User Story:** As a player I want to create or join a group session, wait for others in the lobby, and compete together so the winner takes the pot.

#### Acceptance Criteria

3.1 THE App SHALL display two entry points on the Multiplayer screen: "Create session" and "Join session".

3.2 THE App SHALL display the player's active sessions and pending invites fetched via `listSessions`, each showing topic, stake, funding mode, player count, and status.

3.3 WHEN the player taps "Create session", THE App SHALL present a sheet with topic picker, stake selector, and a funding toggle ("Creator pays" vs "Each player pays"), then call `createSession` on confirm.

3.4 WHEN the player taps "Join session", THE App SHALL present a code-entry input and call `joinSession`, then navigate to the lobby on success.

3.5 WHEN a session invite is shown, THE App SHALL allow the player to tap it to preview via `previewSession` then join.

3.6 WHEN the player is in a Lobby, THE App SHALL display the session code, the player list, an invite-by-email button, and (for the creator) a "Start" button that calls `startSession`.

3.7 WHEN the creator taps "Start", THE App SHALL call `startSession` and transition all players to the live question flow.

3.8 WHILE a session is live, THE App SHALL display the current question, options, seconds-left timer, and score for each player via `getSession`, then call `answerSessionQuestion` on option tap or timer expiry.

3.9 WHEN a session finishes, THE App SHALL display the final scores, each player's payout, and a "Back to sessions" button.

3.10 IF the player is the creator and taps "Leave", THEN THE App SHALL call `leaveSession` and warn that this cancels the session for everyone.

3.11 IF `createSession` or `joinSession` returns an error, THEN THE App SHALL display the error message inline and not dismiss the sheet.

### Requirement 4: Leaderboard Screen

**User Story:** As a player I want to see who is leading across all players so I know where I rank.

#### Acceptance Criteria

4.1 THE App SHALL display a weekly and all-time leaderboard tab on the Leaderboard screen, defaulting to weekly.

4.2 THE App SHALL call `getLeaderboard` with the selected period and display each entry's rank, display name, total winnings, correct calls, and games played.

4.3 THE App SHALL visually distinguish the row where `isMe` is true (e.g. highlighted background or bold text).

4.4 WHEN the player switches periods, THE App SHALL call `getLeaderboard` with the new period and replace the list.

4.5 IF `getLeaderboard` fails, THEN THE App SHALL display a retry button and an error message.

4.6 THE App SHALL show a loading skeleton while data is being fetched.

### Requirement 5: Account Screen

**User Story:** As a player I want to view and edit my profile, see my overall stats, and sign out.

#### Acceptance Criteria

5.1 THE App SHALL call `getMe` on mount and display the player's display name, email, and favourite topics.

5.2 THE App SHALL display the player's lifetime stats: calls played, accuracy percentage, and total winnings from `getMe`.

5.3 WHEN the player taps "Edit" next to their display name, THE App SHALL show an inline text input, and on save call `updateProfile` with the new name.

5.4 WHEN the player taps a topic chip to toggle it, THE App SHALL call `updateProfile` with the updated topics array.

5.5 IF `updateProfile` returns an error, THEN THE App SHALL display the error inline and revert the displayed value to its pre-edit state.

5.6 WHEN the player taps "Sign out", THE App SHALL call `signOut` and navigate to `/sign-in`.

### Requirement 6: Markets / Future-Event Predictions

**User Story:** As a player I want to back my prediction on the outcome of real-world events so I can win if I called it right.

#### Acceptance Criteria

6.1 THE App SHALL display open markets fetched via `listMarkets` as a scrollable section on the Home screen below the Quiz Calls section, labelled "Live predictions".

6.2 EACH market card SHALL show the question text, topic, closing date, and pool size.

6.3 WHEN the player taps a market, THE App SHALL display its option breakdown with pool sizes and the player's existing stake (if any), plus a stake input and "Back this call" button.

6.4 WHEN the player confirms a stake, THE App SHALL call `stakeOnMarket` and update the displayed balance and pool figures.

6.5 WHEN a market's `status` is `settled`, THE App SHALL display the winning outcome and the player's payout.

6.6 IF `stakeOnMarket` returns an error, THEN THE App SHALL display the error message in the prediction sheet and not deduct the balance.

6.7 WHERE the player is staff (`isMe` from `getMe`), THE App SHALL display a "Manage" link that navigates to the web admin for market management.

### Requirement 7: Web App Meta Tags

**User Story:** As a user finding callit through search or social share, I want to see accurate, prediction-focused descriptions so I understand what the app is before I open it.

#### Acceptance Criteria

7.1 THE App SHALL set the root `<title>` to `CALLIT — Call it before it happens`.

7.2 THE App SHALL set the root `description` meta to `Pick your topics, back live prediction tickets and build a streak on skill.`

7.3 THE App SHALL set `og:title` to `CALLIT — Call it before it happens` and `og:description` to match the description meta.

7.4 THE App SHALL set `og:type` to `website`.

7.5 THE App SHALL set `twitter:card` to `summary_large_image`.

7.6 THE App SHALL set `mobile-web-app-capable`, `apple-mobile-web-app-capable` to `yes`, `apple-mobile-web-app-status-bar-style` to `black`, and `apple-mobile-web-app-title` to `CALLIT`.

7.7 THE App SHALL include a web app manifest link (`/manifest.webmanifest`) and an `apple-touch-icon` link (`/logo.png`) in the root `<head>`.
