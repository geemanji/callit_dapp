# callit

Callit is a prediction and quiz app for web and mobile. Players make calls, join multiplayer sessions, track wallet activity and compare scores on leaderboards.

## Repository map

| Directory | Contents |
| --- | --- |
| [web](web/) | React and TanStack Start app, API routes and Supabase migrations |
| [cron-server](cron-server/) | Scheduled question generation and Stellar settlement |
| [mobile](mobile/) | Expo app, shared wallet utilities and generated API client |
| [blockchain](blockchain/) | Stellar Soroban contracts in a Rust workspace |
| [docs](docs/) | [Roadmap](docs/roadmap.md), [wallet design](docs/ASSET_WALLETS.md) and [payment setup](docs/web/PAYSTACK.md) |

## Run locally

Install Bun and Node.js. Use a development Supabase project and apply the SQL files in [web/supabase/migrations](web/supabase/migrations/) in filename order. Install both apps' dependencies from the repository root because the web app imports shared mobile code.

```sh
cd web
bun install
cd ../mobile
bun install
cd ../cron-server
bun install
cd ..
```

### Web

Create `web/.env.local` with values for your development project.

```dotenv
VITE_SUPABASE_URL=https://PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_URL=https://PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
VITE_APP_URL=http://localhost:5173
```

Run the following from the repository root. Use the URL printed by Vite and update `VITE_APP_URL` if the port differs. Allow the app's `/sign-in` redirect in your Supabase authentication settings.

```sh
cd web
bun run dev
```

Open `/sign-in` for a player account. The staff page at `/admin` requires a staff role and signs out non-staff accounts locally.

For first-time staff registration, configure `SUPABASE_SERVICE_ROLE_KEY` on the server, enable email confirmation and allow the app's `/admin` URL in Supabase Auth redirects. Add the lowercase email to `public.staff_emails`. On the staff sign-in page, enter that email and a new password. Confirm the email to activate access. Signing in with an incorrect password never resets an existing account.

### Mobile

Create `mobile/.env.local` with `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_LOVABLE_API_URL`. Use the same Supabase project as the web app. Set the API URL to the web server origin reachable from the device.

In a second terminal, run these commands from the repository root.

```sh
cd mobile
bun run start
```

## Wallet status

NGN deposits use Paystack. Follow the [test payment guide](docs/web/PAYSTACK.md) to configure server credentials and verify pending payments. The withdrawal flow records a ledger debit without a bank payout. XLM transfers are unavailable. Use isolated test accounts and funds during development.

## Contributing and license

See [Contributing](docs/CONTRIBUTING.md) for checks and pull request guidance. The code is available under the [MIT License](LICENSE).
