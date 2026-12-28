-- Venue specials are now sourced by Gigmate's location-based search.
-- Members should not be able to post their own venue offers in Community.
drop policy if exists "Members can publish venue specials" on public.gigmate_venue_specials;
revoke insert (owner_id, venue_name, city, country, title, offer_text, details, valid_until, website_url)
  on public.gigmate_venue_specials from anon, authenticated;
