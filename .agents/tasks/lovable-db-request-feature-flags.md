# Lovable DB Request — feature_flags table

**Status:** Pending — must be submitted via the Lovable editor (Lovable MCP not connected in this environment).

## Message to send in Lovable

Please add a `feature_flags` table to the database with these columns:
- `id` serial primary key
- `name` text unique not null — the flag key, e.g. `"sportsbook"`
- `enabled` boolean not null default false
- `description` text — human-readable label shown in the admin UI
- `updated_at` timestamptz not null default now()
- `updated_by` uuid references auth.users(id)

RLS: authenticated staff (users who have a row in `user_roles` with `role = 'staff'`) can update any row. All authenticated users can read all rows. Anon has no access.

Also seed one row: `name = 'sportsbook'`, `enabled = false`, `description = 'Hub88 sportsbook tab'`.

Please also add a trigger that updates `updated_at` on every UPDATE.

## Context

This table backs the database-driven feature flag system described in the roadmap.
The app will read flags at runtime (replacing the hardcoded `FEATURE_SPORTSBOOK` constant in `expo/lib/features.ts`).
Staff can toggle flags from the web admin UI.
