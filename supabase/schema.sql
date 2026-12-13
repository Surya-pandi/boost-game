-- Run once in the Supabase SQL editor. All access is server-only.
create table if not exists public.profiles (
  id uuid primary key, username text not null check (length(username) between 1 and 20),
  avatar_url text, created_at timestamptz not null default now()
);
create table if not exists public.game_rooms (
  id uuid primary key, room_code text not null, host_id uuid references public.profiles(id),
  status text not null default 'lobby', max_players int not null default 8 check (max_players between 2 and 8), created_at timestamptz not null default now()
);
create table if not exists public.room_players (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references public.game_rooms(id) on delete cascade,
  player_id uuid not null references public.profiles(id), seat_position int not null check (seat_position between 0 and 7),
  is_ready boolean not null default false, connected boolean not null default false,
  unique(room_id,player_id)
);
create table if not exists public.game_sessions (
  id uuid primary key, room_id uuid not null references public.game_rooms(id) on delete cascade,
  status text not null, round_number int not null default 0, current_deadline timestamptz,
  winner_id uuid references public.profiles(id), created_at timestamptz not null default now()
);
create table if not exists public.game_actions (
  id uuid primary key default gen_random_uuid(), session_id uuid not null references public.game_sessions(id) on delete cascade,
  player_id uuid references public.profiles(id), action_type text not null, created_at timestamptz not null default now()
);
create index if not exists game_actions_session_idx on public.game_actions(session_id);
create index if not exists room_players_room_idx on public.room_players(room_id);
create index if not exists game_sessions_room_idx on public.game_sessions(room_id);
alter table public.profiles enable row level security;
alter table public.game_rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.game_sessions enable row level security;
alter table public.game_actions enable row level security;
-- Intentionally no anon/authenticated policies: guest sessions are not Supabase auth users.
-- Only the backend service role writes metadata. No private hands or tokens are stored here.
revoke all on public.profiles, public.game_rooms, public.room_players, public.game_sessions, public.game_actions from anon, authenticated;
