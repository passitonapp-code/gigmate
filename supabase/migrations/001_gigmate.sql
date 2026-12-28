-- Gigmate database setup.
-- Safe to run alongside the old prototype tables: all new tables use the gigmate_ prefix.
create extension if not exists pgcrypto;

create table if not exists public.gigmate_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  bio text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gigmate_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  artist text,
  genre text,
  event_type text not null default 'concert' check (event_type in ('concert','pub_gig','festival','jam','dj','house_party','community','other')),
  venue text,
  city text not null,
  region text,
  country text not null,
  event_date date not null,
  start_time time,
  price_text text,
  ticket_url text,
  description text,
  visibility text not null default 'public' check (visibility in ('public','invite_only','private')),
  status text not null default 'published' check (status in ('draft','published','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gigmate_private_details (
  event_id uuid primary key references public.gigmate_events(id) on delete cascade,
  exact_address text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.gigmate_invites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.gigmate_events(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  max_uses integer not null default 50 check (max_uses between 1 and 500),
  uses_count integer not null default 0 check (uses_count >= 0),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists gigmate_events_public_date_idx on public.gigmate_events (event_date) where visibility = 'public' and status = 'published';
create index if not exists gigmate_events_owner_date_idx on public.gigmate_events (owner_id, event_date);
create index if not exists gigmate_invites_event_idx on public.gigmate_invites (event_id);
create index if not exists gigmate_private_details_event_idx on public.gigmate_private_details (event_id);

create table if not exists public.gigmate_invite_access (
  event_id uuid not null references public.gigmate_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  invite_id uuid not null references public.gigmate_invites(id) on delete cascade,
  granted_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

alter table public.gigmate_profiles enable row level security;
alter table public.gigmate_events enable row level security;
alter table public.gigmate_private_details enable row level security;
alter table public.gigmate_invites enable row level security;
alter table public.gigmate_invite_access enable row level security;

drop policy if exists "Gigmate profiles are public" on public.gigmate_profiles;
create policy "Gigmate profiles are public" on public.gigmate_profiles
  for select to anon, authenticated using (true);
drop policy if exists "Users create their own Gigmate profile" on public.gigmate_profiles;
create policy "Users create their own Gigmate profile" on public.gigmate_profiles
  for insert to authenticated with check (id = auth.uid());
drop policy if exists "Users update their own Gigmate profile" on public.gigmate_profiles;
create policy "Users update their own Gigmate profile" on public.gigmate_profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "Public events, owners and invited guests can read" on public.gigmate_events;
create policy "Public events, owners and invited guests can read" on public.gigmate_events
  for select to anon, authenticated using (
    (status = 'published' and visibility = 'public')
    or owner_id = auth.uid()
    or (
      visibility = 'invite_only'
      and exists (
        select 1 from public.gigmate_invite_access access
        where access.event_id = gigmate_events.id
          and access.user_id = auth.uid()
          and gigmate_events.status = 'published'
      )
    )
  );
drop policy if exists "Owners create their own events" on public.gigmate_events;
create policy "Owners create their own events" on public.gigmate_events
  for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "Owners update their own events" on public.gigmate_events;
create policy "Owners update their own events" on public.gigmate_events
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "Owners delete their own events" on public.gigmate_events;
create policy "Owners delete their own events" on public.gigmate_events
  for delete to authenticated using (owner_id = auth.uid());

drop policy if exists "Owners and accepted invitees read private details" on public.gigmate_private_details;
create policy "Owners and accepted invitees read private details" on public.gigmate_private_details
  for select to authenticated using (
    exists (select 1 from public.gigmate_events e where e.id = event_id and e.owner_id = auth.uid())
    or exists (
      select 1 from public.gigmate_invite_access access
      where access.event_id = gigmate_private_details.event_id and access.user_id = auth.uid()
        and exists (select 1 from public.gigmate_events e where e.id = gigmate_private_details.event_id and e.visibility = 'invite_only' and e.status = 'published')
    )
  );
drop policy if exists "Only event owners create private details" on public.gigmate_private_details;
create policy "Only event owners create private details" on public.gigmate_private_details
  for insert to authenticated with check (
    exists (select 1 from public.gigmate_events e where e.id = event_id and e.owner_id = auth.uid())
  );
drop policy if exists "Only event owners update private details" on public.gigmate_private_details;
create policy "Only event owners update private details" on public.gigmate_private_details
  for update to authenticated using (
    exists (select 1 from public.gigmate_events e where e.id = event_id and e.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.gigmate_events e where e.id = event_id and e.owner_id = auth.uid())
  );
drop policy if exists "Only event owners delete private details" on public.gigmate_private_details;
create policy "Only event owners delete private details" on public.gigmate_private_details
  for delete to authenticated using (
    exists (select 1 from public.gigmate_events e where e.id = event_id and e.owner_id = auth.uid())
  );

drop policy if exists "Users see their own invite access" on public.gigmate_invite_access;
create policy "Users see their own invite access" on public.gigmate_invite_access
  for select to authenticated using (user_id = auth.uid());

-- The invite and access tables have no direct INSERT/UPDATE/DELETE policies.
-- Only the security-definer functions below can issue or redeem invitation codes.
revoke all on public.gigmate_invites from anon, authenticated;
revoke all on public.gigmate_invite_access from anon, authenticated;
grant select on public.gigmate_profiles to anon, authenticated;
grant insert, update on public.gigmate_profiles to authenticated;
grant select on public.gigmate_events to anon, authenticated;
grant insert, update, delete on public.gigmate_events to authenticated;
grant select, insert, update, delete on public.gigmate_private_details to authenticated;
grant select on public.gigmate_invite_access to anon, authenticated;

create or replace function public.gigmate_create_event_invite(
  p_event_id uuid,
  p_expires_in_days integer default 30,
  p_max_uses integer default 50
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_code text;
  v_invite_id uuid;
  v_expires timestamptz;
begin
  if v_user is null then raise exception 'You must be signed in.'; end if;
  if p_expires_in_days < 1 or p_expires_in_days > 90 then raise exception 'Expiry must be between 1 and 90 days.'; end if;
  if p_max_uses < 1 or p_max_uses > 500 then raise exception 'Maximum uses must be between 1 and 500.'; end if;
  if not exists (
    select 1 from public.gigmate_events e
    where e.id = p_event_id and e.owner_id = v_user and e.visibility = 'invite_only'
  ) then raise exception 'Only the owner of an invite-only event can create its invitation.'; end if;

  update public.gigmate_invites set revoked_at = now()
    where event_id = p_event_id and revoked_at is null;
  delete from public.gigmate_invite_access where event_id = p_event_id;

  v_code := encode(gen_random_bytes(32), 'hex');
  v_expires := now() + make_interval(days => p_expires_in_days);
  insert into public.gigmate_invites(event_id, owner_id, code_hash, max_uses, expires_at)
    values (p_event_id, v_user, encode(digest(v_code, 'sha256'), 'hex'), p_max_uses, v_expires)
    returning id into v_invite_id;

  -- The plaintext code is returned only once to the signed-in owner.
  return jsonb_build_object('invite_id', v_invite_id, 'event_id', p_event_id, 'code', v_code, 'expires_at', v_expires);
end;
$$;

create or replace function public.gigmate_redeem_event_invite(
  p_event_id uuid,
  p_code text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_invite public.gigmate_invites%rowtype;
begin
  if v_user is null then raise exception 'Sign in before redeeming an invitation.'; end if;
  if p_code is null or length(trim(p_code)) < 32 or length(trim(p_code)) > 128 then
    raise exception 'Invitation code is invalid.';
  end if;
  if not exists (
    select 1 from public.gigmate_events e
    where e.id = p_event_id and e.visibility = 'invite_only' and e.status = 'published'
  ) then raise exception 'This invite-only event is unavailable.'; end if;

  select * into v_invite
    from public.gigmate_invites
    where event_id = p_event_id
      and revoked_at is null
      and expires_at > now()
      and code_hash = encode(digest(trim(p_code), 'sha256'), 'hex')
    order by created_at desc
    limit 1
    for update;

  if v_invite.id is null then raise exception 'Invitation is invalid, expired or revoked.'; end if;

  if exists (
    select 1 from public.gigmate_invite_access
    where event_id = p_event_id and user_id = v_user
  ) then return true; end if;

  if v_invite.uses_count >= v_invite.max_uses then raise exception 'This invitation has reached its guest limit.'; end if;

  insert into public.gigmate_invite_access(event_id, user_id, invite_id)
    values (p_event_id, v_user, v_invite.id)
    on conflict (event_id, user_id) do nothing;
  update public.gigmate_invites set uses_count = uses_count + 1 where id = v_invite.id;
  return true;
end;
$$;

create or replace function public.gigmate_revoke_event_invites(p_event_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'You must be signed in.'; end if;
  if not exists (select 1 from public.gigmate_events where id = p_event_id and owner_id = v_user) then
    raise exception 'Only the event owner can revoke invitations.';
  end if;
  update public.gigmate_invites set revoked_at = now()
    where event_id = p_event_id and revoked_at is null;
  delete from public.gigmate_invite_access where event_id = p_event_id;
  return true;
end;
$$;

revoke all on function public.gigmate_create_event_invite(uuid, integer, integer) from public, anon;
revoke all on function public.gigmate_redeem_event_invite(uuid, text) from public, anon;
revoke all on function public.gigmate_revoke_event_invites(uuid) from public, anon;
grant execute on function public.gigmate_create_event_invite(uuid, integer, integer) to authenticated;
grant execute on function public.gigmate_redeem_event_invite(uuid, text) to authenticated;
grant execute on function public.gigmate_revoke_event_invites(uuid) to authenticated;


-- Revoke guest permissions when an invite-only event is no longer published/invite-only.
create or replace function public.gigmate_cleanup_invites_on_event_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $gigmate_trigger$
begin
  if old.visibility = 'invite_only'
     and (new.visibility <> 'invite_only' or new.status <> 'published') then
    update public.gigmate_invites
      set revoked_at = coalesce(revoked_at, now())
      where event_id = old.id and revoked_at is null;
    delete from public.gigmate_invite_access where event_id = old.id;
  end if;
  return new;
end;
$gigmate_trigger$;

drop trigger if exists gigmate_cleanup_invites_on_event_change on public.gigmate_events;
create trigger gigmate_cleanup_invites_on_event_change
  after update of visibility, status on public.gigmate_events
  for each row execute function public.gigmate_cleanup_invites_on_event_change();

-- Ensure the database's API roles can use the public schema objects.
grant usage on schema public to anon, authenticated;
