-- Shared, scheduled ingestion of free/licensed gig sources.
-- This is intentionally separate from visitor searches: no per-user paid API calls.

create table if not exists public.gigmate_catalogue_ingest_locations (
  location text primary key,
  country text not null,
  priority integer not null default 100,
  active boolean not null default true,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_saved_count integer not null default 0,
  last_error text,
  last_request_id bigint,
  updated_at timestamptz not null default now()
);

create index if not exists gigmate_catalogue_ingest_locations_rotation_idx
  on public.gigmate_catalogue_ingest_locations (active, last_attempt_at, priority, location);

alter table public.gigmate_catalogue_ingest_locations enable row level security;
revoke all on table public.gigmate_catalogue_ingest_locations from public, anon, authenticated;
grant select, insert, update, delete on table public.gigmate_catalogue_ingest_locations to service_role;
grant all on table public.gigmate_catalogue_ingest_locations to postgres;

insert into public.gigmate_catalogue_ingest_locations (location, country, priority) values
  ('Atlanta, GA','United States',10),
  ('Austin, TX','United States',10),
  ('Baltimore, MD','United States',20),
  ('Boston, MA','United States',10),
  ('Charlotte, NC','United States',20),
  ('Chicago, IL','United States',10),
  ('Cincinnati, OH','United States',20),
  ('Cleveland, OH','United States',20),
  ('Columbus, OH','United States',20),
  ('Dallas, TX','United States',10),
  ('Denver, CO','United States',10),
  ('Detroit, MI','United States',20),
  ('Honolulu, HI','United States',30),
  ('Houston, TX','United States',10),
  ('Indianapolis, IN','United States',20),
  ('Jacksonville, FL','United States',20),
  ('Kansas City, MO','United States',20),
  ('Las Vegas, NV','United States',10),
  ('Los Angeles, CA','United States',10),
  ('Louisville, KY','United States',20),
  ('Memphis, TN','United States',20),
  ('Miami, FL','United States',10),
  ('Milwaukee, WI','United States',20),
  ('Minneapolis, MN','United States',10),
  ('Nashville, TN','United States',10),
  ('New Orleans, LA','United States',10),
  ('New York, NY','United States',10),
  ('Oklahoma City, OK','United States',30),
  ('Orlando, FL','United States',20),
  ('Philadelphia, PA','United States',10),
  ('Phoenix, AZ','United States',10),
  ('Pittsburgh, PA','United States',20),
  ('Portland, OR','United States',10),
  ('Raleigh, NC','United States',20),
  ('Richmond, VA','United States',20),
  ('Sacramento, CA','United States',20),
  ('Salt Lake City, UT','United States',20),
  ('San Antonio, TX','United States',20),
  ('San Diego, CA','United States',10),
  ('San Francisco, CA','United States',10),
  ('San Jose, CA','United States',20),
  ('Seattle, WA','United States',10),
  ('Tampa, FL','United States',20),
  ('Tucson, AZ','United States',20),
  ('Tulsa, OK','United States',30),
  ('Washington DC, DC','United States',10),
  ('Fort Worth, TX','United States',20),
  ('San Bernardino, CA','United States',30),
  ('Long Beach, CA','United States',20),
  ('Oakland, CA','United States',20),
  ('St Louis, MO','United States',20),
  ('Newark, NJ','United States',20),
  ('Jersey City, NJ','United States',20),
  ('Fort Lauderdale, FL','United States',20),
  ('Boca Raton, FL','United States',30),
  ('Palm Springs, CA','United States',30),
  ('Savannah, GA','United States',30),
  ('Asbury Park, NJ','United States',30),
  ('Cleveland Heights, OH','United States',30),
  ('Ann Arbor, MI','United States',30),
  ('Madison, WI','United States',20),
  ('Boulder, CO','United States',20),
  ('Providence, RI','United States',30),
  ('Buffalo, NY','United States',20),
  ('Rochester, NY','United States',30),
  ('Albany, NY','United States',30),
  ('Knoxville, TN','United States',30),
  ('Chattanooga, TN','United States',30),
  ('Palm Beach, FL','United States',30),
  ('West Palm Beach, FL','United States',20),
  ('Santa Monica, CA','United States',30),
  ('Brooklyn, NY','United States',20),
  ('Queens, NY','United States',30),
  ('Bronx, NY','United States',30),
  ('Manhattan, NY','United States',20),
  ('St Petersburg, FL','United States',30),
  ('Birmingham, AL','United States',30),
  ('Little Rock, AR','United States',30),
  ('Boise, ID','United States',30),
  ('Des Moines, IA','United States',30),
  ('Omaha, NE','United States',30),
  ('Wichita, KS','United States',30),
  ('Lexington, KY','United States',30),
  ('Baton Rouge, LA','United States',30),
  ('Jackson, MS','United States',30),
  ('Billings, MT','United States',40),
  ('Lincoln, NE','United States',30),
  ('Reno, NV','United States',30),
  ('Manchester, NH','United States',30),
  ('Camden, NJ','United States',30),
  ('Santa Fe, NM','United States',30),
  ('Fargo, ND','United States',40),
  ('Akron, OH','United States',30),
  ('Eugene, OR','United States',30),
  ('Allentown, PA','United States',30),
  ('Charleston, SC','United States',30),
  ('Sioux Falls, SD','United States',40),
  ('Provo, UT','United States',30),
  ('Norfolk, VA','United States',30),
  ('Bellingham, WA','United States',40),
  ('Green Bay, WI','United States',40),
  ('Cheyenne, WY','United States',40),
  ('Brisbane, Australia','Australia',1),
  ('Melbourne, Australia','Australia',1),
  ('Helsinki, Finland','Finland',1),
  ('Hong Kong','Hong Kong',1)
