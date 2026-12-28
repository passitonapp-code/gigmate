drop policy if exists "Gigmate owner reads ad enquiries" on public.gigmate_ad_enquiries;
create policy "Gigmate owner reads ad enquiries"
  on public.gigmate_ad_enquiries for select to authenticated
  using ((select auth.uid()) = '3bb7e59d-77cf-4978-b541-e75bb517ba21'::uuid);
grant select on public.gigmate_ad_enquiries to authenticated;
