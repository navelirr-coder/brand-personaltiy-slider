-- Studio Haveli — Migration 002: Allow verified administrator deletion of businesses and cascaded assessments

alter table public.assessments
  drop constraint if exists assessments_business_id_fkey;

alter table public.assessments
  add constraint assessments_business_id_fkey
  foreign key (business_id)
  references public.businesses(id)
  on delete cascade;

drop policy if exists "admin_delete_businesses" on public.businesses;
create policy "admin_delete_businesses"
  on public.businesses
  for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "admin_delete_assessments" on public.assessments;
create policy "admin_delete_assessments"
  on public.assessments
  for delete
  to authenticated
  using (public.is_admin());
