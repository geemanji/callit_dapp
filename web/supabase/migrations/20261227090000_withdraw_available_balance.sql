-- The reservation RPC still checks available funds atomically through wallet_move.
alter table public.paystack_withdrawals
  drop constraint paystack_withdrawals_amount_kobo_check,
  add constraint paystack_withdrawals_amount_kobo_check check (amount_kobo > 0);
