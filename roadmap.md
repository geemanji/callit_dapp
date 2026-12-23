# Roadmap

## Infrastructure and Backend

- [x] callit phone app with sign-in, account screen and the sportsbook screen
- [x] SportsbookFrame component restored; sportsbook gated behind FEATURE_SPORTSBOOK feature flag
- [x] Server side that signs requests to Hub88 and opens the sportsbook in practice mode
- [x] Database-driven feature flags; staff admin web UI at /admin
- [x] Bottom tab navigation (Home/Calls/Wallet/Leaderboard/Account)
- [x] Logo and favicon unified across web and mobile
- [x] Password visibility toggle on all auth inputs (mobile + web admin)
- [x] Require an 18+ declaration and acceptance of versioned terms at registration, with terms available from Account
- [x] GitHub Actions workflow: gen-api contract check on PR to main
- [x] Sharper logo (waits on a logo file of 1024px or larger; the app now uses the uploaded 32px favicon, enlarged)
- [x] "Get the app" install banner on web (once per session, links to APK and App Store)

## Mobile Screens (spec: callit-mobile-screens)

- [x] Quiz Calls screen: topic picker, stake selector, timed question, instant call result
- [x] My Calls: history of prediction tickets with topic, stake, status and payout (part of Wallet tab)
- [x] Wallet tab: balance, transaction history, add funds and withdraw navigation
- [x] Group sessions: create, join by code or invite, lobby, live play, winner takes the pot
- [x] Leaderboard: weekly and all-time rankings with personal row highlighted
- [x] Profile: display name and favourite topics editable, accuracy and stats shown
- [x] Live predictions (markets) on the Home screen: back an outcome, see settled results
- [x] Web app meta tags: prediction-focused title, description, OG and PWA tags (from MVP)

## Sportsbook Integration

- [ ] First live check of the sportsbook against Hub88's test environment (waits on HUB88_OPERATOR_ID and HUB88_PRIVATE_KEY being saved)
- [ ] Sportsbook bets settled against the callit wallet through Hub88 (after the practice-mode check passes)

## Staff Tools

- [x] Staff screen to add future-event questions and enter results on the web admin page
- [x] TanStack player routes for sign-in, registration, terms, home, calls, multiplayer, wallet, transactions, leaderboard and account
- [x] Keep the Expo install prompt off authentication screens

## Later Builds

- [x] Asset selection, precision-safe amounts and separate TanStack queries for supported wallets
- [ ] Provision asset wallets, isolated game ledgers and transactional stake and payout operations in Lovable (see ASSET_WALLETS.md)
- [ ] Connect the Expo player screens to the new asset catalog and game operations

- [ ] Crypto funding and withdrawals (when the user asks)
