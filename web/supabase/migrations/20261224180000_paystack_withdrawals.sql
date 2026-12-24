-- Withdrawals must go through the authenticated bank transfer endpoint.
revoke execute on function public.withdraw_funds(bigint) from public, anon, authenticated;

create table public.paystack_withdrawals (
  reference text primary key,
  user_id uuid not null references public.wallets(user_id),
  domain text not null check (domain in ('test','live')),
  amount_kobo bigint not null check (amount_kobo between 50000 and 100000000),
  recipient_code text not null,
  transfer_code text unique,
  status text not null default 'review' check (status in ('review','pending','success','failed','reversed')),
  created_at timestamptz not null default now(),
  submitted_at timestamptz
);
alter table public.paystack_withdrawals enable row level security;
revoke all on public.paystack_withdrawals from public, anon, authenticated;
grant select, insert, update on public.paystack_withdrawals to service_role;
create index paystack_withdrawals_history on public.paystack_withdrawals(user_id,domain,submitted_at desc);
create unique index paystack_withdrawals_pending on public.paystack_withdrawals(user_id)
  where status = 'pending';

-- Only the first confirmation may submit a transfer, even on simultaneous requests.
create function public.reserve_paystack_withdrawal(p_user uuid, p_reference text, p_domain text, p_amount bigint)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare w public.paystack_withdrawals%rowtype;
begin
  select * into strict w from public.paystack_withdrawals
    where reference=p_reference and user_id=p_user and domain=p_domain and amount_kobo=p_amount for update;
  if w.status <> 'review' then return to_jsonb(w) || '{"submit":false}'::jsonb; end if;
  if w.created_at < now() - interval '10 minutes' then raise exception 'REVIEW_EXPIRED'; end if;
  update public.paystack_withdrawals set status='pending', submitted_at=now() where reference=p_reference returning * into w;
  perform public.wallet_move(p_user,-w.amount_kobo,'withdrawal','Paystack ' || p_reference);
  return to_jsonb(w) || '{"submit":true}'::jsonb;
end $$;

create function public.settle_paystack_withdrawal(p_reference text, p_domain text, p_amount bigint,
  p_recipient text, p_code text, p_status text)
returns text language plpgsql security invoker set search_path = public as $$
declare w public.paystack_withdrawals%rowtype;
begin
  select * into strict w from public.paystack_withdrawals
    where reference=p_reference and domain=p_domain and amount_kobo=p_amount
      and recipient_code=p_recipient for update;
  if w.status='review' or (w.transfer_code is not null and w.transfer_code is distinct from p_code)
    or p_status not in ('pending','success','failed','reversed') then raise exception 'TRANSFER_MISMATCH'; end if;
  if w.status in ('failed','reversed') or (w.status='success' and p_status <> 'reversed')
    then return w.status; end if;
  if p_status in ('failed','reversed') then
    perform public.wallet_move(w.user_id,w.amount_kobo,'refund','Paystack ' || p_reference);
  end if;
  update public.paystack_withdrawals set status=p_status, transfer_code=p_code where reference=p_reference;
  return p_status;
end $$;
revoke execute on function public.reserve_paystack_withdrawal(uuid,text,text,bigint),
  public.settle_paystack_withdrawal(text,text,bigint,text,text,text) from public, anon, authenticated;
grant execute on function public.reserve_paystack_withdrawal(uuid,text,text,bigint),
  public.settle_paystack_withdrawal(text,text,bigint,text,text,text) to service_role;
