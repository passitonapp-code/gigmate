create or replace function public.gigmate_apply_artist_genre_tags()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
declare
  event_text text;
  indie_pattern constant text := '(old[[:space:]]+mervs|pacific[[:space:]]+avenue|royel[[:space:]]+otis|the[[:space:]]+rions|teenage[[:space:]]+dads|ball[[:space:]]+park[[:space:]]+music|the[[:space:]]+grogans|hockey[[:space:]]+dad|ruby[[:space:]]+fields|among[[:space:]]+the[[:space:]]+restless|cousin[[:space:]]+tony|the[[:space:]]+blue[[:space:]]+wrens|swivelhead|fluorescent[[:space:]]+adolescents|space[[:space:]]*&[[:space:]]*ages)';
  rock_pattern constant text := '(grinspoon|jet|cosmic[[:space:]]+psychos|the[[:space:]]+meanies|hard-ons|stone[[:space:]]+temple[[:space:]]+pilots|icehouse|fleetwood[[:space:]]+mac|mark[[:space:]]+seymour|the[[:space:]]+saints|the[[:space:]]+supersuckers|nashville[[:space:]]+pussy|nine[[:space:]]+pound[[:space:]]+hammer|schizophonics|pantera|pearl[[:space:]]+jam|peter[[:space:]]+&[[:space:]]+the[[:space:]]+test[[:space:]]+tube[[:space:]]+babies|teenage[[:space:]]+bottlerocket|total[[:space:]]+chaos|snake[[:space:]]+bite[[:space:]]+whisky|knocked[[:space:]]+loose|thornhill|the[[:space:]]+oils|the[[:space:]]+vandastruts|the[[:space:]]+blink[[:space:]]+182|green[[:space:]]+day|the[[:space:]]+pearl[[:space:]]+jam[[:space:]]+experience|the[[:space:]]+australian[[:space:]]+pantera|the[[:space:]]+worm[[:space:]]+turns|rage[[:space:]]+rebellion|the[[:space:]]+party[[:space:]]+boys|the[[:space:]]+chordroys|swivelhead|ocean[[:space:]]+sleeper|among[[:space:]]+the[[:space:]]+restless)';
begin
  if coalesce(new.is_music, false) is not true then return new; end if;
  event_text := lower(concat_ws(' ', new.artist, new.title, new.description));
  if event_text ~ indie_pattern then
    new.genre := 'Indie / Alternative';
    new.categories := array(
      select distinct lower(btrim(tag))
      from unnest(coalesce(new.categories, '{}'::text[]) || array['indie','alternative','rock']) as tags(tag)
      where btrim(tag) <> ''
    );
  elsif event_text ~ rock_pattern then
    if coalesce(btrim(new.genre),'') = '' or lower(btrim(new.genre)) in ('music','live music','rock music') then
      new.genre := 'Rock';
    end if;
    new.categories := array(
      select distinct lower(btrim(tag))
      from unnest(coalesce(new.categories, '{}'::text[]) || array['rock']) as tags(tag)
      where btrim(tag) <> ''
    );
  end if;
  return new;
end;
$$;

drop trigger if exists gigmate_artist_genre_tags on public.gigmate_event_catalogue;
create trigger gigmate_artist_genre_tags
before insert or update on public.gigmate_event_catalogue
for each row execute function public.gigmate_apply_artist_genre_tags();

