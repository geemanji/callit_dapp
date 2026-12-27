# Scheduled Callit questions

Deploy the entire root `cron-server/` directory as one always-on Node 24 service.
The scheduler calls [OpenRouter Chat Completions](https://openrouter.ai/docs/api-reference/chat-completion) for inference and writes directly to Supabase.
There is no web API dependency or HTTP trigger. The built-in Node HTTP server
only handles `GET /health`. This is a liveness check and makes no external calls.

Each run reads the [Callit content guide](../../cron-server/content-guide.md)
into the model prompt. Include that file in the deployment. The guide covers
the product, all ten category IDs, quiz examples and market resolution criteria.
The prompt requests five questions in one category selected by the current
six-hour UTC window and two markets across eligible categories. Changing the
cron interval does not change the topic rotation. The model has no live feed.

```sh
cd cron-server
bun install --frozen-lockfile
bun run test
bun run start
```

For local use, copy `.env.example` to `.env.local` if that file does not already exist. In production set the same variables on the host. Use the web project's `SUPABASE_PROJECT_ID`, `SUPABASE_URL` and server-only `SUPABASE_SERVICE_ROLE_KEY`. Keep these credentials private. Set `CALLIT_STAFF_ID` to a staff user's UUID.

Set `OPENROUTER_API_KEY` to a server-only [OpenRouter key](https://openrouter.ai/keys).
Both preview and scheduled generation use `openai/gpt-4o-mini` by default.
To switch models, set `OPENROUTER_MODEL` to an OpenRouter model ID that supports
JSON object output and restart the service.

Use `bun run preview` for a private preview. It consumes inference credits and prints answer keys without writing to the database. Test on staging first. Set `CALLIT_GENERATION=enabled` and restart to publish automatically. The default schedule `17 */6 * * *` runs at minute 17 every six hours UTC. Change `QUESTION_CRON_SCHEDULE` and restart to adjust it. Missed runs are not replayed. Overlap protection is process-local.

The only HTTP route is `GET /health` on `PORT` (default 3001). It reports whether scheduling is enabled and the next run. Monitor logs for publication results. Format checks cannot guarantee factual accuracy or confirm future events. Generated content becomes playable without human review. Staff still settle or void predictions. Markets and quizzes are separate writes so a quiz insert failure can leave published markets.
