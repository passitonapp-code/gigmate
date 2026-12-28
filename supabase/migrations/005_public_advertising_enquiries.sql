alter table public.gigmate_ad_enquiries alter column owner_id drop not null;

drop policy if exists "Members can send advertiser enquiries" on public.gigmate_ad_enquiries;
drop policy if exists "Anyone can send advertiser enquiries" on public.gigmate_ad_enquiries;
create policy "Anyone can send advertiser enquiries"
  on public.gigmate_ad_enquiries for insert to anon, authenticated
  with check (
    (owner_id is null and (select auth.uid()) is null)
    or
    (owner_id is not null and owner_id = (select auth.uid()))
  );

grant insert (owner_id, business_name, contact_email, website_url, placement, budget, message)
  on public.gigmate_ad_enquiries to anon, authenticated;
