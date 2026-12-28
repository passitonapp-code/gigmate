-- Central, provider-neutral event catalogue for Gigmate.
-- All API credentials stay in Supabase Edge Function Secrets, never in the app.

create extension if not exists pg_trgm with schema extensions;

create table if not exists public.gigmate_event_catalogue (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  dedupe_key text not null,
  title text not null,
  artist text,
  organizer_name text,
  organizer_url text,
  genre text,
  categories text[] not null default '{}'::text[],
  venue text,
  city text,
  region text,
  country text,
  event_date date not null,
  starts_at timestamptz,
  local_time text,
  price_text text,
  event_url text,
  ticket_url text,
  description text,
  image_url text,
  is_music boolean not null default false,
  status text not null default 'active' check (status in ('active','cancelled','inactive')),
  provider_updated_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector not null default ''::tsvector,
  unique (provider, provider_event_id)
);

create index if not exists gigmate_event_catalogue_date_music_idx
  on public.gigmate_event_catalogue (event_date, country, city)
  where is_music and status = 'active';
create index if not exists gigmate_event_catalogue_search_idx
  on public.gigmate_event_catalogue using gin (search_vector);
create index if not exists gigmate_event_catalogue_dedupe_idx
  on public.gigmate_event_catalogue (dedupe_key);
create index if not exists gigmate_event_catalogue_provider_date_idx
  on public.gigmate_event_catalogue (provider, event_date);
create index if not exists gigmate_event_catalogue_artist_date_idx
  on public.gigmate_event_catalogue (artist, event_date)
  where is_music and status = 'active';
create index if not exists gigmate_event_catalogue_title_trgm_idx
  on public.gigmate_event_catalogue using gin (lower(title) extensions.gin_trgm_ops);
create index if not exists gigmate_event_catalogue_artist_trgm_idx
  on public.gigmate_event_catalogue using gin (lower(artist) extensions.gin_trgm_ops);
create index if not exists gigmate_event_catalogue_venue_trgm_idx
  on public.gigmate_event_catalogue using gin (lower(venue) extensions.gin_trgm_ops);
create index if not exists gigmate_event_catalogue_city_trgm_idx
  on public.gigmate_event_catalogue using gin (lower(city) extensions.gin_trgm_ops);
create index if not exists gigmate_event_catalogue_organizer_trgm_idx
  on public.gigmate_event_catalogue using gin (lower(organizer_name) extensions.gin_trgm_ops);

create or replace function public.gigmate_refresh_event_search_vector()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $trigger$
begin
  new.search_vector :=
    setweight(to_tsvector('simple'::regconfig, coalesce(new.title,'')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(new.artist,'')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(new.venue,'')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, concat_ws(' ', new.organizer_name, new.city, new.region, new.country, new.genre, array_to_string(new.categories,' '), new.description)), 'C');
  new.updated_at := now();
  return new;
end;
$trigger$;

drop trigger if exists gigmate_event_catalogue_search_vector on public.gigmate_event_catalogue;
create trigger gigmate_event_catalogue_search_vector
before insert or update of title, artist, genre, categories, venue, organizer_name, city, region, country, description
on public.gigmate_event_catalogue
for each row execute function public.gigmate_refresh_event_search_vector();

create table if not exists public.gigmate_event_sync_state (
  provider text primary key,
  sync_mode text not null default 'initial' check (sync_mode in ('initial','incremental')),
  next_cursor text,
  updated_after bigint,
  initial_sync_complete boolean not null default false,
  last_page_at timestamptz,
  last_success_at timestamptz,
  last_pruned_on date,
  records_upserted bigint not null default 0,
  last_error text,
  updated_at timestamptz not null default now(),
  updated_cursor text,
  changes_since bigint,
  last_changes_sync_at timestamptz,
  sync_lock_until timestamptz,
  initial_total_pages integer,
  initial_checkpoint_at timestamptz,
  retry_after_at timestamptz
);

alter table public.gigmate_event_sync_state
  add column if not exists updated_cursor text,
  add column if not exists changes_since bigint,
  add column if not exists last_changes_sync_at timestamptz,
  add column if not exists sync_lock_until timestamptz,
  add column if not exists initial_total_pages integer,
  add column if not exists initial_checkpoint_at timestamptz,
  add column if not exists retry_after_at timestamptz;

alter table public.gigmate_event_catalogue enable row level security;
alter table public.gigmate_event_sync_state enable row level security;
revoke all on public.gigmate_event_catalogue from anon, authenticated;
revoke all on public.gigmate_event_sync_state from anon, authenticated;
grant all on public.gigmate_event_catalogue to service_role;
grant all on public.gigmate_event_sync_state to service_role;

