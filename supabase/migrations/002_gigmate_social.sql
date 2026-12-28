-- Gigmate social profiles: profile photos and user-to-user follows.
alter table public.gigmate_profiles add column if not exists avatar_url text;

create table if not exists public.gigmate_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint gigmate_follows_no_self_follow check (follower_id <> following_id)
);
create index if not exists gigmate_follows_following_idx on public.gigmate_follows (following_id, created_at desc);
alter table public.gigmate_follows enable row level security;

drop policy if exists "Gigmate follows are visible to signed-in users" on public.gigmate_follows;
create policy "Gigmate follows are visible to signed-in users"
  on public.gigmate_follows for select to authenticated using (true);
drop policy if exists "Users can follow other members" on public.gigmate_follows;
create policy "Users can follow other members"
  on public.gigmate_follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and follower_id <> following_id);
drop policy if exists "Users can unfollow members" on public.gigmate_follows;
create policy "Users can unfollow members"
  on public.gigmate_follows for delete to authenticated
  using (follower_id = (select auth.uid()));

grant select on public.gigmate_follows to authenticated;
grant insert, delete on public.gigmate_follows to authenticated;
grant usage on schema public to authenticated;

-- Publicly viewable profile images; uploads are restricted to each user's own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gigmate-avatars', 'gigmate-avatars', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Gigmate members upload own avatar" on storage.objects;
create policy "Gigmate members upload own avatar"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'gigmate-avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
