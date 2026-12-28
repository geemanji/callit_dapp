# Callit cron server

Run one always-on Node 24 process. From this directory, run `bun install --frozen-lockfile`, configure `.env.local` from `.env.example`, then run `bun run start`. Both jobs default to disabled. Restart after changing the environment.

Both jobs use the same Supabase project ID, URL and server-only service role key. Each has its own UTC schedule and skips overlapping runs. The server exposes only `GET /health` on `PORT` (default 3001). The top-level fields describe question generation and `settlements` describes Stellar. Check logs for outcomes.

| Job | Enable | Schedule | Default UTC |
| --- | --- | --- | --- |
| [Question generation](../docs/web/question-generation.md) | `CALLIT_GENERATION=enabled` | `QUESTION_CRON_SCHEDULE` | `17 0 * * 1` (Monday 00:17 UTC) |
| [Stellar settlement](../docs/blockchain/XLM.md) | `STELLAR_SETTLEMENTS=enabled` | `STELLAR_SETTLEMENT_SCHEDULE` | `* * * * *` |

## Render deployment

The repository [Blueprint](../render.yaml) defines a single web service. For an existing dashboard-managed service, use these settings and redeploy after clearing the build cache.

| Setting | Value |
| --- | --- |
| Root Directory | `cron-server` |
| Build Command | `bun install --frozen-lockfile --production && node --input-type=module -e "import './src/scheduler.mjs'"` |
| Start Command | `node src/server.mjs` |
| Health Check Path | `/health` |
| NODE_VERSION | `24.16.0` |
| BUN_VERSION | `1.3.14` |

Set job flags and secrets in Render's Environment settings. Render supplies `PORT`. The build imports the scheduler without starting either job. Use one always-on instance to avoid skipped or duplicate runs.

## Stellar setup

For Stellar, match the web app's `VITE_STELLAR_NETWORK`, `VITE_STELLAR_CONTRACT_ID` and `VITE_STELLAR_RPC_URL`. Supply the server's `STELLAR_MARKET_SIGNING_SECRET` and a separate funded fee payer in `STELLAR_SETTLEMENT_FEE_SECRET`. Keep both keys private. Stop the old scheduled process before enabling settlement. Verify payouts and refunds on testnet first. Enabling settlement can submit transactions and spend network fees.

`src/server.mjs` handles HTTP and shutdown. `src/scheduler.mjs` registers the jobs. `src/jobs/` contains their implementations and `src/lib/` holds shared database setup. Run `bun run test` for offline tests or `bun run preview` to generate a private question preview without database writes.