on conflict (location) do update set
  country=excluded.country,
  priority=least(public.gigmate_catalogue_ingest_locations.priority,excluded.priority),
  active=true,
  updated_at=now();

-- Create one private, random, narrowly scoped token. It can trigger catalogue
-- ingestion only; it is not a Supabase key and is never placed in the client.
do $$
begin
  if not exists (
    select 1 from vault.secrets where name='gigmate_ingest_token'
  ) then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32),'hex'),
      'gigmate_ingest_token',
      'Private token used only by the scheduled Gigmate event catalogue ingester'
    );
  end if;
end
$$;

create or replace function public.gigmate_validate_ingest_token(p_token text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select coalesce(
    p_token is not null
    and p_token = (
      select s.decrypted_secret
      from vault.decrypted_secrets s
      where s.name = 'gigmate_ingest_token'
      order by s.created_at desc
      limit 1
    ),
    false
  );
$$;

revoke all on function public.gigmate_validate_ingest_token(text) from public, anon, authenticated;
grant execute on function public.gigmate_validate_ingest_token(text) to service_role;
grant execute on function public.gigmate_validate_ingest_token(text) to postgres;

create or replace function public.gigmate_dispatch_catalogue_ingest()
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public, net, vault
as $$
declare
  selected_location text;
  ingest_token text;
  request_id bigint;
begin
  select location
    into selected_location
  from public.gigmate_catalogue_ingest_locations
  where active = true
  order by last_attempt_at nulls first, priority, location
  limit 1
  for update skip locked;

  if selected_location is null then
    return null;
  end if;

  select s.decrypted_secret
    into ingest_token
  from vault.decrypted_secrets s
  where s.name = 'gigmate_ingest_token'
  order by s.created_at desc
  limit 1;

  if ingest_token is null or ingest_token = '' then
    update public.gigmate_catalogue_ingest_locations
      set last_attempt_at=now(),
          last_error='Missing Vault secret gigmate_ingest_token',
          updated_at=now()
    where location=selected_location;
    return null;
  end if;

  update public.gigmate_catalogue_ingest_locations
    set last_attempt_at=now(),
        last_error=null,
        updated_at=now()
  where location=selected_location;

  request_id := net.http_post(
    url := 'https://zwkwvvgjuqqtsvztsthm.supabase.co/functions/v1/search-open-events',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-gigmate-ingest-token', ingest_token
    ),
    body := jsonb_build_object(
      'ingestMode', true,
      'location', selected_location,
      'query', '',
      'genre', '',
      'startDate', to_char(current_date,'YYYY-MM-DD'),
      'endDate', to_char(current_date + 365,'YYYY-MM-DD'),
      'page', 1
    ),
    timeout_milliseconds := 120000
  );

  update public.gigmate_catalogue_ingest_locations
    set last_request_id=request_id,
        updated_at=now()
  where location=selected_location;

  return request_id;
end;
$$;

revoke all on function public.gigmate_dispatch_catalogue_ingest() from public, anon, authenticated, service_role;
grant execute on function public.gigmate_dispatch_catalogue_ingest() to postgres;

-- One regional city per ten-minute tick. With ~100 locations this completes
-- a round in about 17 hours while staying well below Suumer's published limit.
select cron.schedule(
  'gigmate-catalogue-ingest-10m',
  '*/10 * * * *',
  'select public.gigmate_dispatch_catalogue_ingest();'
);