CREATE OR REPLACE FUNCTION public.gigmate_search_event_catalogue(p_query text, p_location text, p_genre text, p_start_date date, p_end_date date, p_limit integer DEFAULT 100, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_catalog'
AS $function$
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
      or (
        lower(regexp_replace(btrim(p_genre), '[[:space:]]', '', 'g')) in ('indie/alternative','indie','alternative')
        and (
          lower(coalesce(e.genre,'')) ~ '(indie|alternative|alt.?rock|garage rock|indie rock|indie pop)'
          or lower(array_to_string(e.categories,' ')) ~ '(indie|alternative|alt.?rock|garage rock)'
          or lower(coalesce(e.title,'') || ' ' || coalesce(e.artist,'') || ' ' || coalesce(e.description,'')) ~ '(indie|alternative|alt.?rock|garage rock)'
        )
      )
      or (
        lower(btrim(p_genre)) not in ('indie / alternative','indie','alternative')
        and (
          lower(coalesce(e.genre,'')) like '%' || lower(btrim(p_genre)) || '%'
          or lower(array_to_string(e.categories,' ')) like '%' || lower(btrim(p_genre)) || '%'
          or lower(coalesce(e.title,'') || ' ' || coalesce(e.artist,'') || ' ' || coalesce(e.description,'')) like '%' || lower(btrim(p_genre)) || '%'
        )
      )
    )
    and (
      coalesce(nullif(lower(btrim(p_location)), ''), 'anywhere') = 'anywhere'
      or not exists (
        select 1
        from regexp_split_to_table(lower(btrim(p_location)), ',') as term(value)
        where btrim(term.value) <> ''
          and not (
            lower(concat_ws(' ', e.city, e.region, e.country)) like '%' || btrim(term.value) || '%'
            or case btrim(term.value)
              when 'australia' then lower(coalesce(e.country,'')) in ('australia','au')
              when 'au' then lower(coalesce(e.country,'')) in ('australia','au')
              when 'united kingdom' then lower(coalesce(e.country,'')) in ('united kingdom','great britain','uk','gb')
              when 'great britain' then lower(coalesce(e.country,'')) in ('united kingdom','great britain','uk','gb')
              when 'uk' then lower(coalesce(e.country,'')) in ('united kingdom','great britain','uk','gb')
              when 'gb' then lower(coalesce(e.country,'')) in ('united kingdom','great britain','uk','gb')
              when 'united states' then lower(coalesce(e.country,'')) in ('united states','united states of america','usa','us')
              when 'united states of america' then lower(coalesce(e.country,'')) in ('united states','united states of america','usa','us')
              when 'usa' then lower(coalesce(e.country,'')) in ('united states','united states of america','usa','us')
              when 'us' then lower(coalesce(e.country,'')) in ('united states','united states of america','usa','us')
              when 'new zealand' then lower(coalesce(e.country,'')) in ('new zealand','nz')
              when 'nz' then lower(coalesce(e.country,'')) in ('new zealand','nz')
              when 'canada' then lower(coalesce(e.country,'')) in ('canada','ca')
              when 'ca' then lower(coalesce(e.country,'')) in ('canada','ca')
              when 'ireland' then lower(coalesce(e.country,'')) in ('ireland','ie')
              when 'ie' then lower(coalesce(e.country,'')) in ('ireland','ie')
              when 'finland' then lower(coalesce(e.country,'')) in ('finland','fi')
              when 'fi' then lower(coalesce(e.country,'')) in ('finland','fi')
              when 'hong kong' then lower(coalesce(e.country,'')) in ('hong kong','hk')
              when 'hk' then lower(coalesce(e.country,'')) in ('hong kong','hk')
              when 'germany' then lower(coalesce(e.country,'')) in ('germany','de')
              when 'de' then lower(coalesce(e.country,'')) in ('germany','de')
              when 'france' then lower(coalesce(e.country,'')) in ('france','fr')
              when 'fr' then lower(coalesce(e.country,'')) in ('france','fr')
              when 'spain' then lower(coalesce(e.country,'')) in ('spain','es')
              when 'es' then lower(coalesce(e.country,'')) in ('spain','es')
              when 'italy' then lower(coalesce(e.country,'')) in ('italy','it')
              when 'it' then lower(coalesce(e.country,'')) in ('italy','it')
              when 'netherlands' then lower(coalesce(e.country,'')) in ('netherlands','nl')
              when 'nl' then lower(coalesce(e.country,'')) in ('netherlands','nl')
              when 'sweden' then lower(coalesce(e.country,'')) in ('sweden','se')
              when 'se' then lower(coalesce(e.country,'')) in ('sweden','se')
              when 'norway' then lower(coalesce(e.country,'')) in ('norway','no')
              when 'no' then lower(coalesce(e.country,'')) in ('norway','no')
              when 'denmark' then lower(coalesce(e.country,'')) in ('denmark','dk')
              when 'dk' then lower(coalesce(e.country,'')) in ('denmark','dk')
              when 'switzerland' then lower(coalesce(e.country,'')) in ('switzerland','ch')
              when 'ch' then lower(coalesce(e.country,'')) in ('switzerland','ch')
              when 'austria' then lower(coalesce(e.country,'')) in ('austria','at')
              when 'at' then lower(coalesce(e.country,'')) in ('austria','at')
              when 'belgium' then lower(coalesce(e.country,'')) in ('belgium','be')
              when 'be' then lower(coalesce(e.country,'')) in ('belgium','be')
              when 'portugal' then lower(coalesce(e.country,'')) in ('portugal','pt')
              when 'pt' then lower(coalesce(e.country,'')) in ('portugal','pt')
              when 'mexico' then lower(coalesce(e.country,'')) in ('mexico','mx')
              when 'mx' then lower(coalesce(e.country,'')) in ('mexico','mx')
              when 'south africa' then lower(coalesce(e.country,'')) in ('south africa','za')
              when 'za' then lower(coalesce(e.country,'')) in ('south africa','za')
              else false
            end
          )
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
      'sourceUrl', case
        when provider in ('openagenda','goabase','kdj') then nullif(provider_page_url,'')
        when provider = 'suumer' then nullif(event_url,'')
        else null
      end,
      'attributionName', attribution_name,
      'attributionUrl', attribution_url,
      'licenceName', licence_name,
      'licenceUrl', licence_url,
      'updatedAt', provider_updated_at,
      'description', description,
      'sourceRefs', coalesce((
        select jsonb_agg(jsonb_build_object(
          'source', source_ref.provider,
          'sourceEventId', source_ref.provider_event_id,
          'eventUrl', source_ref.event_url,
          'ticketUrl', source_ref.ticket_url,
          'providerPageUrl', source_ref.provider_page_url,
          'attributionName', source_ref.attribution_name,
          'attributionUrl', source_ref.attribution_url,
          'licenceName', source_ref.licence_name,
          'licenceUrl', source_ref.licence_url
        ) order by source_ref.provider)
        from public.gigmate_event_catalogue source_ref
        where source_ref.dedupe_key = page.dedupe_key
          and source_ref.status = 'active'
          and source_ref.is_music = true
      ), '[]'::jsonb),
      'image', image_url,
      'sourceName', case provider
        when 'allevents' then 'AllEvents'
        when 'bandsintown' then 'Bandsintown'
        when 'songkick' then 'Songkick'
        when 'ticketsdev' then 'Tickets.dev'
        when 'headliner' then 'Headliner.guide'
        when 'suumer' then 'Suumer'
        when 'openagenda' then 'OpenAgenda'
        when 'goabase' then 'Goabase'
        when 'kdj' then 'K-DJ.jp'
        else initcap(provider)
      end,
      'sourceInfoUrl', case provider
        when 'allevents' then 'https://allevents.in'
        when 'bandsintown' then 'https://www.bandsintown.com'
        when 'songkick' then 'https://www.songkick.com'
        when 'ticketsdev' then 'https://tickets.dev/events-api'
        when 'headliner' then 'https://headliner.guide/feeds'
        when 'suumer' then 'https://suumer.com/data-terms'
        when 'openagenda' then 'https://developers.openagenda.com/licence/'
        when 'goabase' then 'https://www.goabase.net/en/api/party/'
        when 'kdj' then 'https://k-dj.jp/API.md'
        else null
      end
    ) order by event_date asc, starts_at asc nulls last, title asc)
    from page
  ), '[]'::jsonb)
);
$function$
;

