# Gigmate central event catalogue — activation guide

## Current status

The central event catalogue and search layer are deployed in the live Supabase project:

- public.gigmate_event_catalogue stores normalized events from multiple sources.
- public.gigmate_event_sync_state stores importer cursors and progress.
- public.gigmate_search_event_catalogue searches artist, event, venue, city, genre and date.
- search-open-events uses the central catalogue after an approved provider's initial import completes.
- ingest-jambase-catalogue is deployed, but it is hard-disabled until Gigmate has written commercial approval and its production key.
- ingest-event-catalogue is deployed for an AllEvents Enterprise batch feed.
- The app supports JamBase and AllEvents source attribution.

A database test with a temporary Megadeth / Perth / Metal event passed the artist + city + genre search, and the test record was removed.

The real catalogue is currently empty. No paid provider key, commercial agreement or scheduled import has been activated. Nothing has been switched on that will start a paid API feed.

## Which provider should be pursued first?

### JamBase Data — best match for music discovery

JamBase's API is purpose-built for concerts and festivals. It contains performer line-ups, artist genres, venues, cities, event links and ticket offers. Search supports artistName, event title, venueName and geographic filters.

Its public prices are USD: Startup 20,000 calls/month at US$500/month billed annually (or US$600 monthly); Pro 50,000 calls/month at US$1,500/month billed annually; Pro+ 150,000 calls/month at US$2,500/month billed annually; Enterprise is custom. Enterprise provides custom request quotas, rate limits, SLA and possible bulk data delivery. A full global initial import needs a carefully costed Enterprise quote; do not assume Startup's 20,000 monthly calls are enough.

Critical licence condition: JamBase's Commercial API Terms prohibit a competing concert/event data service or substitute dataset. Gigmate is a consumer concert-discovery app, so its use may fall within that restriction. Obtain written permission / an explicit contract exception for Gigmate before activating the feed. The deployed importer has a hard gate: it refuses to call JamBase unless JAMBASE_COMMERCIAL_USE_APPROVED is exactly YES.

### AllEvents — possible additional broad event source

AllEvents' Enterprise Events in Batch API supports up to 1,000 records per call, cursor pagination and updated_after sync. It does not document a dedicated performer / artist field or a music-only batch filter. It may supplement JamBase if AllEvents confirms worldwide coverage, commercial storage and display rights, relevant music categorisation and affordable initial-import / update costs.

Do not pay either provider until its coverage, commercial rights, API limits and all costs are confirmed in writing. No provider can guarantee every gig worldwide.

## What has been implemented

1. Provider-neutral Supabase event table with full-text and trigram indexes.
2. Search RPC for artist/event, location, genre and date filters, with duplicate grouping across providers.
3. JamBase server-side importer:
   - paginated initial import, up to 100 records per API page and five pages per invocation;
   - performer / line-up and genre normalization;
   - city, venue, date, venue-local time, ticket link and image normalization;
   - cancellation, deleted and merged-event handling;
   - incremental dateModifiedFrom refresh with a five-minute overlap;
   - importer checkpoint and retry handling;
   - twice-daily update refresh after initial import;
   - hard commercial approval gate.
4. AllEvents server-side importer:
   - up to 1,000 records per batch;
   - cursor storage and changed-event sync;
   - music-related category / text filtering;
   - organiser data stored separately, not falsely labelled as artist.
5. Discover checks the central catalogue first and uses the old provider search only until the initial approved catalogue import completes.

No production events have been imported yet because no provider contract or API key is configured.

## Provider diligence checklist — get written answers before paying

1. Does the contract cover a public, commercial consumer concert-discovery app named Gigmate?
2. Can Gigmate keep a synced server-side copy and display artist, title, date, venue, city, image, description and ticket link in public search results?
3. Does the licence permit event discovery/search and user-facing filters, rather than only analytics or internal use?
4. Does it explicitly waive or clarify any restriction on competing concert/event data services or substitute catalogues?
5. Which countries and cities are covered? How are Australia, New Zealand, Asia, Europe and smaller regional cities covered?
6. Are pubs, bars, clubs, free shows, festivals and independent artists included? Which sources provide listings?
7. What are the monthly quotas, burst/steady limits, initial-import allowance, update-sync allowance, overages, data-feed options and total cost?
8. Is one million registered users and a specified peak concurrent search rate permitted? Is the licence based on event volume, API calls, monthly active users or another metric?
9. What attribution, image-use, retention and deletion requirements apply?
10. Can the provider provide sample exports for Melbourne, Brisbane, a regional Australian city, London and Singapore before a contract?

