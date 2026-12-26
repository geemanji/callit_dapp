# NGN wallet deposits

Use an isolated Supabase project for test payments. Test checkout credits the project's wallet ledger, so test balances and historical simulated credits must stay out of production.

1. Apply the Supabase migrations through `20261223090000_paystack_deposits.sql`. This disables direct simulated deposits for existing clients. The old deposit endpoint returns HTTP 410.
2. Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `PAYSTACK_SECRET_KEY` in the server environment. Use a Paystack test key for testing. Keep both secret keys out of client variables and source control.
3. Set `VITE_APP_URL` to the app's public HTTPS origin. Checkout sends Paystack the full URL of `/wallet` on that origin. In test mode with a localhost configuration, a same-origin checkout uses the running app's address and port. No webhook setup is required.
4. Sign in, select NGN, choose Add funds and complete a test checkout. Confirm a single deposit in wallet activity after refreshing the return URL. Check that an abandoned payment leaves the balance unchanged.

## Recover a payment

The wallet checks the reference when Paystack returns the browser to the app. If the checkout tab closed early, open Wallet or Transactions, select NGN and find the amount and date under Pending deposits. Choose Refresh beside that payment. This calls `POST /api/public/paystack/verify` with the internal reference. The server checks the signed-in owner, amount in kobo, currency and payment status before crediting the wallet once.

If a payment remains unconfirmed after a charge, contact support with the amount and payment time before paying again.

## Live rollout

Obtain [Paystack approval for paid gaming](https://paystack.com/terms) before accepting live payments. Use HTTPS and a separate production database with reconciled balances. Set a live key and `PAYSTACK_LIVE_ENABLED=true` only in the approved environment.

Apply the Paystack deposit and withdrawal migrations and `20261226090000_base_stake_deposits.sql`. Players can fund one ₦25 stake through checkout. Bank withdrawals start at ₦500.

The withdrawal form resolves the account and presents the name before confirmation. The server reserves funds once and checks the transfer reference with Paystack. For a pending withdrawal, check the reference in the Paystack dashboard, including any operator approval request. Never resend a pending transfer. Keep the transfer webhook active for late results and reversals.

Test keys simulate transfers. Live checkout and bank withdrawals have separate switches. Only enable `PAYSTACK_LIVE_WITHDRAWALS_ENABLED` after configuring live checkout, funding the transfer balance and verifying the approval workflow.
