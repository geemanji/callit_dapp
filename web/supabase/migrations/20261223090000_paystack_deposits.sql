-- Retire the simulated credit path, including direct calls from old clients.
revoke execute on function public.deposit_funds(bigint) from public, anon, authenticated;

create table public.paystack_deposits (
  reference text primary key,
  user_id uuid not null references public.wallets(user_id),
  amount_kobo bigint not null check (amount_kobo between 50000 and 100000000),
  domain text not null check (domain in ('test','live')),
  created_at timestamptz not null default now(),
  credited_at timestamptz
);
alter table public.paystack_deposits enable row level security;
revoke all on public.paystack_deposits from public, anon, authenticated;
grant select, insert, update on public.paystack_deposits to service_role;

create function public.credit_paystack(p_reference text, p_amount bigint, p_domain text)
returns void language plpgsql security invoker set search_path = public as $$
declare payment public.paystack_deposits%rowtype;
begin
  select * into strict payment from public.paystack_deposits
    where reference = p_reference and amount_kobo = p_amount and domain = p_domain for update;
  if payment.credited_at is not null then return; end if;
  perform public.wallet_move(payment.user_id, payment.amount_kobo, 'deposit', 'Paystack ' || p_reference);
  update public.paystack_deposits set credited_at = now() where reference = p_reference;
end $$;
revoke execute on function public.credit_paystack(text,bigint,text) from public, anon, authenticated;
grant execute on function public.credit_paystack(text,bigint,text) to service_role;
grant execute on function public.wallet_move(uuid,bigint,text,text) to service_role;
