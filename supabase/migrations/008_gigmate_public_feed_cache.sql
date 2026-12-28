create table if not exists public.gigmate_public_feed_cache (
  cache_key text primary key,
  source text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

create index if not exists gigmate_public_feed_cache_fetched_at_idx
  on public.gigmate_public_feed_cache (fetched_at desc);

alter table public.gigmate_public_feed_cache enable row level security;
revoke all on table public.gigmate_public_feed_cache from anon, authenticated;
grant all on table public.gigmate_public_feed_cache to service_role;