create or replace function public.gigmate_search_event_catalogue(
  p_query text,
  p_location text,
  p_genre text,
  p_start_date date,
  p_end_date date,
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language sql
stable
set search_path = public, pg_catalog
as $function$
with matched as (
  select e.*
  from public.gigmate_event_catalogue e
  where e.is_music = true
    and e.status = 'active'
    and e.event_date between p_start_date and p_end_date
    and (
      coalesce(nullif(btrim(p_query), ''), '') = ''
      or e.search_vector @@ websearch_to_tsquery('simple'::regconfig, btrim(p_query))
      or lower(e.title) like '%' || lower(btrim(p_query)) || '%'
      or lower(coalesce(e.artist,'')) like '%' || lower(btrim(p_query)) || '%'
      or lower(coalesce(e.organizer_name,'')) like '%' || lower(btrim(p_query)) || '%'
      or lower(coalesce(e.venue,'')) like '%' || lower(btrim(p_query)) || '%'
    )
    and (
      coalesce(nullif(btrim(p_genre), ''), '') = ''
      or lower(coalesce(e.genre,'')) like '%' || lower(btrim(p_genre)) || '%'
      or lower(array_to_string(e.categories,' ')) like '%' || lower(btrim(p_genre)) || '%'
      or lower(coalesce(e.title,'') || ' ' || coalesce(e.artist,'') || ' ' || coalesce(e.description,'')) like '%' || lower(btrim(p_genre)) || '%'
    )
    and (
      coalesce(nullif(lower(btrim(p_location)), ''), 'anywhere') = 'anywhere'
      or not exists (
        select 1
        from regexp_split_to_table(lower(btrim(p_location)), '[,[:space:]]+') as term(value)
        where term.value <> ''
          and lower(concat_ws(' ', e.city, e.region, e.country)) not like
            '%' || case term.value
              when 'au' then 'australia'
              when 'usa' then 'united states'
              when 'us' then 'united states'
              when 'uk' then 'united kingdom'
              when 'gb' then 'united kingdom'
              when 'nz' then 'new zealand'
              when 'vic' then 'victoria'
              when 'nsw' then 'new south wales'
              when 'qld' then 'queensland'
              when 'wa' then 'western australia'
              when 'sa' then 'south australia'
              when 'tas' then 'tasmania'
              when 'nt' then 'northern territory'
              else term.value
            end || '%'
      )
    )
),
ranked as (
  select m.*,
    row_number() over (
      partition by m.dedupe_key
      order by
        case m.provider when 'jambase' then 1 when 'bandsintown' then 2 when 'songkick' then 3 when 'allevents' then 4 else 10 end,
        m.provider_updated_at desc nulls last,
        m.updated_at desc
    ) as duplicate_rank
  from matched m
),
deduped as (
  select * from ranked where duplicate_rank = 1
),
page as (
  select * from deduped
  order by event_date asc, starts_at asc nulls last, title asc
  limit greatest(1, least(coalesce(p_limit,100),100))
  offset greatest(0, coalesce(p_offset,0))
)
select jsonb_build_object(
  'ready', coalesce((
    select bool_or(initial_sync_complete)
    from public.gigmate_event_sync_state
    where provider in ('allevents', 'jambase', 'bandsintown', 'songkick')
  ), false),
  'total', (select count(*) from deduped),
  'events', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', provider || '-' || provider_event_id,
      'source', provider,
      'title', title,
      'artist', artist,
      'organizer', organizer_name,
      'genre', genre,
      'venue', venue,
      'city', city,
      'region', region,
      'country', country,
      'date', event_date,
      'time', local_time,
      'price', price_text,
      'url', coalesce(nullif(ticket_url,''), event_url),
      'description', description,
      'image', image_url,
      'sourceName', case provider
        when 'allevents' then 'AllEvents'
        when 'bandsintown' then 'Bandsintown'
        when 'songkick' then 'Songkick'
        when 'ticketsdev' then 'Tickets.dev'
        else initcap(provider)
      end,
      'sourceInfoUrl', case provider
        when 'allevents' then 'https://allevents.in'
        when 'bandsintown' then 'https://www.bandsintown.com'
        when 'songkick' then 'https://www.songkick.com'
        when 'ticketsdev' then 'https://tickets.dev/events-api'
        else null
      end
    ) order by event_date asc, starts_at asc nulls last, title asc)
    from page
  ), '[]'::jsonb)
);
$function$;

revoke all on function public.gigmate_search_event_catalogue(text,text,text,date,date,integer,integer) from public, anon, authenticated;
grant execute on function public.gigmate_search_event_catalogue(text,text,text,date,date,integer,integer) to service_role;
