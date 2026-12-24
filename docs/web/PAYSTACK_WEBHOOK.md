# Paystack wallet notifications

Apply `web/supabase/migrations/20261224120000_paystack_events.sql` to the web app's Supabase project before deploying the server. The migration adds failure tracking and a service-only transfer event log.

Set `VITE_APP_URL=https://callitdapp.vercel.app` in Vercel for checkout returns. Keep `PAYSTACK_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_KEY` server-side. Live keys also require `PAYSTACK_LIVE_ENABLED=true`. Use separate test and production databases.

Register `https://callitdapp.vercel.app/api/paystack-webhook` in the matching Paystack mode. For another host use the public HTTPS origin plus `/api/paystack-webhook`. The checkout return page is `/wallet`.

For events signed with `Paystack-Signature`, set the server-only `PAYSTACK_WEBHOOK_SECRET` to the full signing secret including the `whsec_` prefix. When configured the handler requires this header. For legacy `x-paystack-signature` deliveries leave that variable unset. See [Paystack webhook signing](https://paystack.com/docs/payments/webhooks/).

In test mode, complete a checkout and confirm one deposit in the wallet ledger even after redelivery. A verified `charge.success` credits once through `credit_paystack`. A `charge.failed` event removes the uncredited reference from pending lists. A later verified success can still settle it.

Check `paystack_transfer_events` for `transfer.success`, `transfer.failed` and `transfer.reversed`. Each event is recorded once per mode and transfer code. The current withdrawal function has no Paystack reference mapping. Reconcile transfers separately until withdrawals have a verified transfer link.
