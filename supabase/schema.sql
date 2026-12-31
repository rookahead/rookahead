-- Rookahead accounts. Run in the Supabase SQL editor; safe to run again after changes.

create table if not exists public.user_stores (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key in ('settings', 'puzzles', 'games', 'reviews', 'bell', 'added')),
  data jsonb not null check (pg_column_size(data) < 2000000),
  rev integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_stores enable row level security;

drop policy if exists "Own rows: read" on public.user_stores;
drop policy if exists "Own rows: insert" on public.user_stores;
drop policy if exists "Own rows: update" on public.user_stores;
drop policy if exists "Own rows: delete" on public.user_stores;
create policy "Own rows: read" on public.user_stores for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own rows: insert" on public.user_stores for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own rows: update" on public.user_stores for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows: delete" on public.user_stores for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.user_stores from anon;
grant select, insert, update, delete on public.user_stores to authenticated;

-- Deletes the signed-in user; their rows go with them (on delete cascade).
create or replace function public.delete_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;

revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- Usernames: one per account, unique ignoring case; changeable in Settings (see the grant below).
create table if not exists public.profiles (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  username text not null check (
    username ~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,19}$'
    and lower(username) not in ('admin', 'administrator', 'rookahead', 'support', 'help', 'moderator', 'mod', 'staff', 'system', 'root', 'guest', 'anonymous', 'null', 'undefined', 'stockfish', 'computer', 'lichess', 'chesscom')
  ),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_username_key on public.profiles (lower(username));

alter table public.profiles enable row level security;

drop policy if exists "Own profile: read" on public.profiles;
drop policy if exists "Own profile: create" on public.profiles;
create policy "Own profile: read" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "Own profile: create" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);

revoke all on public.profiles from anon;
grant select, insert on public.profiles to authenticated;

-- Whether a username is free, for the sign-up form (anyone may ask; usernames will be public anyway).
create or replace function public.username_available(name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(name));
$$;

grant execute on function public.username_available(text) to anon, authenticated;

-- Profile photos: one small WebP per account at avatars/<user id>/avatar.webp (public, like usernames),
-- its address on the profile with ?v= so a new upload isn't served from caches.
alter table public.profiles add column if not exists avatar_url text check (avatar_url is null or length(avatar_url) < 500);

drop policy if exists "Own profile: update" on public.profiles;
create policy "Own profile: update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
grant update (avatar_url) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 204800, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Avatars: read own" on storage.objects;
drop policy if exists "Avatars: upload own" on storage.objects;
drop policy if exists "Avatars: replace own" on storage.objects;
drop policy if exists "Avatars: delete own" on storage.objects;
create policy "Avatars: read own" on storage.objects for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Avatars: upload own" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Avatars: replace own" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Avatars: delete own" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Settings → Profile: an account may rename itself (the same rules and uniqueness apply).
grant update (username) on public.profiles to authenticated;

-- "Report this verdict": anyone, signed in or not, may send one. Nobody can read them back through
-- the API; read them in the dashboard (Table Editor → verdict_reports).
create table if not exists public.verdict_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  fen text not null check (length(fen) < 100),
  move text not null check (move ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'),
  san text not null check (length(san) < 10),
  verdict text not null check (length(verdict) < 20),
  opinion text not null check (opinion in ('harsh', 'generous', 'other')),
  note text not null default '' check (length(note) <= 500),
  start_fen text not null check (length(start_fen) < 100),
  moves text not null check (length(moves) < 4000),
  side_line boolean not null default false,
  depth smallint not null check (depth between 1 and 40),
  engine text not null check (engine in ('full', 'lite')),
  review jsonb not null default '{}' check (pg_column_size(review) < 2000),
  build text check (length(build) < 20)
);
create index if not exists verdict_reports_created_at on public.verdict_reports (created_at);

alter table public.verdict_reports enable row level security;

drop policy if exists "Anyone: send" on public.verdict_reports;
create policy "Anyone: send" on public.verdict_reports for insert to anon, authenticated with check (user_id is null or user_id = (select auth.uid()));

revoke all on public.verdict_reports from anon, authenticated;
grant insert on public.verdict_reports to anon, authenticated;

-- A ceiling on reports per hour, so a script can't fill the database.
create or replace function public.verdict_reports_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.verdict_reports where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'Too many reports right now' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists verdict_reports_limit on public.verdict_reports;
create trigger verdict_reports_limit before insert on public.verdict_reports for each row execute function public.verdict_reports_limit();
-- Only the trigger runs it: not callable through the API.
revoke execute on function public.verdict_reports_limit() from public, anon, authenticated;

-- Usage log: what signed-in accounts do, so we can see who comes back. One row per event: who, what,
-- when, and on what (app, phone or desktop). Never moves, games or anything typed. Accounts may add
-- their own rows but nobody can read them through the API; read them in the dashboard, through the
-- views in the `stats` schema below (SQL editor: select * from stats.opens_per_day).
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  event text not null check (event in ('open', 'review_start', 'review_done', 'puzzle_solved', 'explain', 'bot_game', 'online_game')),
  detail text not null default '' check (detail ~ '^[a-z0-9-]{0,20}$'),
  platform text not null check (platform in ('app', 'phone', 'desktop'))
);
-- A table made before online games were counted takes them too.
alter table public.usage_events drop constraint if exists usage_events_event_check,
  add constraint usage_events_event_check check (event in ('open', 'review_start', 'review_done', 'puzzle_solved', 'explain', 'bot_game', 'online_game', 'help'));
create index if not exists usage_events_user_at on public.usage_events (user_id, at);
create index if not exists usage_events_at on public.usage_events (at);

alter table public.usage_events enable row level security;

drop policy if exists "Own rows: add" on public.usage_events;
create policy "Own rows: add" on public.usage_events for insert to authenticated with check (user_id = (select auth.uid()));

revoke all on public.usage_events from anon, authenticated;
grant insert on public.usage_events to authenticated;

-- A ceiling per account, so one script can't fill the table: rows past 300 an hour are dropped quietly.
create or replace function public.usage_events_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.usage_events where user_id = new.user_id and at > now() - interval '1 hour') >= 300 then
    return null;
  end if;
  new.at := now();
  return new;
end;
$$;

drop trigger if exists usage_events_limit on public.usage_events;
create trigger usage_events_limit before insert on public.usage_events for each row execute function public.usage_events_limit();
-- Only the trigger runs it: not callable through the API.
revoke execute on function public.usage_events_limit() from public, anon, authenticated;

-- Read-outs for the dashboard. The `stats` schema isn't served by the API, so only the dashboard sees them.
-- Days are counted in India time.
create schema if not exists stats;
revoke all on schema stats from public, anon, authenticated;

-- Per day: how many accounts opened the app, how many opens, and what got done.
create or replace view stats.opens_per_day as
select
  (at at time zone 'Asia/Kolkata')::date as day,
  count(distinct user_id) filter (where event = 'open') as people,
  count(*) filter (where event = 'open') as opens,
  count(*) filter (where event = 'review_done') as reviews,
  count(*) filter (where event = 'puzzle_solved') as puzzles,
  count(*) filter (where event = 'explain') as explains,
  count(*) filter (where event = 'bot_game') as bot_games,
  count(*) filter (where event = 'online_game') as online_games
from public.usage_events
group by 1
order by 1 desc;

-- Per account: when they first and last showed up, on how many days, and what they do.
create or replace view stats.per_user as
select
  coalesce(p.username, u.email) as who,
  min(e.at) as first_seen,
  max(e.at) as last_seen,
  count(distinct (e.at at time zone 'Asia/Kolkata')::date) as days,
  count(*) filter (where e.event = 'open') as opens,
  count(*) filter (where e.event = 'review_start') as reviews_started,
  count(*) filter (where e.event = 'review_done') as reviews_done,
  count(*) filter (where e.event = 'puzzle_solved') as puzzles,
  count(*) filter (where e.event = 'explain') as explains,
  count(*) filter (where e.event = 'bot_game') as bot_games,
  string_agg(distinct e.platform, ', ') as platforms,
  count(*) filter (where e.event = 'online_game') as online_games
from public.usage_events e
join auth.users u on u.id = e.user_id
left join public.profiles p on p.id = e.user_id
group by e.user_id, p.username, u.email
order by last_seen desc;

-- Everything, newest first, with names: for looking at one person's visits.
create or replace view stats.recent as
select (e.at at time zone 'Asia/Kolkata') as at_ist, coalesce(p.username, u.email) as who, e.event, e.detail, e.platform
from public.usage_events e
join auth.users u on u.id = e.user_id
left join public.profiles p on p.id = e.user_id
order by e.at desc;

-- The year's rewind (/2026): four totals a day, guests included. No name, account, device or time: only the counts, up to a
-- ceiling. The page can add one through count_rewind and nobody can read them through the API (select * from
-- stats.rewind_per_day order by day desc).
create table if not exists stats.rewind_per_day (
  day date primary key default (now() at time zone 'Asia/Kolkata')::date,
  started integer not null default 0,
  finished integer not null default 0,
  shared integer not null default 0,
  saved integer not null default 0
);
alter table stats.rewind_per_day enable row level security;
revoke all on stats.rewind_per_day from public, anon, authenticated;

create or replace function public.count_rewind(what text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if what is null or what not in ('started', 'finished', 'shared', 'saved') then
    return;
  end if;
  insert into stats.rewind_per_day as t (started, finished, shared, saved)
  values ((what = 'started')::int, (what = 'finished')::int, (what = 'shared')::int, (what = 'saved')::int)
  on conflict (day) do update set
    started = least(t.started + excluded.started, 100000),
    finished = least(t.finished + excluded.finished, 100000),
    shared = least(t.shared + excluded.shared, 100000),
    saved = least(t.saved + excluded.saved, 100000);
end;
$$;
revoke execute on function public.count_rewind(text) from public;
grant execute on function public.count_rewind(text) to anon, authenticated;

-- Public profiles (rookahead.com/@name): who has one is at the end of this file, with the functions that read them, as
-- they need friendships too. Nobody reads the table directly. `stats` is what the page showed before December 2026.
create table if not exists public.public_profiles (
  id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  stats jsonb not null default '{}' check (jsonb_typeof(stats) = 'object' and pg_column_size(stats) < 2000),
  updated_at timestamptz not null default now()
);

alter table public.public_profiles enable row level security;

drop policy if exists "Own row: read" on public.public_profiles;
drop policy if exists "Own row: create" on public.public_profiles;
drop policy if exists "Own row: update" on public.public_profiles;
drop policy if exists "Own row: delete" on public.public_profiles;
create policy "Own row: read" on public.public_profiles for select to authenticated using ((select auth.uid()) = id);
create policy "Own row: create" on public.public_profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "Own row: update" on public.public_profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "Own row: delete" on public.public_profiles for delete to authenticated using ((select auth.uid()) = id);

revoke all on public.public_profiles from anon, authenticated;
grant select, insert, update, delete on public.public_profiles to authenticated;

-- "Report this profile": anyone may send one, about a public profile's name or photo. Nobody can read them
-- back through the API; read them in the dashboard (Table Editor → profile_reports).
create table if not exists public.profile_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  username text not null check (length(username) <= 20),
  reason text not null check (reason in ('name', 'photo', 'other')),
  note text not null default '' check (length(note) <= 500)
);
create index if not exists profile_reports_created_at on public.profile_reports (created_at);

alter table public.profile_reports enable row level security;

drop policy if exists "Anyone: send" on public.profile_reports;
create policy "Anyone: send" on public.profile_reports for insert to anon, authenticated with check (user_id is null or user_id = (select auth.uid()));

revoke all on public.profile_reports from anon, authenticated;
grant insert on public.profile_reports to anon, authenticated;

-- A ceiling on reports per hour, so a script can't fill the database.
create or replace function public.profile_reports_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.profile_reports where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Too many reports right now' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists profile_reports_limit on public.profile_reports;
create trigger profile_reports_limit before insert on public.profile_reports for each row execute function public.profile_reports_limit();
-- Only the trigger runs it: not callable through the API.
revoke execute on function public.profile_reports_limit() from public, anon, authenticated;

-- Supabase's own switch that turns RLS on for every new table in public (the ensure_rls event trigger):
-- the database runs it, so it isn't callable through the API.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- Friends. You add someone by their Rookahead username (request_friend); they accept, and you're friends
-- until either of you removes it. Friends see each other's username, photo, Lichess username and when they
-- last opened Rookahead (my_friends), and can send each other games (shared_games). Nobody reads another
-- account's rows directly.

-- Your Lichess username, as your app last connected it: friends use it to challenge you there.
alter table public.profiles add column if not exists lichess text check (lichess is null or lichess ~ '^[A-Za-z0-9_-]{2,30}$');
grant update (lichess) on public.profiles to authenticated;

create table if not exists public.friendships (
  id bigint generated always as identity primary key,
  requester uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  addressee uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (requester <> addressee)
);
create unique index if not exists friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee on public.friendships (addressee);

alter table public.friendships enable row level security;

drop policy if exists "Either side: read" on public.friendships;
drop policy if exists "Addressee: accept" on public.friendships;
drop policy if exists "Either side: remove" on public.friendships;
create policy "Either side: read" on public.friendships for select to authenticated using ((select auth.uid()) in (requester, addressee));
create policy "Addressee: accept" on public.friendships for update to authenticated using ((select auth.uid()) = addressee) with check ((select auth.uid()) = addressee and status = 'accepted');
create policy "Either side: remove" on public.friendships for delete to authenticated using ((select auth.uid()) in (requester, addressee));

-- Requests are made through request_friend() only; accepting sets the time.
revoke all on public.friendships from anon, authenticated;
grant select, delete on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;

create or replace function public.friendships_accepted_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'accepted' and old.status <> 'accepted' then
    new.accepted_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists friendships_accepted_at on public.friendships;
create trigger friendships_accepted_at before update on public.friendships for each row execute function public.friendships_accepted_at();
revoke execute on function public.friendships_accepted_at() from public, anon, authenticated;

-- Blocking someone: you stop being friends, and neither can find, open, add or message the other. Nobody reads the
-- table; block_player, unblock_player and my_blocks do it.
create table if not exists public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists blocks_blocked on public.blocks (blocked);
alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;

