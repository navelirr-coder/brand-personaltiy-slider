-- Studio Haveli — Brand Personality Assessment Portal
-- Migration 001: Initial schema, validation constraints, RLS, atomic RPCs, and Realtime

create extension if not exists pgcrypto;

-- 1. Administrator allowlist table (used alongside Supabase Auth app_metadata.role = 'admin')
create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);

-- 2. Businesses table
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  business_name_normalized text not null unique,
  pin_hash text not null,
  is_active boolean not null default true,
  reference_values jsonb not null default '{
    "elite_mass_appeal": 64,
    "serious_playful": 35,
    "unconventional_ai_conventional": 68,
    "trustworthy_experimental": 36,
    "traditional_futuristic": 38,
    "analytical_intuitive": 62,
    "affordable_expensive": 37,
    "adventure_safety": 65,
    "calm_dynamic": 39,
    "subtle_bright": 61,
    "casual_elegant": 40,
    "high_tech_human_centric": 34
  }'::jsonb,
  created_at timestamptz not null default now(),
  last_updated timestamptz not null default now()
);

create index if not exists idx_businesses_last_updated
  on public.businesses (last_updated desc);

-- 3. Server-side validation helper for all 12 personality spectrums (0..100)
create or replace function public.validate_slider_values(payload jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  required_keys text[] := array[
    'elite_mass_appeal',
    'serious_playful',
    'unconventional_ai_conventional',
    'trustworthy_experimental',
    'traditional_futuristic',
    'analytical_intuitive',
    'affordable_expensive',
    'adventure_safety',
    'calm_dynamic',
    'subtle_bright',
    'casual_elegant',
    'high_tech_human_centric'
  ];
  k text;
  entry jsonb;
  ideal_val numeric;
  current_val numeric;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then
    return false;
  end if;

  foreach k in array required_keys loop
    if not (payload ? k) then
      return false;
    end if;

    entry := payload -> k;
    if jsonb_typeof(entry) <> 'object' then
      return false;
    end if;

    if not (entry ? 'ideal') or not (entry ? 'current') then
      return false;
    end if;

    if jsonb_typeof(entry -> 'ideal') <> 'number'
       or jsonb_typeof(entry -> 'current') <> 'number' then
      return false;
    end if;

    ideal_val := (entry ->> 'ideal')::numeric;
    current_val := (entry ->> 'current')::numeric;

    if ideal_val < 0 or ideal_val > 100 or current_val < 0 or current_val > 100 then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

-- 4. Assessments table (immutable versioned history)
create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  version_number integer not null check (version_number >= 1),
  slider_values jsonb not null check (public.validate_slider_values(slider_values)),
  created_at timestamptz not null default now(),
  created_by text not null default 'client',
  constraint assessments_business_version_unique unique (business_id, version_number)
);

create index if not exists idx_assessments_business_version
  on public.assessments (business_id, version_number desc);

-- 5. Persistent authentication rate-limiting & temporary lockout table
create table if not exists public.auth_rate_limits (
  rate_key text primary key,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_attempt_at timestamptz not null default now()
);

-- 6. Admin verification helper (evaluates JWT app_metadata.role or admin_users allowlist)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.role() = 'authenticated'
    and (
      coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
      or exists (
        select 1
        from public.admin_users a
        where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
    );
$$;

-- 7. Row Level Security (RLS)
alter table public.admin_users enable row level security;
alter table public.businesses enable row level security;
alter table public.assessments enable row level security;
alter table public.auth_rate_limits enable row level security;

-- Admin-only authenticated policies (anon has zero access)
drop policy if exists "admin_read_admin_users" on public.admin_users;
create policy "admin_read_admin_users"
  on public.admin_users
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "admin_select_businesses" on public.businesses;
create policy "admin_select_businesses"
  on public.businesses
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "admin_insert_businesses" on public.businesses;
create policy "admin_insert_businesses"
  on public.businesses
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "admin_update_businesses" on public.businesses;
create policy "admin_update_businesses"
  on public.businesses
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin_select_assessments" on public.assessments;
create policy "admin_select_assessments"
  on public.assessments
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "admin_insert_assessments" on public.assessments;
create policy "admin_insert_assessments"
  on public.assessments
  for insert
  to authenticated
  with check (public.is_admin());

-- auth_rate_limits is strictly server-only (service_role bypasses RLS; no public/authenticated policies)

-- 8. Atomic assessment save RPC (creates next version + updates businesses.last_updated in one transaction)
create or replace function public.save_business_assessment(
  p_business_id uuid,
  p_slider_values jsonb,
  p_created_by text default 'client'
)
returns table (
  id uuid,
  business_id uuid,
  version_number integer,
  slider_values jsonb,
  created_at timestamptz,
  created_by text,
  business_last_updated timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active boolean;
  v_next_version integer;
  v_now timestamptz := now();
  v_assessment public.assessments%rowtype;
begin
  if not public.validate_slider_values(p_slider_values) then
    raise exception 'Invalid slider_values payload';
  end if;

  select b.is_active
    into v_active
  from public.businesses b
  where b.id = p_business_id
  for update;

  if not found then
    raise exception 'Business not found';
  end if;

  if p_created_by = 'client' and not v_active then
    raise exception 'Business account is inactive';
  end if;

  select coalesce(max(a.version_number), 0) + 1
    into v_next_version
  from public.assessments a
  where a.business_id = p_business_id;

  insert into public.assessments (
    business_id,
    version_number,
    slider_values,
    created_at,
    created_by
  )
  values (
    p_business_id,
    v_next_version,
    p_slider_values,
    v_now,
    coalesce(nullif(trim(p_created_by), ''), 'client')
  )
  returning * into v_assessment;

  update public.businesses
     set last_updated = v_now
   where businesses.id = p_business_id;

  return query
  select
    v_assessment.id,
    v_assessment.business_id,
    v_assessment.version_number,
    v_assessment.slider_values,
    v_assessment.created_at,
    v_assessment.created_by,
    v_now;
end;
$$;

revoke all on function public.save_business_assessment(uuid, jsonb, text) from public;
grant execute on function public.save_business_assessment(uuid, jsonb, text) to service_role;

-- 9. Enable Supabase Realtime on businesses and assessments
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'businesses'
  ) then
    alter publication supabase_realtime add table public.businesses;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'assessments'
  ) then
    alter publication supabase_realtime add table public.assessments;
  end if;
end;
$$;
