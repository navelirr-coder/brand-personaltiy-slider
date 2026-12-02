-- Studio Haveli — Seed Data for Local / Cloud Testing
-- 1. Replace 'admin@studiohaveli.com' with your Supabase Auth administrator email.
-- 2. Run this after supabase/migrations/001_initial_schema.sql in the Supabase SQL Editor.

insert into public.admin_users (email)
values ('admin@studiohaveli.com')
on conflict (email) do nothing;

-- Test Client Business Credentials:
--   Business name: Green Trends Eco Solutions
--   4-digit PIN:   4829
insert into public.businesses (business_name, business_name_normalized, pin_hash)
values (
  'Green Trends Eco Solutions',
  'green trends eco solutions',
  crypt('4829', gen_salt('bf', 12))
)
on conflict (business_name_normalized) do nothing;
