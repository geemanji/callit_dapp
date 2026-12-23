# Live prediction candidates · 23 December 2026

The [draft market file](market-candidates-2026-12-23.json) contains 28 proposals, including nine crypto markets. Each array element matches one staff create-market request. Row numbers below refer to the file order, starting at 1.

## Seed the markets

From `web/` with Node.js 24.2 or newer, preview the full list or a single topic. Preview runs offline, sorts by UTC cutoff and skips expired entries. It cannot check for duplicates already in Supabase.

```sh
bun run seed:markets
bun run seed:markets --topic crypto
```

After reviewing the events and settlement rules, configure `SUPABASE_URL`, `SUPABASE_PROJECT_ID` and `SUPABASE_SERVICE_ROLE_KEY` in `web/.env.local`. Keep this key on a trusted machine. Replace `STAFF_UUID` with your own staff account ID. Running the next command immediately opens the selected markets for NGN stakes. Omit `--topic crypto` to publish every eligible topic.

```sh
bun run seed:markets --topic crypto --staff-id STAFF_UUID --apply
```

The importer checks the staff role, skips questions already in the database regardless of case or repeated spaces, and inserts the remaining markets together. It never updates or reopens a market. Settlement is manual.

## Before opening a market

- Recheck the linked organiser's schedule, the outcome and the cutoff immediately before publishing. Skip expired, already decided, duplicated or rescheduled events. Check existing markets for the selected wallet.
- The proposal uses Lagos time (WAT, UTC+1). Each match closes 15 minutes before its published start. The admin form uses the operator's local time, so convert times if entering them outside WAT.
- Publish the applicable settlement terms to players before accepting stakes. The current API stores the question, choices and closing time. It has no dedicated field for source or cancellation rules.
- Use Admin → Markets to publish approved questions and settle them after the result is official. Save the result link and time. If no valid choice exists, void and refund. The database also refunds the pool if nobody backed the winning choice.

## Settlement references

| Rows | Source | Proposed rule |
| --- | --- | --- |
| 1–5 | [NBA Christmas schedule](https://www.nba.com/christmas/schedule) | Use the NBA final score including overtime. The two late US games fall on 26 December in Lagos. |
| 6–9, 12 | [Premier League fixtures](https://www.premierleague.com/en/news/4675097) | Use the official full-time result including stoppage time. The middle choice is a draw. |
| 10 | [NOAA global climate report](https://www.ncei.noaa.gov/news/global-climate-202611) | Use the first NOAA NCEI annual global land and ocean surface temperature ranking for January–December 2026. Use the published rank for a tie. The November outlook is background only. Void if the annual rank is missing on 28 February 2027 at 18:00 WAT. |
| 11 | [Statcounter Nigeria mobile browsers](https://gs.statcounter.com/browser-market-share/mobile/nigeria/en) | Select December 2026, monthly, Nigeria, mobile only. Record the displayed Chrome percentage at 12:00 WAT on 15 January 2027. Exactly 70.00% counts as Yes. Void if the snapshot cannot be verified. |
| 13 | [Coinbase Exchange candle specification](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles) | Use BTC-USD candles of 86,400 seconds beginning at 00:00 UTC on 30 and 31 December 2026. Compare the closing prices after both days finish. Equal or lower means No. Void if either candle is unavailable after 48 hours. |
| 14–15 | [Golden Globes nominations and timing](https://goldenglobes.com/articles/nominations-announced-for-84th-annual-golden-globes/) | Use the official winner in the named category. A named film sharing the prize counts as Yes. |
| 16–18 | [UEFA Champions League fixtures](https://www.uefa.com/uefachampionsleague/news/02a8-2174c9e9019d-f909a77bd77a-1000--202627-champions-league-all-the-league-phase-fixtures-and-results/) | Use the official league-phase result including stoppage time. January CET matches WAT. |
| 19 | [Recording Academy nominees](https://www.grammy.com/awards/categories/best-african-music-performance/2027/) and [ceremony date](https://www.grammy.com/news/2027-grammys-show-air-date-nominations-announced/) | Settle by winning recording. The fourth option includes both remaining nominees. If joint winners fall in different choices, void. |
| 20 | [CAF Group L standings and qualifying rules](https://www.cafonline.com/afcon/news/six-nations-book-totalenergies-caf-afcon-pamoja-2027-places-as-matchday-4-concludes/) and [qualifying window](https://www.cafonline.com/afcon/news/the-road-to-east-africa-mapped-out-the-qualifier-draw-for-the-totalenergies-caf-africa-cup-of-nations-pamoja-2027-concluded/) | Use CAF's final Group L qualification decision. Tanzania qualifies as co-host, so the highest-ranked other team takes the qualifying slot. Ignore subsequent replacement invitations. Void if unresolved by 30 April 2027 at 18:00 WAT. |

For individual matches, void if play starts before the cutoff, the fixture is abandoned or postponed to another local match date, or no official score is available within 48 hours of the scheduled start. For awards, void if the category is cancelled or no result is published within seven days of the scheduled ceremony.

## Crypto settlement rules

Use UTC days from midnight inclusive to the next midnight exclusive. For rows 21–28, void if the required source is unavailable or incomplete 48 hours after the observation period. Save the evidence used to settle each question. A strict increase excludes ties.

| Rows | Official source | Decision rule |
| --- | --- | --- |
| 21, 27 | [Coinbase Exchange candles](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles) | Compare the specified XLM-USD or ETH-USD daily closing prices using 86,400-second candles. A tie means No. |
| 22, 24 | [Stellar ledger fields](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/ledgers/object) | Use every mainnet ledger by `closed_at` for each day. Sum `successful_transaction_count` for row 22 and `operation_count` for row 24. Require continuous ledger sequences spanning both days. |
| 23 | [Horizon trade aggregations](https://developers.stellar.org/docs/data/apis/horizon/api-reference/list-trade-aggregations) and [Circle's USDC issuer](https://developers.circle.com/stablecoins/usdc-contract-addresses) | Compare daily `base_volume` using native XLM as base and USDC issued by `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` as counter on Stellar mainnet. Use 86,400,000 ms resolution, zero offset. A missing bucket is not proof of zero volume. |
| 25 | [Soroban Rust SDK releases](https://github.com/stellar/rs-soroban-sdk/releases) | Count a published GitHub release in February 2027 only if it is neither a draft nor a prerelease and its tag is a stable major.minor.patch version with optional v prefix. Use publication time, not commit time. |
| 26 | [Stellar network versions](https://developers.stellar.org/docs/networks/software-versions) | Compare `protocol_version` in the first and last mainnet ledgers closed during February 2027. Use ledger data, excluding testnet changes and announcements. |
| 28 | [Coinbase Exchange candles](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles) | Compare ending close divided by starting close for each USD pair using exact decimal arithmetic. Choose Equal returns only for exact equality. |
