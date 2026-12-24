alter table public.paystack_deposits add column failed_at timestamptz;

-- Keep only reconciliation fields. Webhook payloads can contain banking details.
create table public.paystack_transfer_events (
  domain text not null check (domain in ('test', 'live')),
  transfer_code text not null,
  reference text,
  event text not null check (event in ('transfer.success', 'transfer.failed', 'transfer.reversed')),
  amount bigint not null check (amount > 0),
  currency text not null,
  received_at timestamptz not null default now(),
  primary key (domain, transfer_code, event)
);
alter table public.paystack_transfer_events enable row level security;
revoke all on public.paystack_transfer_events from public, anon, authenticated;
grant select, insert on public.paystack_transfer_events to service_role;

-- A verified credit takes precedence over an earlier failure notification.
create function public.clear_paystack_failure() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.failed_at := null;
  return new;
end $$;
create trigger clear_paystack_failure before update of credited_at on public.paystack_deposits
for each row when (new.credited_at is not null) execute function public.clear_paystack_failure();