-- Whether either has blocked the other. Only for the functions below: not callable through the API.
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;
revoke execute on function public.is_blocked(uuid, uuid) from public, anon, authenticated;

-- False when there's nobody by that name (or it's you).
create or replace function public.block_player(name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  them uuid;
begin
  select id into them from public.profiles where lower(username) = lower(name);
  if me is null or them is null or them = me then
    return false;
  end if;
  insert into public.blocks (blocker, blocked) values (me, them) on conflict do nothing;
  delete from public.friendships
  where least(requester, addressee) = least(me, them) and greatest(requester, addressee) = greatest(me, them);
  return true;
end;
$$;
revoke execute on function public.block_player(text) from public, anon;
grant execute on function public.block_player(text) to authenticated;

create or replace function public.unblock_player(name text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.blocks b using public.profiles p
  where b.blocker = auth.uid() and b.blocked = p.id and lower(p.username) = lower(name);
$$;
revoke execute on function public.unblock_player(text) from public, anon;
grant execute on function public.unblock_player(text) to authenticated;

-- Who you've blocked, newest first.
create or replace function public.my_blocks()
returns table (username text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username, p.avatar_url
  from public.blocks b
  join public.profiles p on p.id = b.blocked
  where b.blocker = auth.uid()
  order by b.created_at desc;
$$;
revoke execute on function public.my_blocks() from public, anon;
grant execute on function public.my_blocks() to authenticated;

-- Asks `name` to be your friend. Says what happened: sent, accepted (they had already asked you), already
-- (friends, or asked), self, not-found (also when they've blocked you), blocked (you've blocked them), or busy (too
-- many requests in an hour).
create or replace function public.request_friend(name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  them uuid;
  existing public.friendships;
begin
  if me is null then
    return 'not-found';
  end if;
  select id into them from public.profiles where lower(username) = lower(name);
  if them is null then
    return 'not-found';
  end if;
  if them = me then
    return 'self';
  end if;
  if exists (select 1 from public.blocks where blocker = me and blocked = them) then
    return 'blocked';
  end if;
  if public.is_blocked(me, them) then
    return 'not-found';
  end if;
  select * into existing from public.friendships
  where least(requester, addressee) = least(me, them) and greatest(requester, addressee) = greatest(me, them);
  if found then
    if existing.status = 'pending' and existing.addressee = me then
      update public.friendships set status = 'accepted' where id = existing.id;
      return 'accepted';
    end if;
    return 'already';
  end if;
  if (select count(*) from public.friendships where requester = me and created_at > now() - interval '1 hour') >= 30 then
    return 'busy';
  end if;
  insert into public.friendships (requester, addressee) values (me, them);
  return 'sent';
end;
$$;

revoke execute on function public.request_friend(text) from public, anon;
grant execute on function public.request_friend(text) to authenticated;

-- Your friends and requests, with what friends may see of each other. (Dropped first, as what it returns has grown.)
drop function if exists public.my_friends();
create or replace function public.my_friends()
returns table (
  id bigint,
  user_id uuid,
  username text,
  avatar_url text,
  lichess text,
  status text,
  incoming boolean,
  since timestamptz,
  active_at timestamptz,
  puzzles jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    f.id,
    p.id,
    p.username,
    p.avatar_url,
    case when f.status = 'accepted' then p.lichess end,
    f.status,
    f.addressee = auth.uid(),
    coalesce(f.accepted_at, f.created_at),
    case when f.status = 'accepted' then (select max(e.at) from public.usage_events e where e.user_id = p.id and e.event = 'open') end,
    case when f.status = 'accepted' then (select z.data -> 'rating' from public.user_stores z where z.user_id = p.id and z.key = 'puzzles') end
  from public.friendships f
  join public.profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() in (f.requester, f.addressee);
$$;

revoke execute on function public.my_friends() from public, anon;
grant execute on function public.my_friends() to authenticated;

-- Games sent to a friend: the game (a share-link token, with its review), the move to open at, and a note.
create table if not exists public.shared_games (
  id bigint generated always as identity primary key,
  sender uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient uuid not null references public.profiles (id) on delete cascade,
  token text not null check (length(token) between 10 and 20000),
  ply smallint check (ply is null or ply between 0 and 2000),
  title text not null default '' check (length(title) <= 120),
  note text not null default '' check (length(note) <= 280),
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists shared_games_recipient on public.shared_games (recipient, created_at desc);

alter table public.shared_games enable row level security;

drop policy if exists "Either side: read" on public.shared_games;
drop policy if exists "Friends: send" on public.shared_games;
drop policy if exists "Recipient: mark seen" on public.shared_games;
drop policy if exists "Either side: delete" on public.shared_games;
create policy "Either side: read" on public.shared_games for select to authenticated using ((select auth.uid()) in (sender, recipient));
create policy "Friends: send" on public.shared_games for insert to authenticated with check (
  sender = (select auth.uid())
  and exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and least(f.requester, f.addressee) = least(sender, recipient)
      and greatest(f.requester, f.addressee) = greatest(sender, recipient)
  )
);
create policy "Recipient: mark seen" on public.shared_games for update to authenticated using ((select auth.uid()) = recipient) with check ((select auth.uid()) = recipient);
create policy "Either side: delete" on public.shared_games for delete to authenticated using ((select auth.uid()) in (sender, recipient));

revoke all on public.shared_games from anon, authenticated;
grant select, insert, delete on public.shared_games to authenticated;
grant update (seen_at) on public.shared_games to authenticated;

-- A ceiling per sender, so one account can't flood a friend.
create or replace function public.shared_games_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.shared_games where sender = new.sender and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Too many games sent right now' using errcode = 'P0001';
  end if;
  new.created_at := now();
  new.seen_at := null;
  return new;
end;
$$;

drop trigger if exists shared_games_limit on public.shared_games;
create trigger shared_games_limit before insert on public.shared_games for each row execute function public.shared_games_limit();
-- Only the trigger runs it: not callable through the API.
revoke execute on function public.shared_games_limit() from public, anon, authenticated;

-- Games friends sent you, newest first, with who sent them.
create or replace function public.my_inbox()
returns table (id bigint, sender_name text, sender_avatar text, token text, ply smallint, title text, note text, created_at timestamptz, seen_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, p.username, p.avatar_url, g.token, g.ply, g.title, g.note, g.created_at, g.seen_at
  from public.shared_games g
  join public.profiles p on p.id = g.sender
  where g.recipient = auth.uid()
  order by g.created_at desc
  limit 100;
$$;

revoke execute on function public.my_inbox() from public, anon;
grant execute on function public.my_inbox() to authenticated;

-- Messages between friends. A chat is these and the games the two have sent each other (my_thread). Only friends can
-- send; what was said stays readable to both until an account is deleted, or hidden while one has blocked the other.
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  sender uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(body) <= 1000 and length(btrim(body)) > 0),
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  check (sender <> recipient)
);
create index if not exists messages_recipient on public.messages (recipient, created_at desc);
create index if not exists messages_sender on public.messages (sender, created_at desc);
create index if not exists messages_pair on public.messages (least(sender, recipient), greatest(sender, recipient), created_at desc);
create index if not exists shared_games_pair on public.shared_games (least(sender, recipient), greatest(sender, recipient), created_at desc);
create index if not exists shared_games_sender on public.shared_games (sender, created_at desc);

-- No sender: from Rookahead itself (rookahead_says), read like any chat but not answered. Nobody can take that name.
alter table public.messages alter column sender drop not null;

alter table public.messages enable row level security;

drop policy if exists "Either side: read" on public.messages;
create policy "Either side: read" on public.messages for select to authenticated using ((select auth.uid()) in (sender, recipient));

-- Sent with send_message() and marked seen with read_chat() only.
revoke all on public.messages from anon, authenticated;
grant select on public.messages to authenticated;

-- A ceiling per sender, so one account can't flood a friend.
create or replace function public.messages_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.messages where sender = new.sender and created_at > now() - interval '10 minutes') >= 100 then
    raise exception 'Too many messages right now' using errcode = 'P0001';
  end if;
  new.created_at := now();
  new.seen_at := null;
  return new;
end;
$$;

drop trigger if exists messages_limit on public.messages;
create trigger messages_limit before insert on public.messages for each row execute function public.messages_limit();
revoke execute on function public.messages_limit() from public, anon, authenticated;

-- Both are sent to the app as they arrive, to whoever may read them (the policies above).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shared_games') then
    alter publication supabase_realtime add table public.shared_games;
  end if;
end;
$$;

-- Your chats, the latest first: who with, the last thing said or sent, and how many you haven't seen.
create or replace function public.my_chats()
returns table (
  username text,
  avatar_url text,
  lichess text,
  friends boolean,
  active_at timestamptz,
  last_at timestamptz,
  last_text text,
  last_game boolean,
  last_mine boolean,
  unseen bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with said as (
    select case when m.sender = auth.uid() then m.recipient else m.sender end as who, m.created_at, left(m.body, 140) as body, false as game, coalesce(m.sender = auth.uid(), false) as mine, m.seen_at
    from public.messages m
    where m.sender = auth.uid() or m.recipient = auth.uid()
    union all
    select case when g.sender = auth.uid() then g.recipient else g.sender end, g.created_at, g.title, true, g.sender = auth.uid(), g.seen_at
    from public.shared_games g
    where g.sender = auth.uid() or g.recipient = auth.uid()
  ),
  last as (select distinct on (s.who) s.* from said s order by s.who, s.created_at desc),
  new as (select s.who, count(*) as n from said s where not s.mine and s.seen_at is null group by s.who)
  select
    coalesce(p.username, 'Rookahead'),
    p.avatar_url,
    case when public.are_friends(p.id, auth.uid()) then p.lichess end,
    public.are_friends(p.id, auth.uid()),
    case when public.are_friends(p.id, auth.uid()) then (select max(e.at) from public.usage_events e where e.user_id = p.id and e.event = 'open') end,
    l.created_at,
    l.body,
    l.game,
    l.mine,
    coalesce(n.n, 0)
  from last l
  left join public.profiles p on p.id = l.who
  left join new n on n.who is not distinct from l.who
  where l.who is null or not public.is_blocked(p.id, auth.uid())
  order by l.created_at desc
  limit 200;
$$;
revoke execute on function public.my_chats() from public, anon;
grant execute on function public.my_chats() to authenticated;

-- One chat, the latest first, 50 at a time: those before `before`.
create or replace function public.my_thread(name text, before timestamptz default null)
returns table (id bigint, mine boolean, at timestamptz, seen boolean, body text, token text, ply smallint, title text, note text)
language sql
stable
security definer
set search_path = ''
as $$
  with them as (
    select p.id from public.profiles p
    where lower(p.username) = lower(name) and auth.uid() is not null and not public.is_blocked(p.id, auth.uid())
  )
  (
    select m.id, m.sender = auth.uid(), m.created_at, m.seen_at is not null, m.body, null::text, null::smallint, null::text, null::text
    from public.messages m, them
    where least(m.sender, m.recipient) = least(them.id, auth.uid()) and greatest(m.sender, m.recipient) = greatest(them.id, auth.uid())
      and (before is null or m.created_at < before)
    order by m.created_at desc
    limit 50
  )
  union all
  (
    select m.id, false, m.created_at, m.seen_at is not null, m.body, null, null, null, null
    from public.messages m
    where lower(name) = 'rookahead' and m.sender is null and m.recipient = auth.uid() and (before is null or m.created_at < before)
    order by m.created_at desc
    limit 50
  )
  union all
  (
    select g.id, g.sender = auth.uid(), g.created_at, g.seen_at is not null, null, g.token, g.ply, g.title, g.note
    from public.shared_games g, them
    where least(g.sender, g.recipient) = least(them.id, auth.uid()) and greatest(g.sender, g.recipient) = greatest(them.id, auth.uid())
      and (before is null or g.created_at < before)
    order by g.created_at desc
    limit 50
  )
  order by 3 desc
  limit 50;
$$;
revoke execute on function public.my_thread(text, timestamptz) from public, anon;
grant execute on function public.my_thread(text, timestamptz) to authenticated;

-- Sends a friend a message. Says what happened: sent, not-friends, or busy (too many in ten minutes).
create or replace function public.send_message(name text, body text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  them uuid;
begin
  select p.id into them from public.profiles p where lower(p.username) = lower(name);
  if auth.uid() is null or them is null or not public.are_friends(them, auth.uid()) then
    return 'not-friends';
  end if;
  insert into public.messages (sender, recipient, body) values (auth.uid(), them, btrim(send_message.body));
  return 'sent';
exception when sqlstate 'P0001' then
  return 'busy';
end;
$$;
revoke execute on function public.send_message(text, text) from public, anon;
grant execute on function public.send_message(text, text) to authenticated;

-- A chat was opened: what was sent to you there is seen. Without a name, all of them.
create or replace function public.read_chat(name text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  them uuid;
begin
  if lower(name) = 'rookahead' then
    update public.messages set seen_at = now() where recipient = auth.uid() and sender is null and seen_at is null;
    return;
  end if;
  if name is not null then
    select p.id into them from public.profiles p where lower(p.username) = lower(name);
    if them is null then
      return;
    end if;
  end if;
  update public.messages set seen_at = now() where recipient = auth.uid() and seen_at is null and (them is null or sender = them);
  update public.shared_games set seen_at = now() where recipient = auth.uid() and seen_at is null and (them is null or sender = them);
end;
$$;
revoke execute on function public.read_chat(text) from public, anon;
grant execute on function public.read_chat(text) to authenticated;

-- A message from Rookahead to one account, friend or not. Run by hand here only: not callable through the API.
-- "# Words" on the first line is its heading, [words](address) a link, and a button on a line of its own.
create or replace function public.rookahead_says(name text, body text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  them uuid;
begin
  select p.id into them from public.profiles p where lower(p.username) = lower(name);
  if them is null then
    return 'not-found';
  end if;
  insert into public.messages (sender, recipient, body) values (null, them, btrim(rookahead_says.body));
  return 'sent';
end;
$$;
revoke execute on function public.rookahead_says(text, text) from public, anon, authenticated;

-- Everyone's profile is public. An account made since is from the start (the sign-up page says so, and the app adds
-- its row). One from before is told first, and public a week later: `told_at` is when the app showed it the note. No
-- row: not told yet, so private. `hidden`: kept private in Settings → Privacy; friends still see it.
alter table public.public_profiles add column if not exists told_at timestamptz;
alter table public.public_profiles add column if not exists hidden boolean not null default false;

-- Whether anyone may see this account's profile. Only for the functions below: not callable through the API.
create or replace function public.profile_is_public(who uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.public_profiles
    where id = who and not hidden and (told_at is null or told_at <= now() - interval '7 days')
  );
$$;
revoke execute on function public.profile_is_public(uuid) from public, anon, authenticated;

-- Whether these two are friends. Only for the functions below: not callable through the API.
create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships
    where least(requester, addressee) = least(a, b) and greatest(requester, addressee) = greatest(a, b) and status = 'accepted'
  );
$$;
revoke execute on function public.are_friends(uuid, uuid) from public, anon, authenticated;

-- The note was shown: your week begins, unless it had, or you'd chosen already.
create or replace function public.start_public_week()
returns table (told_at timestamptz, hidden boolean)
language plpgsql
set search_path = ''
as $$
begin
  insert into public.public_profiles (id, told_at) values (auth.uid(), now()) on conflict (id) do nothing;
  return query select pp.told_at, pp.hidden from public.public_profiles pp where pp.id = auth.uid();
end;
$$;
revoke execute on function public.start_public_week() from public, anon;
grant execute on function public.start_public_week() to authenticated;

-- Badges. Nobody is given one for signing up:
--   founder  claimed by the first 100 who used Rookahead on 3 days, numbered in the order they claim
--   tester   joined the Android app's test, and still opened the app a week or more after first opening it, 14 days on
--   analyst  explained 10 moves on /help (my_roles gives it); never `coach`, which is for real ones
--   bug      a report that led to a fix, by hand: select private.give_badge('name', 'bug')
--   designer an idea we used, by hand: select private.give_badge('name', 'designer')
--   castle   the club, for people whose help was used; comes with their place on /help: select private.thank('name', 'Got a verdict fixed')
--   crew     brought three friends with their link (private.invites), each of whom then used Rookahead on 3 days
--   first    the first five supporters, #1 to #5; and
--   supporter  everyone who donates after them, by hand: select private.give_badge('name', 'supporter') gives whichever it is
-- Others see them on your profile and on Players, when your profile is theirs to see. Only these functions read or give
-- them. Days are the usage log's, dated by this clock, and only ever counted for the account asking.
create schema if not exists private;

create table if not exists public.badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  -- A founding member's number, or one of the first five supporters'.
  no smallint,
  given_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.badges drop constraint if exists badges_kind_check, drop constraint if exists badges_no_check, drop constraint if exists badges_check;
alter table public.badges
  add constraint badges_kind_check check (kind in ('founder', 'castle', 'crew', 'analyst', 'tester', 'bug', 'designer', 'first', 'supporter')),
  add constraint badges_no_check check (case kind when 'founder' then no is not null and no between 1 and 100 when 'first' then no is not null and no between 1 and 5 else no is null end);
drop index if exists public.badges_no;
create unique index if not exists badges_kind_no on public.badges (kind, no);
alter table public.badges enable row level security;
revoke all on public.badges from anon, authenticated;

-- Who joined the test of the Android app, and when.
create table if not exists public.testers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now()
);
alter table public.testers enable row level security;
revoke all on public.testers from anon, authenticated;

-- How many days someone has used Rookahead, today included: they're here, asking.
create or replace function private.days_here(who uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from (
    select (at at time zone 'utc')::date from public.usage_events where user_id = who and event = 'open'
    union select (now() at time zone 'utc')::date
  ) d;
$$;
revoke execute on function private.days_here(uuid) from public, anon, authenticated;

-- Invites: your link is rookahead.com/join/<username>. How often each person's was opened, a number a day and nothing about
-- who opened it; and who made an account from one, and whose it was.
create table if not exists private.invite_opens (
  inviter uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  opens integer not null default 0,
  primary key (inviter, day)
);
alter table private.invite_opens enable row level security;
revoke all on private.invite_opens from public, anon, authenticated;

create table if not exists private.invites (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  inviter uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  check (user_id <> inviter)
);
create index if not exists invites_inviter on private.invites (inviter);
alter table private.invites enable row level security;
revoke all on private.invites from public, anon, authenticated;

-- A link was opened: the name as its owner writes it, or null when there's nobody by it. `first`: not opened in this
-- browser before, so it counts (not your own, and 500 a day at most).
create or replace function public.open_invite(name text, first boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  them public.profiles;
begin
  select * into them from public.profiles where lower(username) = lower(name);
  if them.id is null or (auth.uid() is not null and public.is_blocked(auth.uid(), them.id)) then
    return null;
  end if;
  if first and them.id is distinct from auth.uid() then
    insert into private.invite_opens as o (inviter, day, opens) values (them.id, (now() at time zone 'utc')::date, 1)
    on conflict (inviter, day) do update set opens = o.opens + 1 where o.opens < 500;
  end if;
  return them.username;
end;
$$;
revoke execute on function public.open_invite(text, boolean) from public;
grant execute on function public.open_invite(text, boolean) to anon, authenticated;

-- You've just made an account from someone's link: noted once, on the account's first day only, and you're friends (the
-- page says so before you join). Whether it was noted.
create or replace function public.accept_invite(name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  them uuid;
begin
  select id into them from public.profiles where lower(username) = lower(name);
  if them is null or them = me or public.is_blocked(me, them)
    or not exists (select 1 from public.profiles where id = me and created_at > now() - interval '1 day') then
    return false;
  end if;
  insert into private.invites (user_id, inviter) values (me, them) on conflict do nothing;
  if not found then
    return false;
  end if;
  insert into public.friendships (requester, addressee, status, accepted_at) values (them, me, 'accepted', now()) on conflict do nothing;
  return true;
end;
$$;
revoke execute on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;

-- How many days someone has used Rookahead, for whoever invited them: 3 at most, which is when they count.
create or replace function private.days_used(who uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select least(3, count(distinct (at at time zone 'utc')::date))::int from public.usage_events where user_id = who and event = 'open';
$$;
revoke execute on function private.days_used(uuid) from public, anon, authenticated;

-- Home's founder banner goes out ten numbers at a time (#6 to #15, #16 to #25…): once a ten is claimed it rests for three days.
create or replace function private.founder_resting()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.badges where kind = 'founder' and no >= 15 and no % 10 = 5 and given_at > now() - interval '3 days');
$$;
revoke execute on function private.founder_resting() from public, anon, authenticated;

-- Your badges, and how far along the others are; a tester's and the crew's are given here, once they're earned. `app`: asked from the
-- Android app, whose own line in the usage log may still be on its way.
--   days    used Rookahead on, 3 at most: enough to claim founder
--   tester  null before joining; `day` 1 to 14 since first opening the app, null before that; `open` when it waits for
--           them to open the app (the first time, or again in the second week)
--   invited  who joined with your link, the first of them first, and the days they've used Rookahead on (3 at most)
create or replace function public.my_badges(app boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  joined timestamptz;
  first_day date;
  last_day date;
begin
  if not exists (select 1 from public.profiles where id = me) then
    return null;
  end if;
  select joined_at into joined from public.testers where user_id = me;
  if joined is not null then
    select min((at at time zone 'utc')::date), max((at at time zone 'utc')::date) into first_day, last_day
    from public.usage_events
    where user_id = me and event = 'open' and platform = 'app' and (at at time zone 'utc')::date >= (joined at time zone 'utc')::date;
    if app then
      first_day := coalesce(first_day, today);
      last_day := today;
    end if;
    if today - first_day >= 14 and last_day - first_day >= 7 then
      insert into public.badges (user_id, kind) values (me, 'tester') on conflict do nothing;
    end if;
  end if;
  if (select count(*) from private.invites where inviter = me and private.days_used(user_id) >= 3) >= 3 then
    insert into public.badges (user_id, kind) values (me, 'crew') on conflict do nothing;
  end if;
  return jsonb_build_object(
    'badges', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'no', no, 'at', given_at)), '[]') from public.badges where user_id = me
    ),
    'left', (select 100 - coalesce(max(no), 0) from public.badges where kind = 'founder'),
    'resting', private.founder_resting(),
    'days', least(3, private.days_here(me)),
    'tester', case when joined is not null then jsonb_build_object(
      'day', case when first_day is not null then least(14, today - first_day + 1) end,
      'open', first_day is null or (today - first_day >= 7 and last_day - first_day < 7)
    ) end,
    'invited', (
      select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'avatar_url', p.avatar_url, 'days', private.days_used(p.id), 'at', i.joined_at) order by i.joined_at), '[]')
      from private.invites i join public.profiles p on p.id = i.user_id
      where i.inviter = me and not public.is_blocked(me, p.id)
    )
  );
end;
$$;
revoke execute on function public.my_badges(boolean) from public, anon;
grant execute on function public.my_badges(boolean) to authenticated;

-- Claims the next founding member's number, if you've been here 3 days and there's one left. One at a time, so two
-- people never get the same one. Answers with how things stand, the badge among them when it's yours.
create or replace function public.claim_founder()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if private.days_here(me) >= 3 then
    perform pg_advisory_xact_lock(7320100);
    insert into public.badges (user_id, kind, no)
    select p.id, 'founder', n from public.profiles p, (select coalesce(max(no), 0) + 1 as n from public.badges where kind = 'founder') x
    where p.id = me and n <= 100
    on conflict (user_id, kind) do nothing;
  end if;
  return public.my_badges();
end;
$$;
revoke execute on function public.claim_founder() from public, anon;
grant execute on function public.claim_founder() to authenticated;

-- Joins the test of the Android app: the days start the first time the app is opened after this.
create or replace function public.join_testers(app boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.testers (user_id) select id from public.profiles where id = auth.uid() on conflict do nothing;
  return public.my_badges(app);
end;
$$;
revoke execute on function public.join_testers(boolean) from public, anon;
grant execute on function public.join_testers(boolean) to authenticated;

-- By hand, from the SQL editor. The name it was given to, or null. A supporter who's among the first five gets that badge
-- instead, with the next number; ask before giving it, as the first five are named on /help.
create or replace function private.give_badge(name text, badge text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  them public.profiles;
  n int;
begin
  select * into them from public.profiles where lower(username) = lower(name);
  if them.id is null or badge not in ('tester', 'bug', 'designer', 'castle', 'supporter') then
    return null;
  end if;
  if badge = 'supporter' then
    perform pg_advisory_xact_lock(7320101);
    if exists (select 1 from public.badges where user_id = them.id and kind = 'first') then
      return them.username;
    end if;
    select coalesce(max(no), 0) + 1 into n from public.badges where kind = 'first';
    if n <= 5 then
      insert into public.badges (user_id, kind, no) values (them.id, 'first', n);
      return them.username;
    end if;
  end if;
  insert into public.badges (user_id, kind) values (them.id, badge) on conflict do nothing;
  return them.username;
end;
$$;
revoke execute on function private.give_badge(text, text) from public, anon, authenticated;

-- Someone's badges, in the order they're shown. Only for the functions below: not callable through the API.
create or replace function public.badges_of(who uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'no', no) order by array_position(array['founder', 'castle', 'crew', 'analyst', 'tester', 'bug', 'designer', 'first', 'supporter'], kind)), '[]')
  from public.badges where user_id = who;
$$;
revoke execute on function public.badges_of(uuid) from public, anon, authenticated;

-- XP: what an account has done, worked out from the usage log (src/lib/xp.ts has the same amounts, for the page). A day
-- gives 360 at most, which also bounds what somebody writing lines of their own into the log could get.
--   a visit that day 10
--   a review 20, 100 a day
--   a rated puzzle or a fixed mistake 10, the daily puzzle 20, one in Sprint 2; 150 a day together
--   a game against the coach, the computer or online 10, one won 20; 100 a day together
-- Days, weeks (from Monday) and months are this clock's, UTC.
create or replace function private.xp_by_day()
returns table (user_id uuid, day date, xp integer)
language sql
stable
security definer
set search_path = ''
as $$
  select u.user_id, (u.at at time zone 'utc')::date,
    (10 * least(1, count(*) filter (where u.event = 'open'))
      + least(100, 20 * count(*) filter (where u.event = 'review_done'))
      + least(150, 10 * count(*) filter (where u.event = 'puzzle_solved' and u.detail in ('rated', 'mistake'))
        + 20 * least(1, count(*) filter (where u.event = 'puzzle_solved' and u.detail = 'daily'))
        + 2 * count(*) filter (where u.event = 'puzzle_solved' and u.detail = 'sprint'))
      + least(100, 10 * count(*) filter (where u.event in ('bot_game', 'online_game'))
        + 10 * count(*) filter (where u.event in ('bot_game', 'online_game') and (u.detail = 'win' or u.detail like '%-win'))))::int
  from public.usage_events u
  group by 1, 2;
$$;
revoke execute on function private.xp_by_day() from public, anon, authenticated;

-- Where your own XP came from (/xp): how many of each thing you did, a day at a time, for the last 30 days. The page
-- turns it into XP (src/lib/xp.ts, dayLog), stopping at the same limits. Only ever the asker's own.
create or replace function public.my_xp()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'kind', d.kind, 'n', d.n) order by d.day desc, d.kind), '[]')
  from (
    select (u.at at time zone 'utc')::date as day, k.kind, count(*)::int as n
    from public.usage_events u
    cross join lateral (select case
      when u.event = 'open' then 'visit'
      when u.event = 'review_done' then 'review'
      when u.event = 'puzzle_solved' and u.detail = 'rated' then 'puzzle'
      when u.event = 'puzzle_solved' and u.detail in ('mistake', 'daily', 'sprint') then u.detail
      when u.event in ('bot_game', 'online_game') then
        case when u.detail = 'win' or u.detail like '%-win' then 'won' when u.detail = 'draw' or u.detail like '%-draw' then 'drawn' else 'lost' end
    end as kind) k
    where u.user_id = auth.uid() and u.at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc' - interval '29 days' and k.kind is not null
    group by 1, 2
  ) d;
