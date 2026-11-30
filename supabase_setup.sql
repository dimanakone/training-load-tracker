-- Supabase setup for Трекер нагрузки (user_data + coach_links + RLS)

-- 1. User training & health data
create table if not exists public.user_data (
  user_id uuid not null references auth.users(id) on delete cascade,
  data_key text not null,
  data_value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, data_key)
);

alter table public.user_data enable row level security;
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.user_data to authenticated;

drop policy if exists "own_user_data" on public.user_data;
create policy "own_user_data"
on public.user_data
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- 2. Coach-Athlete access links
create table if not exists public.coach_links (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references auth.users(id) on delete cascade,
  athlete_name text,
  athlete_email text,
  invite_code text,
  coach_email text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  unique (athlete_id, coach_email)
);

alter table public.coach_links enable row level security;
grant select, insert, update, delete on table public.coach_links to authenticated;

drop policy if exists "athlete_manage_coach_links" on public.coach_links;
create policy "athlete_manage_coach_links"
on public.coach_links
for all
to authenticated
using (auth.uid() = athlete_id)
with check (auth.uid() = athlete_id);

drop policy if exists "coach_read_own_links" on public.coach_links;
create policy "coach_read_own_links"
on public.coach_links
for select
to authenticated
using (lower(coach_email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 3. Allow coaches to read linked athletes' user_data
drop policy if exists "coach_read_athlete_data" on public.user_data;
create policy "coach_read_athlete_data"
on public.user_data
for select
to authenticated
using (
  exists (
    select 1 from public.coach_links cl
    where cl.athlete_id = user_data.user_id
      and lower(cl.coach_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and cl.status = 'active'
  )
);

-- 4. External integrations (Strava OAuth tokens, managed by Vercel /api/*)
create table if not exists public.user_integrations (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  athlete_id text,
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.user_integrations enable row level security;

grant select, insert, update, delete on table public.user_integrations to service_role;

-- 5. Dedicated workouts table (1 row per workout for fast queries & conflict-free multi-device sync)
create table if not exists public.workouts (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  date text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_workouts_user_date on public.workouts (user_id, date desc);

alter table public.workouts enable row level security;
grant select, insert, update, delete on table public.workouts to authenticated;
grant select, insert, update, delete on table public.workouts to service_role;

drop policy if exists "own_workouts" on public.workouts;
create policy "own_workouts"
on public.workouts
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "coach_read_athlete_workouts" on public.workouts;
create policy "coach_read_athlete_workouts"
on public.workouts
for select
to authenticated
using (
  exists (
    select 1 from public.coach_links cl
    where cl.athlete_id = workouts.user_id
      and lower(cl.coach_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and cl.status = 'active'
  )
);
