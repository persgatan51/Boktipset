-- Boktipset: en profil per användare (hylla, favoritförfattare, stil, tips, feedback, Gemini-nyckel) som jsonb
create table if not exists public.bt_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.bt_profiles enable row level security;
create policy "own boktipset profile" on public.bt_profiles for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.bt_profiles to authenticated;
revoke all on public.bt_profiles from anon;
grant all on public.bt_profiles to service_role;
