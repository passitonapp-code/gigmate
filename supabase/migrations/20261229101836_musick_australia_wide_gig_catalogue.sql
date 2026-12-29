insert into public.gigmate_event_sync_state (
  provider, sync_mode, initial_sync_complete, records_upserted, updated_at
)
values ('musick-au', 'initial', false, 0, now())
on conflict (provider) do nothing;

create or replace function public.gigmate_dispatch_musick_au()
returns bigint
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'net', 'vault'
as $function$
declare
  selected_provider text;
  ingest_token text;
  request_id bigint;
begin
  select provider
    into selected_provider
  from public.gigmate_event_sync_state
  where provider = 'musick-au'
    and (sync_lock_until is null or sync_lock_until < now())
    and (retry_after_at is null or retry_after_at < now())
    and (last_success_at is null or last_success_at < now() - interval '23 hours')
  limit 1
  for update skip locked;

  if selected_provider is null then
    return null;
  end if;

  select s.decrypted_secret
    into ingest_token
  from vault.decrypted_secrets s
  where s.name = 'gigmate_ingest_token'
  order by s.created_at desc
  limit 1;

  if ingest_token is null or ingest_token = '' then
    update public.gigmate_event_sync_state
      set last_error = 'Missing Vault secret gigmate_ingest_token',
          sync_lock_until = null,
          retry_after_at = now() + interval '23 hours',
          updated_at = now()
    where provider = 'musick-au';
    return null;
  end if;

  update public.gigmate_event_sync_state
    set sync_lock_until = now() + interval '15 minutes',
        retry_after_at = now() + interval '23 hours',
        last_error = null,
        updated_at = now()
  where provider = 'musick-au';

  request_id := net.http_post(
    url := 'https://zwkwvvgjuqqtsvztsthm.supabase.co/functions/v1/search-open-events',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-gigmate-ingest-token', ingest_token
    ),
    body := jsonb_build_object(
      'musickBulkMode', true,
      'startDate', to_char(current_date, 'YYYY-MM-DD'),
      'endDate', to_char(current_date + 365, 'YYYY-MM-DD')
    ),
    timeout_milliseconds := 120000
  );

  return request_id;
end;
$function$;

revoke all on function public.gigmate_dispatch_musick_au() from public, anon, authenticated;

do $block$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'gigmate-musick-au-sync'
  limit 1;

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'gigmate-musick-au-sync',
    '0 18 * * *',
    'select public.gigmate_dispatch_musick_au();'
  );
end
$block$;
