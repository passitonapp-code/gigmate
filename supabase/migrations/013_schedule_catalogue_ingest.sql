-- Start the shared Gigmate catalogue ingestion rotation.
-- The dispatcher processes exactly one location per run, uses only free/licensed
-- feeds, and persists eligible records in gigmate_event_catalogue.
do $$
begin
  if not exists (
    select 1 from cron.job where jobname = 'gigmate-catalogue-ingest'
  ) then
    perform cron.schedule(
      'gigmate-catalogue-ingest',
      '*/5 * * * *',
      'select public.gigmate_dispatch_catalogue_ingest();'
    );
  end if;
end
$$;
