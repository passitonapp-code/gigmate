-- Preserve Suumer's original publisher URL separately from its required event-page link.
-- The event card opens the Suumer page; ORIGINAL SOURCE opens the page Suumer checked.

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
    where provider in ('jambase', 'bandsintown', 'songkick')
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
      'sourceUrl', case when provider = 'suumer' then nullif(event_url,'') else null end,
      'description', description,
      'image', image_url,
      'sourceName', case provider
        when 'allevents' then 'AllEvents'
        when 'bandsintown' then 'Bandsintown'
        when 'songkick' then 'Songkick'
        when 'ticketsdev' then 'Tickets.dev'
        when 'suumer' then 'Suumer'
        else initcap(provider)
      end,
      'sourceInfoUrl', case provider
        when 'allevents' then 'https://allevents.in'
        when 'bandsintown' then 'https://www.bandsintown.com'
        when 'songkick' then 'https://www.songkick.com'
        when 'ticketsdev' then 'https://tickets.dev/events-api'
        when 'suumer' then 'https://suumer.com/data-terms'
        else null
      end
    ) order by event_date asc, starts_at asc nulls last, title asc)
    from page
  ), '[]'::jsonb)
);
$function$;

revoke all on function public.gigmate_search_event_catalogue(text,text,text,date,date,integer,integer) from public, anon, authenticated;
grant execute on function public.gigmate_search_event_catalogue(text,text,text,date,date,integer,integer) to service_role;