Do not interpret marketing totals like “millions of events” or “tens of thousands of cities” as a guarantee that every local gig is included.

## Activate JamBase only after written approval

### 1. Add the Edge Function secrets

In Supabase Dashboard, open the Gigmate project zwkwvvgjuqqtsvztsthm, then **Edge Functions → Secrets**.

Add:

| Secret name | Value |
|---|---|
| JAMBASE_API_KEY | Production JamBase v3 API key. |
| JAMBASE_COMMERCIAL_USE_APPROVED | Exactly YES, but only after written approval / exception for Gigmate's event-discovery use. |
| EVENT_CATALOGUE_INGEST_SECRET | A new random secret of at least 32 characters. Generate it in a password manager. |

Do not put any of these values in GitHub, app.js, index.html or supabase-config.js. Do not paste them into a chat.

### 2. Store the schedule credentials in Supabase Vault

The cron job uses the same private importer secret to call the Edge Function. In Supabase SQL Editor, run these statements once. Replace the placeholder with the exact same random secret saved as EVENT_CATALOGUE_INGEST_SECRET.

    select vault.create_secret(
      'https://zwkwvvgjuqqtsvztsthm.supabase.co',
      'gigmate_project_url'
    );

    select vault.create_secret(
      'PASTE_THE_SAME_RANDOM_INGEST_SECRET_HERE',
      'gigmate_event_ingest_secret'
    );

The second value must match the Edge Function secret character-for-character. Do not store the JamBase API key in Vault for this cron job; the importer reads the key from Edge Function Secrets.

### 3. Schedule the JamBase importer

Only run this after the written commercial agreement and both JamBase secrets are in place. Run once:

    select cron.schedule(
      'gigmate-jambase-event-sync',
      '* * * * *',
      $$
      select net.http_post(
        url := (select decrypted_secret
                from vault.decrypted_secrets
                where name = 'gigmate_project_url') || '/functions/v1/ingest-jambase-catalogue',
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

The importer fetches up to five pages of 100 records per invocation during its initial import. It refreshes changed events twice daily after the initial import and does not call JamBase between those update windows. The one-minute cron frequency is suitable only if the Enterprise contract permits the initial-import request rate. Adjust it to the provider's written limits and the agreed quota.

If the cron job already exists, do not create another copy. Check it with:

    select jobid, jobname, schedule, active
    from cron.job
    where jobname = 'gigmate-jambase-event-sync';

### 4. Optional: schedule AllEvents as a second feed

Only if AllEvents separately confirms global coverage and commercial storage/display rights, add ALL_EVENTS_API_KEY in Edge Function Secrets, then run once:

    select cron.schedule(
      'gigmate-allevents-event-sync',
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

This is a separate provider sync. Do not schedule it until its Enterprise coverage, rights and cost are agreed.

### 5. Monitor the import

Check provider sync state and errors:

    select provider, sync_mode, initial_sync_complete, initial_total_pages,
           last_page_at, last_success_at, records_upserted, last_error
    from public.gigmate_event_sync_state
    order by provider;

Check upcoming event volume and locations:

    select count(*) as upcoming_music_events,
           count(distinct country) as countries,
           count(distinct city) as cities,
           min(event_date) as first_event_date,
           max(event_date) as last_event_date
    from public.gigmate_event_catalogue
    where is_music = true and status = 'active'
      and event_date >= current_date;

Discover switches to the central catalogue after at least one approved provider's initial import completes. Verify real searches in Melbourne, Brisbane, a regional Australian city, London and Singapore. A completed sync does not prove every show in those places is covered.

### 6. Stop a schedule

    select cron.unschedule('gigmate-jambase-event-sync');
    select cron.unschedule('gigmate-allevents-event-sync');

## Multiple providers and deduplication

Each approved source gets a separate importer and its own secret. The importer maps events into the same catalogue while preserving provider event IDs. The deduplication key groups listings using normalized title, artist, venue, city and date. The search function chooses the preferred source and the event card retains attribution / ticket links.

Bandsintown, Songkick and direct venue/promoter feeds can be added only when the provider approves the multi-artist commercial use and stored-copy rights. Gigmate Host submissions should cover independent local shows that no upstream feed indexes.

## One million users and completeness

Central ingestion means visitor searches do not multiply the provider API bill. It does not guarantee that the current Supabase deployment can handle one million users or any particular concurrent search load. Measure realistic searches and concurrent traffic, then size database compute, pooling, cache/CDN and potentially a dedicated search service.

No one provider can guarantee every small pub gig or independent show. Multiple licensed feeds plus direct venue/promoter feeds and moderated Gigmate submissions are needed to improve coverage.
