-- ConnectGRC Supabase (PostgreSQL) Schema
-- 실전 배포 시 Supabase SQL Editor에서 실행하여 테이블과 Realtime을 활성화합니다.

create table if not exists users (
  id text primary key,
  name text not null,
  nickname text not null,
  avatar_color text not null default '#FF4D2E',
  watch_brand text not null default 'garmin', -- garmin | samsung | apple | none
  role text not null default 'member',        -- admin | member
  resting_hr int default 54,
  max_hr int default 190,
  weekly_goal_km numeric(5,1) default 25.0,
  created_at timestamptz default now()
);

create table if not exists races (
  id text primary key,
  title text not null,
  race_date text not null,
  location_name text not null default '구미 낙동강 체육공원',
  start_mode text not null default 'hybrid',  -- gun_sync | individual | hybrid
  status text not null default 'open',        -- open | countdown | running | finished
  gun_started_at timestamptz,
  created_by text references users(id),
  created_at timestamptz default now()
);

create table if not exists workouts (
  id text primary key,
  user_id text not null references users(id),
  sport_type text not null,                   -- running | trail | walking | weight
  title text not null,
  source text not null default 'app_gps',     -- app_gps | gpx_import | tcx_import | fit_import | manual
  started_at timestamptz not null,
  duration_sec int not null,
  distance_km numeric(6,2) not null default 0,
  avg_pace_sec int default 0,
  avg_hr int,
  max_hr int,
  avg_cadence int,
  elevation_gain_m numeric(6,1) default 0,
  calories int default 0,
  steps int default 0,
  hr_zones_sec jsonb default '[0,0,0,0,0]',
  splits jsonb default '[]',
  route_points jsonb default '[]',
  weight_notes jsonb,
  created_at timestamptz default now()
);

create table if not exists race_entries (
  id text primary key,
  race_id text not null references races(id) on delete cascade,
  user_id text not null references users(id),
  category text not null,                     -- 5K | 10K
  status text not null default 'checked_in',  -- checked_in | running | finished | needs_review
  started_at timestamptz,
  finished_at timestamptz,
  gun_elapsed_ms int,
  net_elapsed_ms int,
  measured_distance_km numeric(6,3) default 0,
  current_pace_sec int default 0,
  current_hr int,
  current_cadence int,
  is_pb boolean default false,
  previous_best_ms int,
  workout_id text references workouts(id),
  updated_at timestamptz default now(),
  unique(race_id, user_id)
);

create table if not exists feed_posts (
  id text primary key,
  user_id text not null references users(id),
  workout_id text references workouts(id) on delete set null,
  caption text not null,
  photo_url text,
  show_route_overlay boolean default true,
  reactions jsonb default '{"fire":[],"clap":[],"muscle":[],"heart":[]}',
  created_at timestamptz default now()
);

create table if not exists comments (
  id text primary key,
  post_id text references feed_posts(id) on delete cascade,
  workout_id text references workouts(id) on delete cascade,
  author_id text not null references users(id),
  comment_type text not null default 'cheer', -- cheer | advice
  metric_tag text,
  body text not null,
  created_at timestamptz default now()
);

-- Enable Realtime for live race leaderboard updates
alter publication supabase_realtime add table races;
alter publication supabase_realtime add table race_entries;
alter publication supabase_realtime add table feed_posts;
alter publication supabase_realtime add table comments;
