# Roadmap

- [x] callit phone app with sign-in, account screen and the sportsbook screen
- [x] SportsbookFrame component restored; sportsbook gated behind FEATURE_SPORTSBOOK feature flag
- [x] Server side that signs requests to Hub88 and opens the sportsbook in practice mode
- [ ] First live check of the sportsbook against Hub88's test environment (waits on HUB88_OPERATOR_ID and HUB88_PRIVATE_KEY being saved)
- [ ] Sportsbook bets settled against the callit wallet through Hub88 (after the practice-mode check passes)
- [ ] My bets: history of bets and results (after the wallet)
- [x] Sharper logo (waits on a logo file of 1024px or larger; the app now uses the uploaded 32px favicon, enlarged)
- [x] Database-driven feature flags; staff admin web UI at /admin
- [x] "Get the app" install banner on web (once per session, links to APK and App Store)
- [ ] Home: quiz calls by topic (stake, answer against the clock, instant result)
- [ ] Group sessions: create, join by code, QR or email invite, play, winner takes the pot
- [ ] Leaderboard for calls
- [ ] Profile and wallet with test money (add funds, withdraw)
- [ ] Future-event questions on the home screen, settled when the result is known
- [ ] Staff screen to add future-event questions and enter results
- [ ] Crypto funding and withdrawals (a later build, when the user asks)