$$;
revoke execute on function public.my_xp() from public, anon;
grant execute on function public.my_xp() to authenticated;

-- Everyone whose profile is public (/leaderboard), with what their profile shows already and their XP: this week's, this
-- month's and all of it (their level). Whoever asks is among them even when their own profile is private, marked
-- `hidden`: only they get that line. Never when somebody was last here: only whether it was today or this week.
create or replace function public.players()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with points as (
    select d.user_id, sum(d.xp)::int as total,
      coalesce(sum(d.xp) filter (where d.day >= date_trunc('week', now() at time zone 'utc')::date), 0)::int as week,
      coalesce(sum(d.xp) filter (where d.day >= date_trunc('month', now() at time zone 'utc')::date), 0)::int as month
    from private.xp_by_day() d group by 1
  ),
  them as (
    select p.id, p.username, p.avatar_url, p.lichess, p.created_at, not public.profile_is_public(p.id) as hidden,
      coalesce(x.total, 0) as total, coalesce(x.week, 0) as week, coalesce(x.month, 0) as month,
      -- (Days are numbered from 1 January 2026: lib/puzzles.ts, localDayNumber.)
      case when jsonb_typeof(z.data #> '{visits,last}') = 'number' then (z.data #>> '{visits,last}')::numeric - ((now() at time zone 'utc')::date - date '2026-01-01') end as ago
    from public.profiles p
    left join points x on x.user_id = p.id
    left join public.user_stores z on z.user_id = p.id and z.key = 'puzzles'
    where p.id = auth.uid() or (public.profile_is_public(p.id) and not public.is_blocked(p.id, auth.uid()) and lower(p.username) <> 'playreview')
  ),
  -- (A day's leeway: their day may be ahead of this clock's.)
  seen as (
    select *, case when ago between 0 and 1 then 'today' when ago between -6 and 0 then 'week' end as active from them
    order by (id = auth.uid()) is true desc, week desc, month desc, total desc, created_at limit 200
  )
  select jsonb_build_object('players', coalesce(jsonb_agg(
    jsonb_build_object('username', username, 'avatar_url', avatar_url, 'lichess', lichess, 'joined', created_at, 'active', active, 'badges', public.badges_of(id),
      'xp', jsonb_build_object('total', total, 'week', week, 'month', month), 'hidden', hidden)
    order by week desc, month desc, total desc, created_at
  ), '[]')) from seen;
$$;
revoke execute on function public.players() from public;
grant execute on function public.players() to anon, authenticated;

-- A player's page (rookahead.com/@name), for anyone when it's public, and for its owner and their friends always;
-- null otherwise (and when one of you blocked the other), the same as for a name nobody has. Their games played on
-- Rookahead, how each reviewed game went (accuracy and Legendary moves, not the review), their puzzle results (not the
-- puzzles), and those of their friends whose own page the visitor could open. Nothing from Chess.com.
create or replace function public.player_page(name text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'username', p.username,
    'avatar_url', p.avatar_url,
    'joined', p.created_at,
    'lichess', p.lichess,
    'public', public.profile_is_public(p.id),
    'badges', public.badges_of(p.id),
    'games', (
      select jsonb_agg(g - 'hints')
      from public.user_stores s, jsonb_array_elements(case when jsonb_typeof(s.data) = 'array' then s.data else '[]' end) g
      where s.user_id = p.id and s.key = 'games' and jsonb_typeof(g) = 'object'
    ),
    'reviews', (
      select jsonb_object_agg(r.key, jsonb_build_object('accuracy', r.value -> 'accuracy', 'brilliant', r.value -> 'brilliant', 'backToBack', r.value -> 'backToBack', 'at', r.value -> 'at'))
      from public.user_stores s, jsonb_each(case when jsonb_typeof(s.data) = 'object' then s.data else '{}' end) r
      where s.user_id = p.id and s.key = 'reviews' and jsonb_typeof(r.value) = 'object' and r.key not ilike '%chess.com%'
    ),
    'puzzles', (
      select jsonb_build_object(
        'rating', s.data -> 'rating', 'played', s.data -> 'played', 'solved', s.data -> 'solved', 'streak', s.data -> 'streak', 'bestStreak', s.data -> 'bestStreak',
        'sprintBest', s.data -> 'sprintBest', 'days', s.data -> 'days', 'visits', s.data -> 'visits', 'byDay', s.data -> 'byDay',
        'history', (
          select jsonb_agg(jsonb_build_object('line', '', 'won', h.e -> 'won', 'at', h.e -> 'at', 'kind', h.e -> 'kind', 'rating', h.e -> 'rating') order by h.n)
          from jsonb_array_elements(case when jsonb_typeof(s.data -> 'history') = 'array' then s.data -> 'history' else '[]' end) with ordinality h(e, n)
          where jsonb_typeof(h.e) = 'object'
        )
      )
      from public.user_stores s
      where s.user_id = p.id and s.key = 'puzzles' and jsonb_typeof(s.data) = 'object'
    ),
    'friends', (
      select jsonb_agg(jsonb_build_object('username', o.username, 'avatar_url', o.avatar_url, 'lichess', o.lichess, 'puzzles', z.data -> 'rating') order by lower(o.username))
      from public.friendships f
      join public.profiles o on o.id = case when f.requester = p.id then f.addressee else f.requester end
      left join public.user_stores z on z.user_id = o.id and z.key = 'puzzles'
      where p.id in (f.requester, f.addressee) and f.status = 'accepted'
        and (public.profile_is_public(o.id) or o.id = auth.uid())
        and not public.is_blocked(o.id, auth.uid())
    )
  )
  from public.profiles p
  where lower(p.username) = lower(name)
    and (public.profile_is_public(p.id) or p.id = auth.uid() or public.are_friends(p.id, auth.uid()))
    and not public.is_blocked(p.id, auth.uid());
$$;
revoke execute on function public.player_page(text) from public;
grant execute on function public.player_page(text) to anon, authenticated;

-- The two from before, by the same rule. (public_profile is what apps not updated yet still ask.)
create or replace function public.public_profile(name text)
returns table (username text, avatar_url text, joined timestamptz, stats jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username, p.avatar_url, p.created_at, pp.stats, pp.updated_at
  from public.profiles p
  join public.public_profiles pp on pp.id = p.id
  where lower(p.username) = lower(name) and public.profile_is_public(p.id) and not public.is_blocked(p.id, auth.uid());
$$;

create or replace function public.search_public_profiles(q text)
returns table (username text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username, p.avatar_url
  from public.profiles p
  where length(trim(q)) between 1 and 20
    and lower(p.username) like replace(replace(replace(lower(trim(q)), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    and (public.profile_is_public(p.id) or public.are_friends(p.id, auth.uid()))
    and not public.is_blocked(p.id, auth.uid())
  order by length(p.username), lower(p.username)
  limit 8;
$$;

revoke execute on function public.public_profile(text) from public;
grant execute on function public.public_profile(text) to anon, authenticated;
revoke execute on function public.search_public_profiles(text) from public;
grant execute on function public.search_public_profiles(text) to anon, authenticated;

-- The feed (/feed): what people chose to share. A Legendary move, a game of theirs (against Cassie or anyone), each the
-- game itself (a share-link token, with its review), or a milestone or a card of their rewind, which have only their facts
-- (a card's: lib/yearPost.ts). With it, a title and a few
-- words of their own, and the facts under it. A game shows all of it, unless it's one move (`ply`) or a clip of it
-- (`starts` to `ends`, at most eight moves, each side's counted). Read and changed only through the functions below. `key` is the sharer's
-- own name for the thing, so nobody shares it twice; only they get it back.
create table if not exists public.feed_posts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('legendary', 'game', 'cassie', 'milestone', 'rewind')),
  key text not null check (length(key) between 1 and 300),
  token text check (length(token) between 10 and 20000 and token ~ '^[0-9]+\.[A-Za-z0-9_-]+$'),
  ply smallint check (ply between 1 and 2000),
  starts smallint check (starts between 0 and 2000),
  ends smallint check (ends between 1 and 2000),
  title text not null default '' check (length(title) <= 60),
  say text not null default '' check (length(say) <= 240),
  facts jsonb not null default '{}' check (jsonb_typeof(facts) = 'object' and length(facts::text) <= 400),
  created_at timestamptz not null default now(),
  unique (user_id, key),
  constraint feed_posts_token_kind check ((kind in ('milestone', 'rewind')) = (token is null)),
  constraint feed_posts_shows check (
    (kind <> 'legendary' or ply is not null)
    and (kind not in ('milestone', 'rewind') or (ply is null and starts is null))
    and (starts is null) = (ends is null)
    and (starts is null or (ply is null and ends - starts between 1 and 8))
  )
);
create table if not exists public.feed_likes (
  post_id bigint not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists feed_likes_user on public.feed_likes (user_id);
-- A reported post is gone for whoever reported it, and for everyone but its owner once three have. To look at them:
-- select * from feed_posts where id in (select post_id from feed_reports). Deleting the post deletes its reports; deleting
-- its reports brings it back.
create table if not exists public.feed_reports (
  post_id bigint not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists feed_reports_user on public.feed_reports (user_id);

alter table public.feed_posts enable row level security;
alter table public.feed_likes enable row level security;
alter table public.feed_reports enable row level security;
revoke all on public.feed_posts, public.feed_likes, public.feed_reports from anon, authenticated;

-- Whether a post is there for whoever asks: their own, or one from a public profile or a friend, neither having blocked
-- the other, that they haven't reported, nor three others. Only for the functions below.
create or replace function private.sees_post(post bigint, author uuid, viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (author = viewer) is true or (
    (public.profile_is_public(author) or public.are_friends(author, viewer))
    and not public.is_blocked(author, viewer)
    and not exists (select 1 from public.feed_reports r where r.post_id = post and r.user_id = viewer)
    and (select count(*) from public.feed_reports r where r.post_id = post) < 3
  );
$$;
revoke execute on function private.sees_post(bigint, uuid, uuid) from public, anon, authenticated;

-- Who liked a post, as `viewer` may see them: their own like first, then the latest; nobody blocked, either way round.
create or replace function private.likers(post bigint, viewer uuid, most int)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('username', w.username, 'avatar_url', w.avatar_url) order by w.own desc, w.created_at desc), '[]')
  from (
    select p.username, p.avatar_url, l.created_at, (l.user_id = viewer) is true as own
    from public.feed_likes l
    join public.profiles p on p.id = l.user_id
    where l.post_id = post and p.username is not null and (viewer is null or not public.is_blocked(l.user_id, viewer))
    order by own desc, l.created_at desc limit most
  ) w;
$$;
revoke execute on function private.likers(bigint, uuid, int) from public, anon, authenticated;

-- The feed, newest first, 20 at a time (`before`: the last id you have): everyone's, or only yours and your friends'. With
-- it, what you've shared already (each one's key, and its post), and whether you may (only a public profile can).
create or replace function public.feed(friends_only boolean default false, before bigint default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with them as (
    select f.*, p.username, p.avatar_url
    from public.feed_posts f
    join public.profiles p on p.id = f.user_id
    where (before is null or f.id < before)
      and (not friends_only or f.user_id = auth.uid() or public.are_friends(f.user_id, auth.uid()))
      and private.sees_post(f.id, f.user_id, auth.uid())
    order by f.id desc limit 20
  )
  select jsonb_build_object(
    'posts', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'username', username, 'avatar_url', avatar_url, 'at', created_at, 'kind', kind, 'token', token, 'ply', ply,
        'starts', starts, 'ends', ends, 'title', title, 'say', say, 'facts', facts,
        'mine', (user_id = auth.uid()) is true,
        'likes', (select count(*) from public.feed_likes l where l.post_id = them.id),
        'liked', exists (select 1 from public.feed_likes l where l.post_id = them.id and l.user_id = auth.uid()),
        'who', private.likers(them.id, auth.uid(), 3)
      ) order by id desc), '[]') from them),
    'shared', (select coalesce(jsonb_object_agg(key, id), '{}') from public.feed_posts where user_id = auth.uid()),
    'may', public.profile_is_public(auth.uid())
  );
$$;
revoke execute on function public.feed(boolean, bigint) from public;
grant execute on function public.feed(boolean, bigint) to anon, authenticated;

-- Everyone who liked a post you can see, a hundred at most.
create or replace function public.post_likes(post bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.likers(f.id, auth.uid(), 100) from public.feed_posts f where f.id = post and private.sees_post(f.id, f.user_id, auth.uid());
$$;
revoke execute on function public.post_likes(bigint) from public;
grant execute on function public.post_likes(bigint) to anon, authenticated;

-- Shares something. Says what happened: its id, or private (your profile isn't public), again (shared already), busy (10 in
-- a day) or wrong (not something the feed takes).
drop function if exists public.share_post(text, text, text, int, text, jsonb);
create or replace function public.share_post(
  kind text, key text, token text default null, ply int default null, starts int default null, ends int default null,
  title text default '', say text default '', facts jsonb default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  made bigint;
begin
  if me is null or not public.profile_is_public(me) then
    return jsonb_build_object('said', 'private');
  end if;
  -- One at a time for an account, so two at once can't both be the tenth.
  perform 1 from public.profiles p where p.id = me for update;
  if (select count(*) from public.feed_posts f where f.user_id = me and f.created_at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('said', 'busy');
  end if;
  insert into public.feed_posts (user_id, kind, key, token, ply, starts, ends, title, say, facts)
  values (
    me, share_post.kind, share_post.key, share_post.token, share_post.ply, share_post.starts, share_post.ends,
    btrim(regexp_replace(coalesce(share_post.title, ''), '\s+', ' ', 'g')), btrim(regexp_replace(coalesce(share_post.say, ''), '\s+', ' ', 'g')),
    coalesce(share_post.facts, '{}')
  )
  returning id into made;
  return jsonb_build_object('said', 'shared', 'id', made);
exception
  when unique_violation then return jsonb_build_object('said', 'again');
  when check_violation or not_null_violation or numeric_value_out_of_range then return jsonb_build_object('said', 'wrong');
end;
$$;
revoke execute on function public.share_post(text, text, text, int, int, int, text, text, jsonb) from public, anon;
grant execute on function public.share_post(text, text, text, int, int, int, text, text, jsonb) to authenticated;

-- Likes a post you can see, or takes your like back. How many it has now; null for a post that isn't there for you.
create or replace function public.like_post(post bigint, liked boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.feed_posts f where f.id = post and private.sees_post(f.id, f.user_id, auth.uid())) then
    return null;
  end if;
  if liked then
    insert into public.feed_likes (post_id, user_id) values (post, auth.uid()) on conflict do nothing;
  else
    delete from public.feed_likes l where l.post_id = post and l.user_id = auth.uid();
  end if;
  return (select count(*) from public.feed_likes l where l.post_id = post);
end;
$$;
revoke execute on function public.like_post(bigint, boolean) from public, anon;
grant execute on function public.like_post(bigint, boolean) to authenticated;

-- Who has liked your posts in the last 30 days, a line a post, the latest like first: how many, and who the latest
-- of them is (the privacy page says whoever posted it is told).
create or replace function public.my_likes()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with likes as (
    select l.post_id, l.created_at, p.username, p.avatar_url
    from public.feed_posts f
    join public.feed_likes l on l.post_id = f.id
    join public.profiles p on p.id = l.user_id
    where f.user_id = auth.uid() and l.user_id <> f.user_id and l.created_at > now() - interval '30 days'
      and not public.is_blocked(l.user_id, f.user_id)
  ),
  posts as (
    select post_id, count(*) as n, max(created_at) as at,
      (array_agg(jsonb_build_object('username', username, 'avatar_url', avatar_url) order by created_at desc))[1] as who
    from likes group by post_id order by max(created_at) desc limit 20
  )
  select coalesce(jsonb_agg(jsonb_build_object('post', post_id, 'likes', n, 'at', at, 'who', who) order by at desc), '[]') from posts;
$$;
revoke execute on function public.my_likes() from public, anon;
grant execute on function public.my_likes() to authenticated;

-- Takes one of your own posts down.
create or replace function public.delete_post(post bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.feed_posts f where f.id = post and f.user_id = auth.uid();
  return found;
end;
$$;
revoke execute on function public.delete_post(bigint) from public, anon;
grant execute on function public.delete_post(bigint) to authenticated;

-- Reports somebody else's.
create or replace function public.report_post(post bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.feed_posts f where f.id = post and f.user_id <> auth.uid() and private.sees_post(f.id, f.user_id, auth.uid())) then
    return false;
  end if;
  insert into public.feed_reports (post_id, user_id) values (post, auth.uid()) on conflict do nothing;
  return true;
end;
$$;
revoke execute on function public.report_post(bigint) from public, anon;
grant execute on function public.report_post(bigint) to authenticated;

-- The daily puzzle (/puzzles/daily), by its day: days are numbered from 1 January 2026, as in lib/puzzles.ts. Who solved
-- it, and what people said of it. Read and changed only through the functions below.
create table if not exists public.daily_solves (
  day int not null check (day between 0 and 100000),
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (day, user_id)
);
create index if not exists daily_solves_user on public.daily_solves (user_id);
-- An answer has a `parent`, always a comment of its own (an answer to an answer joins it there). One taken down that
-- others have answered keeps its place, empty (`gone`).
create table if not exists public.daily_comments (
  id bigint generated always as identity primary key,
  day int not null check (day between 0 and 100000),
  user_id uuid not null references public.profiles (id) on delete cascade,
  parent bigint references public.daily_comments (id) on delete cascade,
  say text not null check (length(say) <= 300),
  gone boolean not null default false,
  created_at timestamptz not null default now(),
  check (gone = (say = ''))
);
create index if not exists daily_comments_day on public.daily_comments (day, id);
create index if not exists daily_comments_parent on public.daily_comments (parent);
create index if not exists daily_comments_user on public.daily_comments (user_id, created_at);
create table if not exists public.daily_comment_likes (
  comment_id bigint not null references public.daily_comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists daily_comment_likes_user on public.daily_comment_likes (user_id);
-- As on the feed: gone for whoever reported it, and for everyone but its writer once three have. To look at them:
-- select * from daily_comments where id in (select comment_id from daily_comment_reports).
create table if not exists public.daily_comment_reports (
  comment_id bigint not null references public.daily_comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists daily_comment_reports_user on public.daily_comment_reports (user_id);

alter table public.daily_solves enable row level security;
alter table public.daily_comments enable row level security;
alter table public.daily_comment_likes enable row level security;
alter table public.daily_comment_reports enable row level security;
revoke all on public.daily_solves, public.daily_comments, public.daily_comment_likes, public.daily_comment_reports from anon, authenticated;

-- Today's number, on this clock (UTC).
create or replace function private.daily_today()
returns int
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'utc')::date - date '2026-01-01';
$$;
revoke execute on function private.daily_today() from public, anon, authenticated;

-- A day's comments as `viewer` may see them: their own, and those of public profiles and friends, neither having blocked
-- the other, that they haven't reported, nor three others; an answer only where what it answers is there. An empty one
-- only while somebody's answer to it is.
create or replace function private.daily_said(for_day int, viewer uuid)
returns setof public.daily_comments
language sql
stable
security definer
set search_path = ''
as $$
  with seen as (
    select c.* from public.daily_comments c
    where c.day = for_day and (
      c.gone
      or (c.user_id = viewer) is true
      or (
        (public.profile_is_public(c.user_id) or public.are_friends(c.user_id, viewer))
        and not public.is_blocked(c.user_id, viewer)
        and not exists (select 1 from public.daily_comment_reports r where r.comment_id = c.id and r.user_id = viewer)
        and (select count(*) from public.daily_comment_reports r where r.comment_id = c.id) < 3
      )
    )
  )
  select s.* from seen s
  where (s.parent is null or exists (select 1 from seen p where p.id = s.parent))
    and (not s.gone or exists (select 1 from seen a where a.parent = s.id));
$$;
revoke execute on function private.daily_said(int, uuid) from public, anon, authenticated;

-- A day's puzzle, at a glance: how many accounts solved it, up to four of them (public profiles and friends, the first to
-- solve it first), whether you're one, how many comments it has, up to three who wrote them, and whether you may (only a
-- public profile can). What they wrote is daily_talk's, asked for once you've finished.
create or replace function public.daily(for_day int)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'solved', (select count(*) from public.daily_solves s where s.day = for_day),
    'who', (
      select coalesce(jsonb_agg(jsonb_build_object('username', w.username, 'avatar_url', w.avatar_url) order by w.created_at), '[]') from (
        select p.username, p.avatar_url, s.created_at
        from public.daily_solves s join public.profiles p on p.id = s.user_id
        where s.day = for_day and s.user_id is distinct from auth.uid()
          and (public.profile_is_public(p.id) or public.are_friends(p.id, auth.uid())) and not public.is_blocked(p.id, auth.uid())
        order by s.created_at limit 4
      ) w
    ),
    'mine', exists (select 1 from public.daily_solves s where s.day = for_day and s.user_id = auth.uid()),
    'comments', (select count(*) from private.daily_said(for_day, auth.uid()) c where not c.gone),
    'talkers', (
      select coalesce(jsonb_agg(jsonb_build_object('username', t.username, 'avatar_url', t.avatar_url) order by t.first), '[]') from (
        select p.username, p.avatar_url, min(c.id) as first
        from private.daily_said(for_day, auth.uid()) c join public.profiles p on p.id = c.user_id
        where not c.gone group by p.id, p.username, p.avatar_url order by min(c.id) limit 3
      ) t
    ),
    'may', public.profile_is_public(auth.uid())
  );
$$;
revoke execute on function public.daily(int) from public;
grant execute on function public.daily(int) to anon, authenticated;

-- What people said of a day's puzzle, the oldest first, 500 at most.
create or replace function public.daily_talk(for_day int)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    case when c.gone then jsonb_build_object('id', c.id, 'parent', c.parent, 'at', c.created_at, 'gone', true)
    else jsonb_build_object(
      'id', c.id, 'parent', c.parent, 'at', c.created_at, 'username', p.username, 'avatar_url', p.avatar_url, 'say', c.say,
      'mine', (c.user_id = auth.uid()) is true,
      'likes', (select count(*) from public.daily_comment_likes l where l.comment_id = c.id),
      'liked', exists (select 1 from public.daily_comment_likes l where l.comment_id = c.id and l.user_id = auth.uid())
    ) end order by c.id), '[]')
  from (select * from private.daily_said(for_day, auth.uid()) order by id limit 500) c
  join public.profiles p on p.id = c.user_id;
$$;
revoke execute on function public.daily_talk(int) from public;
grant execute on function public.daily_talk(int) to anon, authenticated;

-- You solved a day's puzzle: counted once.
create or replace function public.daily_solve(for_day int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid()) or for_day is null or for_day < 0 or for_day > private.daily_today() then
    return false;
  end if;
  insert into public.daily_solves (day, user_id) values (for_day, auth.uid()) on conflict do nothing;
  return true;
end;
$$;
revoke execute on function public.daily_solve(int) from public, anon;
grant execute on function public.daily_solve(int) to authenticated;

-- Says something of a day's puzzle, or answers someone (`answers`: the comment). Says what happened: its id, or private
-- (your profile isn't public), busy (10 in an hour), or wrong (empty, too long, a day to come, or answering what isn't there).
create or replace function public.daily_comment(for_day int, say text, answers bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  words text := btrim(regexp_replace(coalesce(daily_comment.say, ''), '\s+', ' ', 'g'));
  above bigint;
  made bigint;
begin
  if me is null or not public.profile_is_public(me) then
    return jsonb_build_object('said', 'private');
  end if;
  if length(words) not between 1 and 300 or for_day is null or for_day < 0 or for_day > private.daily_today() then
    return jsonb_build_object('said', 'wrong');
  end if;
  if answers is not null then
    select coalesce(c.parent, c.id) into above from private.daily_said(for_day, me) c where c.id = answers;
    if above is null then
      return jsonb_build_object('said', 'wrong');
    end if;
  end if;
  -- One at a time for an account, so two at once can't both be the tenth.
  perform 1 from public.profiles p where p.id = me for update;
  if (select count(*) from public.daily_comments c where c.user_id = me and c.created_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('said', 'busy');
  end if;
  insert into public.daily_comments (day, user_id, parent, say) values (for_day, me, above, words) returning id into made;
  return jsonb_build_object('said', 'sent', 'id', made);
end;
$$;
revoke execute on function public.daily_comment(int, text, bigint) from public, anon;
grant execute on function public.daily_comment(int, text, bigint) to authenticated;

-- Likes a comment you can see, or takes your like back. How many it has now; null for one that isn't there for you.
create or replace function public.like_daily_comment(comment bigint, liked boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.daily_comments c join private.daily_said(c.day, auth.uid()) s on s.id = c.id where c.id = comment and not c.gone
  ) then
    return null;
  end if;
  if liked then
    insert into public.daily_comment_likes (comment_id, user_id) values (comment, auth.uid()) on conflict do nothing;
  else
    delete from public.daily_comment_likes l where l.comment_id = comment and l.user_id = auth.uid();
  end if;
  return (select count(*) from public.daily_comment_likes l where l.comment_id = comment);
end;
$$;
revoke execute on function public.like_daily_comment(bigint, boolean) from public, anon;
grant execute on function public.like_daily_comment(bigint, boolean) to authenticated;

-- Takes one of your own comments down: its words and likes go, and its place too unless it has been answered.
create or replace function public.delete_daily_comment(comment bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- (Held, so an answer can't come in between.)
  perform 1 from public.daily_comments c where c.id = comment and c.user_id = auth.uid() and not c.gone for update;
  if not found then
    return false;
  end if;
  if exists (select 1 from public.daily_comments a where a.parent = comment) then
    delete from public.daily_comment_likes l where l.comment_id = comment;
    update public.daily_comments c set say = '', gone = true where c.id = comment;
  else
    delete from public.daily_comments c where c.id = comment;
  end if;
  return true;
end;
$$;
revoke execute on function public.delete_daily_comment(bigint) from public, anon;
grant execute on function public.delete_daily_comment(bigint) to authenticated;

-- Reports somebody else's.
create or replace function public.report_daily_comment(comment bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.daily_comments c join private.daily_said(c.day, auth.uid()) s on s.id = c.id
    where c.id = comment and not c.gone and c.user_id <> auth.uid()
  ) then
    return false;
  end if;
  insert into public.daily_comment_reports (comment_id, user_id) values (comment, auth.uid()) on conflict do nothing;
  return true;
end;
$$;
revoke execute on function public.report_daily_comment(bigint) from public, anon;
grant execute on function public.report_daily_comment(bigint) to authenticated;

-- Feedback from the app: a bug (what happened, the steps, what was expected) or an idea, with the page it's about, up to
-- three screenshots, and the browser and screen size. Only an account may send, and it reads its own, with our status
-- and reply (set in the dashboard: Table Editor → feedback). `answered_at` moves when either changes, and the app's bell
-- tells the sender. The id is made by the app, so its screenshots can go up first.
create table if not exists public.feedback (
  id uuid primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  kind text not null check (kind in ('bug', 'idea')),
  what text not null check (length(what) between 1 and 2000),
  steps text not null default '' check (length(steps) <= 2000),
  expected text not null default '' check (length(expected) <= 500),
  place text not null default '' check (length(place) < 60),
  path text not null default '' check (length(path) < 200),
  shots text[] not null default '{}' check (cardinality(shots) <= 3),
  client jsonb not null default '{}' check (pg_column_size(client) < 1000),
  build text check (length(build) < 20),
  status text not null default 'sent' check (status in ('sent', 'read', 'planned', 'fixed', 'done', 'not-planned')),
  reply text not null default '' check (length(reply) <= 2000),
  answered_at timestamptz,
  check (kind = 'idea' or length(steps) > 0)
);
create index if not exists feedback_user on public.feedback (user_id, created_at);
create index if not exists feedback_created_at on public.feedback (created_at);

alter table public.feedback enable row level security;

drop policy if exists "Anyone: send" on public.feedback;
drop policy if exists "Accounts: send" on public.feedback;
drop policy if exists "Own rows: read" on public.feedback;
create policy "Accounts: send" on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'sent' and reply = '' and answered_at is null);
create policy "Own rows: read" on public.feedback for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.feedback from anon, authenticated;
grant insert, select on public.feedback to authenticated;

-- A ceiling on feedback per hour, so a script can't fill the database.
create or replace function public.feedback_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.feedback where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Too much feedback right now' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists feedback_limit on public.feedback;
create trigger feedback_limit before insert on public.feedback for each row execute function public.feedback_limit();
revoke execute on function public.feedback_limit() from public, anon, authenticated;

-- Our status or reply changed: the sender's bell hears of it.
create or replace function public.feedback_answered()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status or new.reply is distinct from old.reply then
    new.answered_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists feedback_answered on public.feedback;
create trigger feedback_answered before update on public.feedback for each row execute function public.feedback_answered();
revoke execute on function public.feedback_answered() from public, anon, authenticated;

-- Its screenshots: private, small pictures only, sent before the feedback itself (feedback/<its id>/<n>.jpg). Its sender
-- may look at them again once it's in, when signed in.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback', 'feedback', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Feedback: upload" on storage.objects;
drop policy if exists "Feedback: read own" on storage.objects;
create policy "Feedback: upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'feedback' and name ~ '^[0-9a-f-]{36}/[0-2]\.jpg$');
create policy "Feedback: read own" on storage.objects for select to authenticated
  using (bucket_id = 'feedback' and exists (select 1 from public.feedback f where f.user_id = (select auth.uid()) and storage.objects.name = any (f.shots)));

-- One Lichess connection for all your devices. Lichess's token lets the app play as you, so it's kept encrypted in
-- Supabase Vault, whose key isn't in the database or its backups; the row here only points at it. Nothing reads
-- either but the three functions below, each for the signed-in user's own.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.lichess_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  secret_id uuid not null,
  username text not null check (username ~ '^[A-Za-z0-9_-]{2,30}$'),
  scopes text[] not null default '{}' check (cardinality(scopes) <= 10),
  saved_at timestamptz not null default now()
);
alter table private.lichess_links enable row level security;
revoke all on private.lichess_links from public, anon, authenticated;

-- The token goes with its row: disconnected, replaced, or the account deleted.
create or replace function private.lichess_links_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets where id = old.secret_id;
  return old;
end;
$$;
revoke execute on function private.lichess_links_secret() from public, anon, authenticated;

drop trigger if exists lichess_links_secret on private.lichess_links;
create trigger lichess_links_secret after delete on private.lichess_links for each row execute function private.lichess_links_secret();

-- Keeps your connection, in place of any before it.
create or replace function public.save_lichess(token text, username text, scopes text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if token is null or token !~ '^[A-Za-z0-9_-]{8,200}$' then
    raise exception 'Not a Lichess token' using errcode = '22023';
  end if;
  delete from private.lichess_links l where l.user_id = me;
  insert into private.lichess_links (user_id, secret_id, username, scopes)
  values (me, vault.create_secret(token), save_lichess.username, coalesce(save_lichess.scopes, '{}'));
end;
$$;
revoke execute on function public.save_lichess(text, text, text[]) from public, anon;
grant execute on function public.save_lichess(text, text, text[]) to authenticated;

-- Your connection, for a device of yours; no row when there is none.
create or replace function public.my_lichess()
returns table (token text, username text, scopes text[])
language sql
stable
security definer
set search_path = ''
as $$
  select s.decrypted_secret, l.username, l.scopes
  from private.lichess_links l
  join vault.decrypted_secrets s on s.id = l.secret_id
  where l.user_id = auth.uid();
$$;
revoke execute on function public.my_lichess() from public, anon;
grant execute on function public.my_lichess() to authenticated;

-- Disconnects it everywhere. With a token, only if it's still that one: another device may have connected again since.
create or replace function public.forget_lichess(only_token text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.lichess_links l
  where l.user_id = auth.uid()
    and (only_token is null or exists (select 1 from vault.decrypted_secrets s where s.id = l.secret_id and s.decrypted_secret = only_token));
$$;
revoke execute on function public.forget_lichess(text) from public, anon;
grant execute on function public.forget_lichess(text) to authenticated;

-- Help us get better (/help). Answers to its two questions: how someone would explain a move (coach), and whether a
-- verdict is right (verdict: harsh, right or generous). `item` names the move (src/lib/helpMoves.ts). Anyone may send,
-- with their account when signed in, and nobody reads them through the API: select * from stats.help_answers.
create table if not exists public.help_answers (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  task text not null check (task in ('coach', 'verdict')),
  item text not null check (item ~ '^[0-9]{4}-[0-9]{1,3}$'),
  answer text not null check (length(answer) between 1 and 500),
  build text check (length(build) < 20),
  check (task = 'coach' or answer in ('harsh', 'right', 'generous'))
);
create index if not exists help_answers_created_at on public.help_answers (created_at);
create index if not exists help_answers_user on public.help_answers (user_id);
alter table public.help_answers enable row level security;

drop policy if exists "Anyone: send" on public.help_answers;
create policy "Anyone: send" on public.help_answers for insert to anon, authenticated with check (user_id is null or user_id = (select auth.uid()));
revoke all on public.help_answers from anon, authenticated;
grant insert (task, item, answer, build) on public.help_answers to anon, authenticated;

-- A ceiling per hour, so a script can't fill the database.
create or replace function public.help_answers_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.help_answers where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'Too many answers right now' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists help_answers_limit on public.help_answers;
create trigger help_answers_limit before insert on public.help_answers for each row execute function public.help_answers_limit();
revoke execute on function public.help_answers_limit() from public, anon, authenticated;

-- "They made it better": whose help was used, and what changed. By hand, once they've said their name may show.
create table if not exists public.thanks (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  what text not null check (length(what) between 1 and 80),
  day date not null default current_date
);
create index if not exists thanks_user on public.thanks (user_id);
alter table public.thanks enable row level security;
revoke all on public.thanks from anon, authenticated;

-- Adds a line there, and the club's badge the first time. The name it was for, or null.
create or replace function private.thank(name text, what text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  them text := private.give_badge(name, 'castle');
begin
  if them is not null then
    insert into public.thanks (user_id, what) select id, thank.what from public.profiles where username = them;
  end if;
  return them;
end;
$$;
revoke execute on function private.thank(text, text) from public, anon, authenticated;

-- The people on /help, the latest first: whose help was used, with what changed, and everyone whose profile is public who has
-- a badge for helping. Someone thanked whose profile is private has only the club's badge there. Then the first five
-- supporters.
create or replace function public.help_people()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with thanked as (
    select distinct on (user_id) user_id, what, day from public.thanks order by user_id, day desc, id desc
  ),
  earned as (
    select user_id, max(given_at) as at from public.badges where kind <> 'founder' group by user_id
  ),
  them as (
    select p.username, p.avatar_url, t.what, coalesce(e.at, t.day::timestamptz) as at, (
      select coalesce(jsonb_agg(b), '[]') from jsonb_array_elements(public.badges_of(p.id)) b
      where b ->> 'kind' = 'castle' or (b ->> 'kind' <> 'founder' and public.profile_is_public(p.id))
    ) as badges
    from public.profiles p
    left join thanked t on t.user_id = p.id
    left join earned e on e.user_id = p.id
    where (t.user_id is not null or (e.user_id is not null and public.profile_is_public(p.id)))
      and lower(p.username) <> 'playreview' and not public.is_blocked(p.id, auth.uid())
    order by 4 desc limit 20
  )
  select jsonb_build_object(
    'people', (
      select coalesce(jsonb_agg(jsonb_build_object('username', username, 'avatar_url', avatar_url, 'what', what, 'badges', badges) order by at desc), '[]') from them
    ),
    'first', (
      select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'no', b.no) order by b.no), '[]')
      from public.badges b join public.profiles p on p.id = b.user_id where b.kind = 'first'
    )
  );
$$;
revoke execute on function public.help_people() from public;
grant execute on function public.help_people() to anon, authenticated;

-- Everyone with a supporter's badge, the latest first, for the donate page: the first five always, the others when their
-- profile is theirs to see.
create or replace function public.supporters()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'no', b.no, 'day', (b.given_at at time zone 'utc')::date) order by b.given_at desc, b.no desc), '[]')
  from public.badges b join public.profiles p on p.id = b.user_id
  where b.kind = 'first' or (b.kind = 'supporter' and public.profile_is_public(p.id));
$$;
revoke execute on function public.supporters() from public;
grant execute on function public.supporters() to anon, authenticated;

-- Donations by UPI: the donor pays the UPI ID on /donate and sends the payment's ID or a screenshot (scripts/donate-pay.js).
-- The owner finds the money in the account and presses Confirm in the log (/donate#log): only then is there a receipt,
-- a badge and a message. Buy Me a Coffee and GitHub Sponsors keep their own.
create table if not exists private.donations (
  id bigint generated always as identity primary key,
  key uuid not null unique default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  paise integer not null check (paise between 100 and 10000000),
  tid text check (tid ~ '^[A-Z0-9]{8,40}$'),
  shot text check (length(shot) <= 700000 and shot ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'),
  email text check (length(email) <= 200 and email ~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$'),
  state text not null default 'sent' check (state in ('sent', 'paid', 'missing')),
  no integer unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check (state <> 'sent' or tid is not null or shot is not null),
  check ((state = 'paid') = (no is not null and paid_at is not null))
);
create unique index if not exists donations_tid on private.donations (tid) where state <> 'missing';
create index if not exists donations_user on private.donations (user_id);
alter table private.donations enable row level security;
revoke all on private.donations from public, anon, authenticated;

-- Whose log it is, and who is told of each one. Set by hand: insert into private.owner (user_id) values (…).
create table if not exists private.owner (
  one boolean primary key default true check (one),
  user_id uuid not null references public.profiles (id) on delete cascade
);
alter table private.owner enable row level security;
revoke all on private.owner from public, anon, authenticated;

-- "Get your receipt": what to look for in the account. With k, one we couldn't find is sent again. Answers {key} or {error}.
create or replace function public.donation_send(rupees integer, tid text default null, shot text default null, email text default null, k uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  who text;
  boss uuid;
  code text := nullif(upper(regexp_replace(coalesce(donation_send.tid, ''), '\s', '', 'g')), '');
  picture text := nullif(donation_send.shot, '');
  mail text := nullif(trim(donation_send.email), '');
  made uuid;
begin
  if rupees is null or rupees not between 1 and 100000 or (code is null and picture is null) then
    return jsonb_build_object('error', 'bad');
  end if;
  if (me is null and (select count(*) from private.donations d where d.user_id is null and d.state <> 'paid' and d.created_at > now() - interval '1 day') >= 50)
    or (me is not null and (select count(*) from private.donations d where d.user_id = me and d.state <> 'paid' and d.created_at > now() - interval '1 day') >= 10) then
    return jsonb_build_object('error', 'busy');
  end if;
  select username into who from public.profiles where id = me;
  begin
    if k is not null then
      update private.donations d set paise = rupees * 100, tid = code, shot = picture, email = coalesce(mail, d.email), state = 'sent', created_at = now()
        where d.key = k and d.state = 'missing' and (d.user_id is null or d.user_id = me) returning d.key into made;
    end if;
    if made is null then
      insert into private.donations (user_id, paise, tid, shot, email)
        values (case when who is null then null else me end, rupees * 100, code, picture, case when who is null then mail end) returning key into made;
    end if;
  exception
    when unique_violation then return jsonb_build_object('error', 'used');
    when check_violation then return jsonb_build_object('error', 'bad');
  end;
  select user_id into boss from private.owner;
  if boss is not null then
    insert into public.messages (sender, recipient, body) values (null, boss,
      E'# New donation\n\n' || coalesce(who, 'A guest') || ' says they sent ₹' || trim(to_char(rupees, 'FM99,99,999')) || E'.\n\n[Check it](/donate#log)');
  end if;
  return jsonb_build_object('key', made);
end;
$$;
revoke execute on function public.donation_send(integer, text, text, text, uuid) from public;
grant execute on function public.donation_send(integer, text, text, text, uuid) to anon, authenticated;

-- The receipt, for whoever has its link: never the transaction ID, the screenshot or the email.
create or replace function public.donation(k uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'username', p.username, 'paise', d.paise, 'state', d.state, 'mailed', d.email is not null,
    'day', (d.paid_at at time zone 'Asia/Kolkata')::date, 'no', d.no, 'mine', coalesce(d.user_id = auth.uid(), false),
    'badge', (select jsonb_build_object('kind', b.kind, 'no', b.no) from public.badges b where b.user_id = d.user_id and b.kind in ('first', 'supporter') order by b.kind limit 1)
  )
  from private.donations d left join public.profiles p on p.id = d.user_id
  where d.key = k;
$$;
revoke execute on function public.donation(uuid) from public;
grant execute on function public.donation(uuid) to anon, authenticated;

-- A guest who logs in afterwards makes it theirs: the badge now, or with the message once it's confirmed.
create or replace function public.claim_donation(k uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  who text;
  now_paid boolean;
begin
  select username into who from public.profiles where id = auth.uid();
  if who is null then
    return false;
  end if;
  update private.donations d set user_id = auth.uid(), email = null where d.key = k and d.user_id is null returning d.state = 'paid' into now_paid;
  if now_paid is null then
    return false;
  end if;
  if now_paid then
    perform private.give_badge(who, 'supporter');
  end if;
  return true;
end;
$$;
revoke execute on function public.claim_donation(uuid) from public, anon;
grant execute on function public.claim_donation(uuid) to authenticated;

-- The log, a screenshot in it, and its two buttons: for the owner alone, nothing for anyone else.
create or replace function public.donation_log()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(r.o order by r.waits desc, r.at desc), '[]'::jsonb)
  from (
    select d.state = 'sent' as waits, d.created_at as at, jsonb_build_object('id', d.id, 'key', d.key, 'username', p.username, 'email', d.email, 'paise', d.paise,
      'tid', d.tid, 'shot', d.shot is not null, 'state', d.state, 'at', d.created_at) as o
    from private.donations d left join public.profiles p on p.id = d.user_id
    order by waits desc, at desc limit 300
  ) r
  having exists (select 1 from private.owner w where w.user_id = auth.uid());
$$;
revoke execute on function public.donation_log() from public, anon;
grant execute on function public.donation_log() to authenticated;

create or replace function public.donation_shot(d bigint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select x.shot from private.donations x where x.id = d and exists (select 1 from private.owner w where w.user_id = auth.uid());
$$;
revoke execute on function public.donation_shot(bigint) from public, anon;
grant execute on function public.donation_shot(bigint) to authenticated;

-- Confirm (the money is in the account: a receipt number, the badge, a message, and the screenshot goes) or Not found.
create or replace function public.donation_settle(d bigint, arrived boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  x private.donations;
  who text;
  sum text;
begin
  if not exists (select 1 from private.owner w where w.user_id = auth.uid()) then
    return false;
  end if;
  perform pg_advisory_xact_lock(7320102);
  select * into x from private.donations where id = d for update;
  if x.id is null or arrived is null or x.state = 'paid' or (x.state = 'missing' and not arrived) then
    return false;
  end if;
  sum := '₹' || trim(to_char(x.paise / 100, 'FM99,99,999'));
  select username into who from public.profiles where id = x.user_id;
  if arrived then
    update private.donations set state = 'paid', shot = null, paid_at = now(), no = (select coalesce(max(y.no), 0) + 1 from private.donations y) where id = d;
    if who is not null then
      perform private.give_badge(who, 'supporter');
      insert into public.messages (sender, recipient, body) values (null, x.user_id,
        E'# Thank you!\n\nYour ' || sum || E' arrived. You’re helping keep Rookahead free for everyone, and your supporter badge is on your profile.\n\n[See your receipt](/donate#receipt=' || x.key || ')');
    end if;
  else
    update private.donations set state = 'missing', shot = null where id = d;
    if who is not null then
      insert into public.messages (sender, recipient, body) values (null, x.user_id,
        E'# We couldn’t find your payment\n\nWe looked for your ' || sum || E' but couldn’t find it. Check the transaction ID and send it again.\n\n[Send it again](/donate#receipt=' || x.key || ')');
    end if;
  end if;
  return true;
end;
$$;
revoke execute on function public.donation_settle(bigint, boolean) from public, anon;
grant execute on function public.donation_settle(bigint, boolean) to authenticated;

-- The jobs someone has joined on /help. A supporter's isn't one: donating is all there is to it.
create table if not exists public.contributors (
  user_id uuid not null references public.profiles (id) on delete cascade,
  job text not null check (job in ('analyst', 'tester', 'bug', 'designer', 'crew')),
  joined_at timestamptz not null default now(),
  primary key (user_id, job)
);
alter table public.contributors enable row level security;
revoke all on public.contributors from anon, authenticated;

-- Your jobs, and how many moves you've explained (10 at most, each move once); with the tenth comes the analyst's badge.
-- How far along the others are is in my_badges.
create or replace function public.my_roles()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  explained int;
begin
  if not exists (select 1 from public.profiles where id = me) then
    return null;
  end if;
  select count(distinct item) into explained from public.help_answers where user_id = me and task = 'coach';
  if explained >= 10 then
    insert into public.badges (user_id, kind) values (me, 'analyst') on conflict do nothing;
  end if;
  return jsonb_build_object(
    'jobs', (select coalesce(jsonb_agg(job order by joined_at, job), '[]') from public.contributors where user_id = me),
    'explained', least(10, explained)
  );
end;
$$;
revoke execute on function public.my_roles() from public, anon;
grant execute on function public.my_roles() to authenticated;

create or replace function public.join_job(job text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if join_job.job in ('analyst', 'tester', 'bug', 'designer', 'crew') then
    insert into public.contributors (user_id, job) select id, join_job.job from public.profiles where id = auth.uid() on conflict do nothing;
  end if;
  return public.my_roles();
end;
$$;
revoke execute on function public.join_job(text) from public, anon;
grant execute on function public.join_job(text) to authenticated;

-- For the dashboard: who saw the Help us card, opened the page and pressed what on it (the usage log's `help`), per
-- account and per day (India time), and the answers with names.
create or replace view stats.help_per_user as
select
  coalesce(p.username, u.email) as who,
  min(e.at) filter (where e.detail = 'seen') at time zone 'Asia/Kolkata' as first_saw,
  count(*) filter (where e.detail = 'seen') as days_seen,
  count(*) filter (where e.detail = 'card') as clicked,
  bool_or(e.detail = 'closed') as closed,
  count(*) filter (where e.detail = 'page') as opened,
  count(*) filter (where e.detail = 'tester') as tester,
  count(*) filter (where e.detail = 'coach') as coach,
  count(*) filter (where e.detail = 'verdict') as verdict,
  count(*) filter (where e.detail = 'design') as design,
  count(*) filter (where e.detail = 'donate') as donate,
  string_agg(distinct e.platform, ', ') as platforms,
  count(*) filter (where e.detail = 'invite') as invite,
  count(*) filter (where e.detail in ('invite-copy', 'invite-send')) as sent_link
from public.usage_events e
join auth.users u on u.id = e.user_id
left join public.profiles p on p.id = e.user_id
where e.event = 'help'
group by e.user_id, p.username, u.email
order by clicked desc, opened desc, first_saw;

create or replace view stats.help_per_day as
select
  (at at time zone 'Asia/Kolkata')::date as day,
  count(distinct user_id) filter (where detail = 'seen') as saw,
  count(distinct user_id) filter (where detail = 'card') as clicked,
  count(distinct user_id) filter (where detail = 'closed') as closed,
  count(distinct user_id) filter (where detail = 'page') as opened,
  count(distinct user_id) filter (where detail = 'tester') as tester,
  count(distinct user_id) filter (where detail in ('coach', 'analyst')) as coach,
  count(distinct user_id) filter (where detail = 'verdict') as verdict,
  count(distinct user_id) filter (where detail in ('design', 'designer')) as design,
  count(distinct user_id) filter (where detail = 'donate') as donate,
  count(distinct user_id) filter (where detail in ('invite', 'crew')) as invite,
  count(distinct user_id) filter (where detail in ('invite-copy', 'invite-send')) as sent_link
from public.usage_events
where event = 'help'
group by 1
order by 1 desc;

-- How Home's banners do: who saw each one, tapped it, closed it, or said they had the app already.
create or replace view stats.banners_per_day as
select
  (at at time zone 'Asia/Kolkata')::date as day,
  split_part(detail, '-', 2) as banner,
  count(distinct user_id) filter (where detail like 'saw-%') as saw,
  count(distinct user_id) filter (where detail like 'tap-%') as tapped,
  count(distinct user_id) filter (where detail like 'shut-%') as closed,
  count(distinct user_id) filter (where detail like 'have-%') as have_it
from public.usage_events
where event = 'help' and detail ~ '^(saw|tap|shut|have)-'
group by 1, 2
order by 1 desc, 2;

-- Who joined which job, and whether they have its badge yet.
create or replace view stats.contributors as
select p.username, c.job, c.joined_at at time zone 'Asia/Kolkata' as joined_ist,
  exists (select 1 from public.badges b where b.user_id = c.user_id and b.kind = c.job) as has_badge
from public.contributors c join public.profiles p on p.id = c.user_id
order by c.joined_at desc;

create or replace view stats.help_answers as
select a.created_at at time zone 'Asia/Kolkata' as at_ist, coalesce(p.username, u.email, 'guest') as who, a.task, a.item, a.answer
from public.help_answers a
left join auth.users u on u.id = a.user_id
left join public.profiles p on p.id = a.user_id
order by a.created_at desc;

-- Invites: per person, how often their link was opened, who joined with it and who stayed (used Rookahead on 3 days); and
-- each friend who joined.
create or replace view stats.invites as
select
  p.username as who,
  coalesce((select sum(opens) from private.invite_opens o where o.inviter = p.id), 0) as opened,
  (select count(*) from private.invites i where i.inviter = p.id) as joined,
  (select count(*) from private.invites i where i.inviter = p.id and private.days_used(i.user_id) >= 3) as stayed,
  exists (select 1 from public.badges b where b.user_id = p.id and b.kind = 'crew') as has_badge
from public.profiles p
where p.id in (select inviter from private.invite_opens union select inviter from private.invites)
order by stayed desc, joined desc, opened desc;

create or replace view stats.invited as
select f.username as friend, p.username as invited_by, i.joined_at at time zone 'Asia/Kolkata' as joined_ist, private.days_used(i.user_id) as days, private.days_used(i.user_id) >= 3 as stayed
from private.invites i
join public.profiles f on f.id = i.user_id
join public.profiles p on p.id = i.inviter
order by i.joined_at desc;

-- ── Friend games ──
-- Casual games between two people, played on Rookahead itself: a friend asked by name, or whoever opens the link first.
-- The players may have no Lichess account, and the one who joins may have no account at all (they hold a key instead).
-- The database keeps the moves, whose turn it is and the clocks, all through the functions below; each player's board
-- checks that the moves are legal. Every change is told to whoever has the game open on the private channel
-- game:<code>, which only the database can write to.
create table if not exists private.friend_games (
  -- The address (/game/<code>): 80 random bits, so it can't be guessed.
  id text primary key check (id ~ '^[a-z2-7]{16}$'),
  host uuid references public.profiles (id) on delete cascade,
  -- Asked by name: only they can take it. Null: a link.
  invited uuid references public.profiles (id) on delete cascade,
  white uuid references public.profiles (id) on delete cascade,
  black uuid references public.profiles (id) on delete cascade,
  white_name text not null default '',
  black_name text not null default '',
  -- The side of a player without an account, and their key, hashed.
  guest text check (guest in ('white', 'black')),
  guest_key text,
  -- What the host picked, for the invite to say.
  picked text not null check (picked in ('white', 'black', 'random')),
  initial_ms integer not null check (initial_ms between 60000 and 3600000),
  increment_ms integer not null check (increment_ms between 0 and 60000),
  status text not null default 'waiting' check (status in ('waiting', 'started', 'mate', 'stalemate', 'draw', 'resign', 'outoftime', 'aborted', 'noStart', 'declined', 'cancelled')),
  moves text[] not null default '{}',
  -- What was left on the mover's clock after each move, ms.
  clocks integer[] not null default '{}',
  white_ms integer not null,
  black_ms integer not null,
  -- When the side to move began to think.
  moved_at timestamptz not null default now(),
  -- Sides that haven't the pieces to ever give mate: when the other runs out of time, it's a draw.
  lone text not null default '' check (lone in ('', 'white', 'black', 'both')),
  winner text check (winner in ('white', 'black')),
  draw_by text check (draw_by in ('white', 'black')),
  rematch_by text check (rematch_by in ('white', 'black')),
  next text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index if not exists friend_games_host on private.friend_games (host, created_at);
create index if not exists friend_games_invited on private.friend_games (invited, created_at) where invited is not null;
create index if not exists friend_games_white on private.friend_games (white) where white is not null;
create index if not exists friend_games_black on private.friend_games (black) where black is not null;
create index if not exists friend_games_created on private.friend_games (created_at);
alter table private.friend_games enable row level security;
revoke all on private.friend_games from public, anon, authenticated;

-- An invite stays open this long.
create or replace function private.friend_invite_open(g private.friend_games)
returns boolean
language sql
stable
set search_path = ''
as $$
  select g.status = 'waiting' and g.created_at > now() - interval '30 minutes';
$$;

create or replace function private.friend_game_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('abcdefghijklmnopqrstuvwxyz234567', (get_byte(b.bytes, i) & 31) + 1, 1), '')
  from (select extensions.gen_random_bytes(16) as bytes) b, generate_series(0, 15) i;
$$;

-- Which side the asker plays: by their account, or by the key of a player without one.
create or replace function private.friend_game_side(g private.friend_games, key text)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when auth.uid() is not null and g.white = auth.uid() then 'white'
    when auth.uid() is not null and g.black = auth.uid() then 'black'
    when g.guest is not null and length(key) >= 20 and g.guest_key = encode(sha256(convert_to(key, 'UTF8')), 'hex') then g.guest
  end;
$$;

-- The game as the players' boards get it. `spent`: how long the side to move has been thinking.
create or replace function private.friend_game_json(g private.friend_games)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', g.id,
    'status', case when g.status = 'waiting' and not private.friend_invite_open(g) then 'cancelled' else g.status end,
    'host', (select p.username from public.profiles p where p.id = g.host),
    'hostAvatar', (select p.avatar_url from public.profiles p where p.id = g.host),
    'invited', (select p.username from public.profiles p where p.id = g.invited),
    'picked', g.picked,
    'white', jsonb_build_object('name', g.white_name, 'avatar', (select p.avatar_url from public.profiles p where p.id = g.white)),
    'black', jsonb_build_object('name', g.black_name, 'avatar', (select p.avatar_url from public.profiles p where p.id = g.black)),
    'initial', g.initial_ms,
    'increment', g.increment_ms,
    'moves', array_to_string(g.moves, ' '),
    'clocks', to_jsonb(g.clocks),
    'wtime', g.white_ms,
    'btime', g.black_ms,
    'spent', greatest(0, round(extract(epoch from now() - g.moved_at) * 1000)),
    'winner', g.winner,
    'draw', g.draw_by,
    'rematch', g.rematch_by,
    'next', g.next,
    'started', round(extract(epoch from coalesce(g.started_at, g.created_at)) * 1000)
  );
$$;

create or replace function private.friend_game_tell(g private.friend_games)
returns void
language sql
volatile
set search_path = ''
as $$
  select realtime.send(private.friend_game_json(g), 'game', 'game:' || g.id, true);
$$;

-- Tells someone's open pages to look again at who has challenged them.
create or replace function private.friend_ask_tell(who uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  select realtime.send('{}'::jsonb, 'asked', 'you:' || who, true) where who is not null;
$$;

-- The game, locked, once the clock has had its say: a first move that never came (2 minutes) calls it off, and a side
-- out of time loses, or draws when the other could never give mate.
create or replace function private.friend_game_now(code text)
returns private.friend_games
language plpgsql
volatile
set search_path = ''
as $$
declare
  g private.friend_games;
  n integer;
  turn text;
  spent double precision;
begin
  select * into g from private.friend_games where id = code for update;
  if not found or g.status <> 'started' then
    return g;
  end if;
  n := cardinality(g.moves);
  turn := case when n % 2 = 0 then 'white' else 'black' end;
  spent := extract(epoch from now() - g.moved_at) * 1000;
  if n < 2 then
    if spent > 120000 then
      update private.friend_games set status = 'noStart', ended_at = now() where id = code returning * into g;
      perform private.friend_game_tell(g);
    end if;
  elsif spent > (case turn when 'white' then g.white_ms else g.black_ms end) + 250 then
    update private.friend_games set
      status = 'outoftime',
      winner = case when lone in ('both', case turn when 'white' then 'black' else 'white' end) then null when turn = 'white' then 'black' else 'white' end,
      white_ms = case turn when 'white' then 0 else white_ms end,
      black_ms = case turn when 'black' then 0 else black_ms end,
      moved_at = now(),
      draw_by = null,
      ended_at = now()
    where id = code returning * into g;
    perform private.friend_game_tell(g);
  end if;
  return g;
end;
$$;
revoke execute on function private.friend_invite_open(private.friend_games), private.friend_game_code(), private.friend_game_side(private.friend_games, text),
  private.friend_game_json(private.friend_games), private.friend_game_tell(private.friend_games), private.friend_ask_tell(uuid), private.friend_game_now(text)
  from public, anon, authenticated;

-- A new game, waiting for its other player: `friend` by name, or whoever opens the link. It takes the place of one of
-- yours still waiting.
create or replace function public.new_friend_game(clock text, color text, friend text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_name text;
  them uuid;
  side text;
  g private.friend_games;
  old uuid;
  initial integer;
begin
  select username into my_name from public.profiles where id = me;
  if my_name is null then
    return jsonb_build_object('error', 'account');
  end if;
  if clock is null or clock not in ('3+0', '3+2', '5+0', '5+3', '10+0', '10+5', '15+10', '30+0', '30+20') or color is null or color not in ('white', 'black', 'random') then
    return jsonb_build_object('error', 'bad');
  end if;
  if friend is not null then
    select p.id into them from public.profiles p
    join public.friendships f on f.status = 'accepted' and least(f.requester, f.addressee) = least(me, p.id) and greatest(f.requester, f.addressee) = greatest(me, p.id)
    where lower(p.username) = lower(friend) and p.id <> me and not public.is_blocked(me, p.id);
    if them is null then
      return jsonb_build_object('error', 'not-friends');
    end if;
  end if;
  if (select count(*) from private.friend_games where host = me and created_at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('error', 'busy');
  end if;
  -- Both players keep their finished games in My games; here they go after a month.
  delete from private.friend_games where created_at < now() - interval '30 days';
  for old in update private.friend_games set status = 'cancelled', ended_at = now() where host = me and status = 'waiting' returning invited loop
    perform private.friend_ask_tell(old);
  end loop;
  side := case when color = 'random' then case when random() < 0.5 then 'white' else 'black' end else color end;
  initial := split_part(clock, '+', 1)::integer * 60000;
  insert into private.friend_games (id, host, invited, white, black, white_name, black_name, picked, initial_ms, increment_ms, white_ms, black_ms)
  values (
    private.friend_game_code(), me, them,
    case side when 'white' then me end, case side when 'black' then me end,
    case side when 'white' then my_name else '' end, case side when 'black' then my_name else '' end,
    color, initial, split_part(clock, '+', 2)::integer * 1000, initial, initial
  ) returning * into g;
  perform private.friend_ask_tell(them);
  return private.friend_game_json(g) || jsonb_build_object('you', side);
end;
$$;

-- A game by its code, and which side of it is yours, if either.
create or replace function public.friend_game(code text, key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  g private.friend_games := private.friend_game_now(code);
begin
  if g.id is null then
    return null;
  end if;
  return private.friend_game_json(g) || jsonb_build_object('you', private.friend_game_side(g, key), 'yours', g.host is not null and g.host is not distinct from auth.uid());
end;
$$;

-- Takes the free side, and the game is on. `key`: made up by the browser of somebody without an account, theirs from then on.
create or replace function public.join_friend_game(code text, key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_name text;
  side text;
  g private.friend_games := private.friend_game_now(code);
begin
  if g.id is null then
    return jsonb_build_object('error', 'gone');
  end if;
  side := private.friend_game_side(g, key);
  if side is not null and g.status <> 'waiting' then
    return private.friend_game_json(g) || jsonb_build_object('you', side);
  end if;
  if side is not null then
    return jsonb_build_object('error', 'own');
  end if;
  if g.status = 'started' or (g.invited is not null and g.invited is distinct from me) then
    return jsonb_build_object('error', 'taken');
  end if;
  if not private.friend_invite_open(g) or g.host is null or (me is not null and public.is_blocked(me, g.host)) then
    return jsonb_build_object('error', 'gone');
  end if;
  select username into my_name from public.profiles where id = me;
  if my_name is null then
    me := null;
    if key is null or length(key) not between 20 and 100 then
      return jsonb_build_object('error', 'bad');
    end if;
  end if;
  side := case when g.white is null then 'white' else 'black' end;
  update private.friend_games set
    white = case side when 'white' then me else white end,
    black = case side when 'black' then me else black end,
    white_name = case side when 'white' then coalesce(my_name, 'Guest') else white_name end,
    black_name = case side when 'black' then coalesce(my_name, 'Guest') else black_name end,
    guest = case when me is null then side end,
    guest_key = case when me is null then encode(sha256(convert_to(key, 'UTF8')), 'hex') end,
    status = 'started',
    started_at = now(),
    moved_at = now()
  where id = code returning * into g;
  perform private.friend_game_tell(g);
  perform private.friend_ask_tell(g.invited);
  return private.friend_game_json(g) || jsonb_build_object('you', side);
end;
$$;

-- Your move, as the `ply`th of the game (so one sent twice counts once). `ends`: it mates, stalemates or draws. `lone`:
-- the sides left without the pieces to mate.
create or replace function public.play_friend_move(code text, ply integer, uci text, ends text default null, lone text default '', key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  g private.friend_games := private.friend_game_now(code);
  side text;
  n integer;
  took integer;
  left_ms integer;
begin
  side := private.friend_game_side(g, key);
  if side is null then
    return jsonb_build_object('error', 'gone');
  end if;
  n := cardinality(g.moves);
  -- Sent again after its answer was lost: it's in.
  if ply = n and g.moves[ply] = uci then
    return private.friend_game_json(g) || jsonb_build_object('you', side);
  end if;
  if g.status <> 'started' then
    return jsonb_build_object('error', 'over');
  end if;
  if ply is distinct from n + 1 or side <> (case when n % 2 = 0 then 'white' else 'black' end) then
    return jsonb_build_object('error', 'turn');
  end if;
  if uci is null or uci !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' or n >= 800 or (ends is not null and ends not in ('mate', 'stalemate', 'draw')) or coalesce(lone, '') not in ('', 'white', 'black', 'both') then
    return jsonb_build_object('error', 'bad');
  end if;
  left_ms := case side when 'white' then g.white_ms else g.black_ms end;
  -- The clocks run once both sides have moved; a quarter of a second of each move is the network's.
  if n >= 2 then
    took := greatest(0, round(extract(epoch from now() - g.moved_at) * 1000) - 250);
    left_ms := greatest(1, left_ms - took) + g.increment_ms;
  end if;
  update private.friend_games set
    moves = moves || uci,
    clocks = clocks || left_ms,
    white_ms = case side when 'white' then left_ms else white_ms end,
    black_ms = case side when 'black' then left_ms else black_ms end,
    moved_at = now(),
    lone = coalesce(play_friend_move.lone, ''),
    -- Moving on turns down a draw they offered; one you offered stands.
    draw_by = case when ends is null and draw_by = side then draw_by end,
    status = coalesce(ends, status),
    winner = case when ends = 'mate' then side end,
    ended_at = case when ends is not null then now() end
  where id = code returning * into g;
  perform private.friend_game_tell(g);
  return private.friend_game_json(g) || jsonb_build_object('you', side);
end;
$$;

-- Everything else a player does: cancel or decline an invite, abort (until both have moved), resign, offer or accept a
-- draw, turn one down, and the same for a rematch, which starts with the colours swapped.
create or replace function public.friend_game_act(code text, act text, key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  g private.friend_games := private.friend_game_now(code);
  side text;
  them text;
  n integer;
  again private.friend_games;
begin
  if g.id is null then
    return jsonb_build_object('error', 'gone');
  end if;
  if act = 'decline' and g.status = 'waiting' and g.invited = auth.uid() then
    update private.friend_games set status = 'declined', ended_at = now() where id = code returning * into g;
    perform private.friend_game_tell(g);
    perform private.friend_ask_tell(g.invited);
    return private.friend_game_json(g);
  end if;
  side := private.friend_game_side(g, key);
  if side is null then
    return jsonb_build_object('error', 'gone');
  end if;
  them := case side when 'white' then 'black' else 'white' end;
  n := cardinality(g.moves);
  if act = 'cancel' and g.status = 'waiting' then
    update private.friend_games set status = 'cancelled', ended_at = now() where id = code returning * into g;
    perform private.friend_ask_tell(g.invited);
  elsif g.status = 'started' and act = 'abort' and n < 2 then
    update private.friend_games set status = 'aborted', ended_at = now() where id = code returning * into g;
  elsif g.status = 'started' and act = 'resign' and n >= 2 then
    update private.friend_games set status = 'resign', winner = them, draw_by = null, ended_at = now() where id = code returning * into g;
  elsif g.status = 'started' and act = 'draw' and n >= 2 then
    if g.draw_by = them then
      update private.friend_games set status = 'draw', draw_by = null, ended_at = now() where id = code returning * into g;
    else
      update private.friend_games set draw_by = side where id = code returning * into g;
    end if;
  elsif g.status = 'started' and act = 'void' and n > 0 and side = (case when n % 2 = 0 then 'white' else 'black' end) then
    -- Their last move isn't one chess allows (only a tampered board sends that): there's no going on from it.
    update private.friend_games set status = 'aborted', draw_by = null, ended_at = now() where id = code returning * into g;
  elsif g.status = 'started' and act = 'nodraw' then
    update private.friend_games set draw_by = null where id = code returning * into g;
  elsif g.ended_at is not null and g.started_at is not null and act = 'rematch' then
    if g.next is not null then
      null;
    elsif g.rematch_by = them then
      if g.white is not null and g.black is not null and public.is_blocked(g.white, g.black) then
        return jsonb_build_object('error', 'gone');
      end if;
      insert into private.friend_games (id, host, white, black, white_name, black_name, guest, guest_key, picked, initial_ms, increment_ms, white_ms, black_ms, status, started_at)
      values (
        private.friend_game_code(), g.host, g.black, g.white, g.black_name, g.white_name,
        case g.guest when 'white' then 'black' when 'black' then 'white' end, g.guest_key,
        g.picked, g.initial_ms, g.increment_ms, g.initial_ms, g.initial_ms, 'started', now()
      ) returning * into again;
      update private.friend_games set next = again.id, rematch_by = null where id = code returning * into g;
    else
      update private.friend_games set rematch_by = side where id = code returning * into g;
    end if;
  elsif act = 'norematch' then
    update private.friend_games set rematch_by = null where id = code returning * into g;
  else
    return jsonb_build_object('error', 'late');
  end if;
  perform private.friend_game_tell(g);
  return private.friend_game_json(g) || jsonb_build_object('you', side);
end;
$$;

-- Who's waiting for your answer: friends' challenges still open, the latest first.
create or replace function public.my_friend_asks()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(private.friend_game_json(g) order by g.created_at desc), '[]')
  from private.friend_games g
  where g.invited = auth.uid() and private.friend_invite_open(g) and g.host is not null and not public.is_blocked(g.host, g.invited);
$$;

revoke execute on function public.new_friend_game(text, text, text), public.friend_game(text, text), public.join_friend_game(text, text),
  public.play_friend_move(text, integer, text, text, text, text), public.friend_game_act(text, text, text), public.my_friend_asks()
  from public, anon, authenticated;
grant execute on function public.new_friend_game(text, text, text), public.my_friend_asks() to authenticated;
grant execute on function public.friend_game(text, text), public.join_friend_game(text, text), public.play_friend_move(text, integer, text, text, text, text),
  public.friend_game_act(text, text, text) to anon, authenticated;

-- Listening: a game's channel by its code, and your own for challenges. There's no way in for sending.
drop policy if exists "Friend games: listen" on realtime.messages;
create policy "Friend games: listen" on realtime.messages for select to anon, authenticated
  using (extension = 'broadcast' and ((select realtime.topic()) ~ '^game:[a-z2-7]{16}$' or (select realtime.topic()) = 'you:' || (select auth.uid())::text));

-- Per day: friend games started and finished, and how many had a player without an account.
create or replace view stats.friend_games_per_day as
select
  (created_at at time zone 'Asia/Kolkata')::date as day,
  count(*) as made,
  count(*) filter (where started_at is not null) as played,
  count(*) filter (where status in ('mate', 'stalemate', 'draw', 'resign', 'outoftime')) as finished,
  count(*) filter (where guest is not null) as with_a_guest
from private.friend_games
group by 1
order by 1 desc;

-- Second chance: the five letters an account's puzzle IDs start with (#MLORD12), its own for good. Made the first time they're
-- asked for, out of the username (its first letter and its last four, as lib/puzzleId.ts); taken already, the end is drawn anew.
create table if not exists public.puzzle_codes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z]{5}$')
);
alter table public.puzzle_codes enable row level security;
revoke all on public.puzzle_codes from anon, authenticated;

create or replace function public.my_puzzle_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  name text;
  want text;
  mine text;
begin
  select code into mine from public.puzzle_codes where user_id = me;
  if found then
    return mine;
  end if;
  select upper(regexp_replace(username, '[^A-Za-z]', '', 'g')) into name from public.profiles where id = me;
  if not found then
    return null;
  end if;
  if length(name) > 5 then
    name := left(name, 1) || right(name, 4);
  end if;
  for tries in 0..40 loop
    want := left(name, greatest(0, 5 - (tries + 3) / 4));
    while length(want) < 5 loop
      want := want || substr('BCDFGHJKLMNPQRSTVWXZ', 1 + floor(random() * 20)::integer, 1);
    end loop;
    insert into public.puzzle_codes (user_id, code) values (me, want) on conflict do nothing;
    select code into mine from public.puzzle_codes where user_id = me;
    if found then
      return mine;
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function public.my_puzzle_code() from public, anon;
grant execute on function public.my_puzzle_code() to authenticated;
