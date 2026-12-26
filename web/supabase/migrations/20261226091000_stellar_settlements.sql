-- Commit the result and its delivery job atomically, including early voids.
create table public.stellar_settlements (
  market_id uuid primary key references public.markets(id),
  closes bigint not null,
  outcomes integer not null check (outcomes between 2 and 8),
  winner integer,
  next_attempt timestamptz not null,
  completed_at timestamptz
);
alter table public.stellar_settlements enable row level security;
revoke all on public.stellar_settlements from public, anon, authenticated;
grant select, update on public.stellar_settlements to service_role;
create index stellar_due on public.stellar_settlements(next_attempt) where completed_at is null;

create function public.queue_stellar_settlement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.stellar_settlements(market_id, closes, outcomes, winner, next_attempt)
    values (new.id, floor(extract(epoch from new.closes_at))::bigint,
      jsonb_array_length(new.options),
      case when new.settled_at >= new.closes_at then new.result_index end,
      greatest(now(), new.closes_at))
    on conflict do nothing;
  return new;
end $$;
revoke all on function public.queue_stellar_settlement() from public, anon, authenticated;
create trigger queue_stellar_after_result after update of status on public.markets
for each row when (old.status = 'open' and new.status in ('settled','void'))
execute function public.queue_stellar_settlement();
