# Gigmate's central event catalogue

## Current implementation status

The central catalogue infrastructure is deployed in the live Supabase project:

- The gigmate_event_catalogue table stores normalized event records from multiple upstream providers.
- Artist, event, venue, city, genre and date searches run against Gigmate's database indexes.
- Identical events from different providers are grouped by a common deduplication key.
- The gigmate_event_sync_state table stores provider cursors, incremental-update cursors and sync status.
- ingest-event-catalogue is a separate server-only AllEvents batch importer.
- search-open-events first checks the central catalogue. Once the initial AllEvents import is complete, Discover searches the local catalogue instead of calling event providers for each visitor.
- The current Tickets.dev and city-specific AllEvents search code remains as a temporary fallback until the first central import completes.

**The catalogue is not populated yet.** AllEvents' bulk Batch API is Enterprise-only. No AllEvents Enterprise key or commercial coverage agreement is configured in this project. The free trial does not include the batch endpoint, so do not waste time creating a free trial key for this architecture.

## The provider contract Gigmate needs

Before paying, obtain written confirmation from AllEvents that the selected Enterprise plan provides all of the following:

1. Worldwide / all-cities coverage, not a limited list of countries, states or cities.
2. The Events in Batch endpoint, with the 1,000-record batch size and incremental cursor access.
3. Permission for Gigmate to keep a server-side searchable copy, cache and display event records to users of a commercial consumer app.
4. Permission to show the event title, artist, date, venue/city, description, images and event/ticket links, subject to AllEvents attribution and link requirements.
5. The per-minute and per-day request limits, expected daily credits/cost for the initial import and ongoing changes, and whether a platform with one million registered users is permitted.
6. Whether the global catalogue includes small venues, bars, pubs and independent music events, and what geographical areas or event categories are excluded.

Do not purchase until points 1–5 are confirmed. AllEvents markets a very large catalogue, but no provider can guarantee that it contains every gig that takes place in every city.

## How the architecture works

1. **Provider feeds:** AllEvents is the first bulk source. Further providers such as Bandsintown or Songkick can be added only after they approve multi-artist/commercial access and grant rights to store and display their data.
2. **Scheduled ingestion:** Supabase calls the importer on a schedule. It reads one AllEvents batch of up to 1,000 records, stores the returned cursor, and repeats on later runs until the first catalogue pass is complete. New events use the saved cursor; changed events are refreshed separately using updated_after.
3. **Normalization:** Event fields are mapped into Gigmate's provider-neutral table. The provider event ID is stored as text. A hash of title, artist, venue, city and date groups duplicate listings across providers.
4. **Search:** Discover sends the selected artist, city/country, genre and date range to Gigmate's own search function. Search does not call AllEvents once the initial import is complete.
5. **Attribution:** AllEvents listings display "Data from AllEvents" linked to https://allevents.in. Source attribution is retained per result when more feeds are added.

Member-created public and invite-only events remain in their own tables and are not mixed with private-address data.

## One-time setup after the Enterprise agreement

### 1. Add the two Edge Function secrets

In Supabase Dashboard, open the gigmate-live project, then **Edge Functions → Secrets**.

Add:

| Secret name | Value |
|---|---|
| ALL_EVENTS_API_KEY | The AllEvents Enterprise API key with worldwide coverage and Batch API access. |
| EVENT_CATALOGUE_INGEST_SECRET | A new random secret at least 32 characters long. Generate it in a password manager. Do not use your AllEvents API key here. |

Do not put either secret in GitHub, app.js, index.html, or supabase-config.js. Do not paste them into a chat.

### 2. Store the importer secret in Supabase Vault

The scheduled database job needs the same importer secret to call the Edge Function. In the Supabase SQL Editor, run these statements once, replacing the placeholder with the exact same random secret saved as EVENT_CATALOGUE_INGEST_SECRET:

```sql
select vault.create_secret(
  'https://zwkwvvgjuqqtsvztsthm.supabase.co',
  'gigmate_project_url'
);

select vault.create_secret(
  'PASTE_THE_SAME_RANDOM_INGEST_SECRET_HERE',
  'gigmate_event_ingest_secret'
);
```

The second value must match the Edge Function secret character-for-character. Do not store the AllEvents API key in Vault for this job; the importer reads that key from Edge Function Secrets.

### 3. Schedule the importer

Run this once in the SQL Editor after both Vault secrets exist:

```sql
select cron.schedule(
  'gigmate-event-catalogue-sync',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret
            from vault.decrypted_secrets
            where name = 'gigmate_project_url') || '/functions/v1/ingest-event-catalogue',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-gigmate-ingest-secret',
      (select decrypted_secret
       from vault.decrypted_secrets
       where name = 'gigmate_event_ingest_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
```

The project has pg_cron and pg_net enabled. The job runs one provider batch per minute. Each batch can contain up to 1,000 events. AllEvents reports actual credits_used in its response; monitor the provider portal during the initial sync. Adjust the schedule to the contracted API limits if AllEvents specifies a different interval.

If the job already exists, do not create another copy. Check it with:

```sql
select jobid, jobname, schedule, active
from cron.job
where jobname = 'gigmate-event-catalogue-sync';
```

To stop it:

```sql
select cron.unschedule('gigmate-event-catalogue-sync');
```

### 4. Monitor the import

Check the sync cursor and any provider error:

```sql
select provider, sync_mode, initial_sync_complete,
       last_page_at, last_success_at, records_upserted, last_error
from public.gigmate_event_sync_state
where provider = 'allevents';
```

Check how many upcoming music records have been stored:

```sql
select count(*) as upcoming_music_events,
       count(distinct country) as countries,
       count(distinct city) as cities,
       min(event_date) as first_event_date,
       max(event_date) as last_event_date
from public.gigmate_event_catalogue
where is_music = true and status = 'active'
  and event_date >= current_date;
```

Discover switches to the central catalogue when initial_sync_complete becomes true. Until then, it uses the temporary provider fallback. Check **Edge Functions → ingest-event-catalogue → Logs** if last_error is populated.

## How to add more providers later

Each additional provider needs its own approved API access and importer adapter. The adapter must map approved records into gigmate_event_catalogue with:

- a stable provider name and string provider_event_id;
- the same date, city, artist, venue and title fields;
- a normalized dedupe_key so duplicate listings collapse into one search result;
- provider_updated_at and last_seen_at for update tracking.

The search function already supports provider-neutral rows and selects the preferred provider record when duplicate events are found. The AllEvents adapter is the only production ingestion adapter deployed today; Bandsintown and Songkick are not connected until their data-use permissions are approved.

## Important limits

- **One million users is an application scaling target, not a capacity promise from an event API.** Central ingestion removes per-user upstream API calls. It does not by itself prove that the current Supabase plan can serve one million users or a particular concurrent search load. That needs representative load testing and, as usage grows, upgraded database compute, pooling/caching and potentially a dedicated search service.
- **Every event cannot be guaranteed.** Events absent from the upstream feeds will be absent from the catalogue. Small pub gigs, local bands and free shows often need direct venue/organizer feeds and Gigmate's own public event submissions.
- **Do not scrape sites that forbid commercial reuse.** A feed must permit storage, caching and public display in Gigmate.
- **Do not remove TICKETS_DEV_API_KEY yet.** It remains a temporary fallback until the AllEvents initial import has completed and has been tested in multiple cities.
