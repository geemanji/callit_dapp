-- Allow funding one NGN stake. Withdrawal and provider verification rules are unchanged.
alter table public.paystack_deposits
  drop constraint paystack_deposits_amount_kobo_check,
  add constraint paystack_deposits_amount_kobo_check check (amount_kobo between 2500 and 100000000);