update public.gigmate_event_catalogue
set updated_at = now()
where is_music = true and status = 'active' and event_date >= current_date
and lower(concat_ws(' ', artist, title, description)) ~
'(old[[:space:]]+mervs|pacific[[:space:]]+avenue|royel[[:space:]]+otis|the[[:space:]]+rions|teenage[[:space:]]+dads|ball[[:space:]]+park[[:space:]]+music|the[[:space:]]+grogans|hockey[[:space:]]+dad|ruby[[:space:]]+fields|among[[:space:]]+the[[:space:]]+restless|cousin[[:space:]]+tony|the[[:space:]]+blue[[:space:]]+wrens|swivelhead|fluorescent[[:space:]]+adolescents|space[[:space:]]*&[[:space:]]*ages|grinspoon|jet|cosmic[[:space:]]+psychos|the[[:space:]]+meanies|hard-ons|stone[[:space:]]+temple[[:space:]]+pilots|icehouse|fleetwood[[:space:]]+mac|mark[[:space:]]+seymour|the[[:space:]]+saints|the[[:space:]]+supersuckers|nashville[[:space:]]+pussy|nine[[:space:]]+pound[[:space:]]+hammer|schizophonics|pantera|pearl[[:space:]]+jam|peter[[:space:]]+&[[:space:]]+the[[:space:]]+test[[:space:]]+tube[[:space:]]+babies|teenage[[:space:]]+bottlerocket|total[[:space:]]+chaos|snake[[:space:]]+bite[[:space:]]+whisky|knocked[[:space:]]+loose|thornhill|the[[:space:]]+oils|the[[:space:]]+vandastruts|the[[:space:]]+blink[[:space:]]+182|green[[:space:]]+day|the[[:space:]]+pearl[[:space:]]+jam[[:space:]]+experience|the[[:space:]]+australian[[:space:]]+pantera|the[[:space:]]+worm[[:space:]]+turns|rage[[:space:]]+rebellion|the[[:space:]]+party[[:space:]]+boys|the[[:space:]]+chordroys|ocean[[:space:]]+sleeper)';
