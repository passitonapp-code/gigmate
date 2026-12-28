-- Private one-to-one messaging for Gigmate members.
create table if not exists public.gigmate_conversations (
  id uuid primary key default gen_random_uuid(),
  member_one uuid not null references auth.users(id) on delete cascade,
  member_two uuid not null references auth.users(id) on delete cascade,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gigmate_conversations_distinct_members check (member_one <> member_two),
  constraint gigmate_conversations_canonical_pair check (member_one < member_two),
  constraint gigmate_conversations_unique_pair unique (member_one, member_two)
);

create table if not exists public.gigmate_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.gigmate_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists gigmate_conversations_member_one_idx on public.gigmate_conversations(member_one, last_message_at desc);
create index if not exists gigmate_conversations_member_two_idx on public.gigmate_conversations(member_two, last_message_at desc);
create index if not exists gigmate_messages_conversation_created_idx on public.gigmate_messages(conversation_id, created_at);

alter table public.gigmate_conversations enable row level security;
alter table public.gigmate_messages enable row level security;

drop policy if exists "Participants read their conversations" on public.gigmate_conversations;
create policy "Participants read their conversations" on public.gigmate_conversations
  for select to authenticated using (member_one = (select auth.uid()) or member_two = (select auth.uid()));
drop policy if exists "Participants update conversation activity" on public.gigmate_conversations;
create policy "Participants update conversation activity" on public.gigmate_conversations
  for update to authenticated
  using (member_one = (select auth.uid()) or member_two = (select auth.uid()))
  with check (member_one = (select auth.uid()) or member_two = (select auth.uid()));

drop policy if exists "Participants read their messages" on public.gigmate_messages;
create policy "Participants read their messages" on public.gigmate_messages
  for select to authenticated using (
    exists (
      select 1 from public.gigmate_conversations c
      where c.id = conversation_id
        and (c.member_one = (select auth.uid()) or c.member_two = (select auth.uid()))
    )
  );
drop policy if exists "Participants send their own messages" on public.gigmate_messages;
create policy "Participants send their own messages" on public.gigmate_messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.gigmate_conversations c
      where c.id = conversation_id
        and (c.member_one = (select auth.uid()) or c.member_two = (select auth.uid()))
    )
  );

grant select on public.gigmate_conversations to authenticated;
grant update (last_message_at, updated_at) on public.gigmate_conversations to authenticated;
grant select, insert on public.gigmate_messages to authenticated;
grant usage, select on sequence public.gigmate_messages_id_seq to authenticated;

create or replace function public.gigmate_start_conversation(p_other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_one uuid;
  v_two uuid;
  v_conversation_id uuid;
begin
  if v_user is null then raise exception 'Sign in before messaging.'; end if;
  if p_other_user_id is null or p_other_user_id = v_user then raise exception 'Choose another Gigmate member.'; end if;
  if not exists (
    select 1 from public.gigmate_profiles p
    where p.id = p_other_user_id and length(trim(p.display_name)) > 0
  ) then raise exception 'That member profile is unavailable.'; end if;

  v_one := least(v_user, p_other_user_id);
  v_two := greatest(v_user, p_other_user_id);
  insert into public.gigmate_conversations(member_one, member_two)
    values (v_one, v_two)
    on conflict (member_one, member_two) do nothing;
  select id into v_conversation_id
    from public.gigmate_conversations
    where member_one = v_one and member_two = v_two;
  return v_conversation_id;
end;
$$;

revoke all on function public.gigmate_start_conversation(uuid) from public, anon;
grant execute on function public.gigmate_start_conversation(uuid) to authenticated;

create or replace function public.gigmate_touch_conversation_after_message()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  update public.gigmate_conversations
    set last_message_at = new.created_at, updated_at = new.created_at
    where id = new.conversation_id;
  return new;
end;
$$;
revoke all on function public.gigmate_touch_conversation_after_message() from public, anon, authenticated;
drop trigger if exists gigmate_touch_conversation_after_message on public.gigmate_messages;
create trigger gigmate_touch_conversation_after_message
  after insert on public.gigmate_messages
  for each row execute function public.gigmate_touch_conversation_after_message();
