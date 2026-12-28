-- Gigmate venue specials and advertiser enquiries.
create table if not exists public.gigmate_venue_specials (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  venue_name text not null check (char_length(trim(venue_name)) between 2 and 120),
  city text not null check (char_length(trim(city)) between 2 and 80),
  country text not null default 'Australia' check (char_length(trim(country)) between 2 and 80),
  title text not null check (char_length(trim(title)) between 3 and 120),
  offer_text text not null check (char_length(trim(offer_text)) between 3 and 300),
  details text check (details is null or char_length(details) <= 1200),
  valid_until date,
  website_url text check (website_url is null or website_url ~ '^https?://'),
  status text not null default 'published' check (status in ('published','hidden')),
  created_at timestamptz not null default now(),
  constraint gigmate_venue_specials_validity check (valid_until is null or valid_until >= current_date - 1)
);

create index if not exists gigmate_venue_specials_city_idx
  on public.gigmate_venue_specials (lower(city), lower(country), created_at desc)
  where status = 'published';

alter table public.gigmate_venue_specials enable row level security;

drop policy if exists "Anyone can view current venue specials" on public.gigmate_venue_specials;
create policy "Anyone can view current venue specials"
  on public.gigmate_venue_specials for select to anon, authenticated
  using (status = 'published' and (valid_until is null or valid_until >= current_date));

drop policy if exists "Members can view their own venue specials" on public.gigmate_venue_specials;
create policy "Members can view their own venue specials"
  on public.gigmate_venue_specials for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Members can publish venue specials" on public.gigmate_venue_specials;
create policy "Members can publish venue specials"
  on public.gigmate_venue_specials for insert to authenticated
  with check (owner_id = (select auth.uid()) and status = 'published');

drop policy if exists "Members can remove their own venue specials" on public.gigmate_venue_specials;
create policy "Members can remove their own venue specials"
  on public.gigmate_venue_specials for delete to authenticated
  using (owner_id = (select auth.uid()));

grant usage on schema public to anon, authenticated;
grant select (id, venue_name, city, country, title, offer_text, details, valid_until, website_url, created_at)
  on public.gigmate_venue_specials to anon;
grant select (id, owner_id, venue_name, city, country, title, offer_text, details, valid_until, website_url, created_at)
  on public.gigmate_venue_specials to authenticated;
grant insert (owner_id, venue_name, city, country, title, offer_text, details, valid_until, website_url)
  on public.gigmate_venue_specials to authenticated;
grant delete on public.gigmate_venue_specials to authenticated;

create table if not exists public.gigmate_ad_enquiries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  business_name text not null check (char_length(trim(business_name)) between 2 and 120),
  contact_email text not null check (char_length(trim(contact_email)) between 5 and 254),
  website_url text check (website_url is null or website_url ~ '^https?://'),
  placement text not null default 'Website banner' check (placement in ('Website banner','Discover page','Community page','Venue special sponsorship','Not sure yet')),
  budget text,
  message text check (message is null or char_length(message) <= 1500),
  status text not null default 'new' check (status in ('new','contacted','closed')),
  created_at timestamptz not null default now()
);

create index if not exists gigmate_ad_enquiries_created_idx
  on public.gigmate_ad_enquiries (created_at desc);

alter table public.gigmate_ad_enquiries enable row level security;

drop policy if exists "Members can send advertiser enquiries" on public.gigmate_ad_enquiries;
create policy "Members can send advertiser enquiries"
  on public.gigmate_ad_enquiries for insert to authenticated
  with check (owner_id = (select auth.uid()));

grant insert (owner_id, business_name, contact_email, website_url, placement, budget, message)
  on public.gigmate_ad_enquiries to authenticated;
