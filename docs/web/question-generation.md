# Scheduled Callit questions

From web, set HF_TOKEN in .env.local to a Hugging Face token with inference provider access. Optionally set HF_MODEL to a chat model supporting JSON output. Run `bun run generate:questions` for a private preview. It consumes inference credits and prints answer keys. Keep the output private.

For automated publication, configure GitHub Actions secrets HF_TOKEN, SUPABASE_URL, SUPABASE_PROJECT_ID, SUPABASE_SERVICE_ROLE_KEY and CALLIT_STAFF_ID (an existing staff UUID). Set the optional repository variable HF_MODEL and set CALLIT_GENERATION to enabled. The workflow runs at minute 17 every six hours UTC on the default branch. Remove the enable variable to pause. Use Run workflow for an immediate publication. The equivalent local command is `bun run generate:questions --apply`.

Test on a staging project first. Format checks cannot guarantee factual accuracy or confirm future events. Automated publishing makes questions playable without human review. Monitor workflow failures and review markets in Admin. Staff still settle or void predictions. Markets and quizzes are separate writes so a quiz insert failure can leave published markets.
