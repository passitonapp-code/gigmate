-- Expand Live Music Locator ingestion across its supported Victorian regions.
-- These are region names accepted by searchLiveMusicLocator(), not individual venues.
insert into public.gigmate_catalogue_ingest_locations (location, country, priority) values
  ('Geelong & the Bellarine', 'Australia', 2),
  ('Goldfields', 'Australia', 2),
  ('Great Ocean Road', 'Australia', 2),
  ('High Country', 'Australia', 2),
  ('Murray', 'Australia', 2),
  ('Grampians', 'Australia', 2),
  ('Gippsland', 'Australia', 2),
  ('Phillip Island', 'Australia', 2),
  ('Daylesford and the Macedon Ranges', 'Australia', 2),
  ('Mornington Peninsula', 'Australia', 2),
  ('Yarra Valley', 'Australia', 2),
  ('Yarra Valley & Dandenong Ranges', 'Australia', 2)
on conflict (location) do update set
  country = excluded.country,
  priority = least(public.gigmate_catalogue_ingest_locations.priority, excluded.priority),
  active = true,
  updated_at = now();
