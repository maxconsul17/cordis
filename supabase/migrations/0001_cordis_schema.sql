-- =============================================================================
-- Cordis Production Schema for Supabase (PostgreSQL + RLS + Realtime + Storage)
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text not null,
  avatar_url text,
  status text not null default 'online' check (status in ('online', 'idle', 'dnd', 'offline')),
  custom_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. SERVERS & MEMBERS
create table if not exists public.servers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  icon_url text,
  accent_color text not null default '#6366f1',
  owner_id uuid not null references public.profiles (id) on delete cascade,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.server_members (
  server_id uuid not null references public.servers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (server_id, user_id)
);

-- 3. CHANNELS
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  name text not null,
  topic text,
  type text not null check (type in ('text', 'voice', 'video')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

-- 4. MESSAGES & REACTIONS
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  author_avatar text,
  is_bot boolean not null default false,
  content text not null default '',
  attachment_url text,
  attachment_name text,
  attachment_type text,
  voice_note_url text,
  voice_note_duration_ms integer,
  reply_to_id uuid references public.messages (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists messages_channel_created_idx on public.messages (channel_id, created_at asc);

create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

-- 5. DIRECT MESSAGES
create table if not exists public.dm_threads (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_a, user_b)
);

create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.dm_threads (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  content text not null,
  attachment_url text,
  created_at timestamptz not null default now()
);

-- 6. DATABASE SOUNDBOARD ("SOUNDCARD")
create table if not exists public.soundboard_clips (
  id uuid primary key default gen_random_uuid(),
  server_id uuid references public.servers (id) on delete cascade,
  name text not null,
  emoji text not null default '🔊',
  category text not null default 'Custom',
  storage_path text not null,
  public_url text,
  duration_ms integer not null check (duration_ms > 0 and duration_ms <= 15000),
  volume real not null default 0.85 check (volume >= 0 and volume <= 1.5),
  hotkey text,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- 7. MUSIC BOT QUEUE STATE
create table if not exists public.music_queues (
  channel_id uuid primary key references public.channels (id) on delete cascade,
  is_playing boolean not null default false,
  current_item_id uuid,
  position_ms integer not null default 0,
  volume integer not null default 70 check (volume >= 0 and volume <= 100),
  loop_mode text not null default 'off' check (loop_mode in ('off', 'track', 'queue')),
  auto_duck boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.music_queue_items (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  title text not null,
  artist text not null default 'Unknown Artist',
  artwork_url text,
  source_type text not null check (source_type in ('youtube', 'spotify', 'direct_audio', 'synth_preset', 'upload')),
  youtube_video_id text,
  stream_url text,
  external_url text,
  duration_ms integer not null default 180000,
  position integer not null default 0,
  added_by uuid references public.profiles (id) on delete set null,
  added_by_name text not null default 'Member',
  created_at timestamptz not null default now()
);

-- =============================================================================
-- TRIGGERS: Profile Auto-Create & Default Server Channels
-- =============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  base_name text;
begin
  base_name := coalesce(
    new.raw_user_meta_data->>'username',
    split_part(coalesce(new.email, 'user_' || left(new.id::text, 6)), '@', 1)
  );

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    base_name || '_' || left(new.id::text, 4),
    coalesce(new.raw_user_meta_data->>'display_name', base_name),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_new_server()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.server_members (server_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict do nothing;

  insert into public.channels (server_id, name, topic, type, position)
  values
    (new.id, 'general', 'Hangout chat, file drops, and /play music commands', 'text', 0),
    (new.id, 'music-bot', 'Queue YouTube, Spotify, and MP3 tracks for voice', 'text', 1),
    (new.id, 'Lounge', 'Voice hangout with RNNoise & Soundboard', 'voice', 2),
    (new.id, 'Meet Stage', 'Live HD video call, screen share & auto-ducked music', 'video', 3);

  return new;
end;
$$;

drop trigger if exists on_server_created on public.servers;
create trigger on_server_created
  after insert on public.servers
  for each row execute function public.handle_new_server();

-- Helper function for RLS membership checks
create or replace function public.is_server_member(target_server_id uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.server_members sm
    where sm.server_id = target_server_id
      and sm.user_id = auth.uid()
  );
$$;

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.servers enable row level security;
alter table public.server_members enable row level security;
alter table public.channels enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.dm_threads enable row level security;
alter table public.dm_messages enable row level security;
alter table public.soundboard_clips enable row level security;
alter table public.music_queues enable row level security;
alter table public.music_queue_items enable row level security;

-- Profiles
create policy "profiles_select_authenticated" on public.profiles
  for select to authenticated using (true);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id);

-- Servers
create policy "servers_select_authenticated" on public.servers
  for select to authenticated using (true);
create policy "servers_insert_owner" on public.servers
  for insert to authenticated with check (auth.uid() = owner_id);
create policy "servers_update_owner" on public.servers
  for update to authenticated using (auth.uid() = owner_id);
create policy "servers_delete_owner" on public.servers
  for delete to authenticated using (auth.uid() = owner_id);

-- Server Members
create policy "server_members_select_member" on public.server_members
  for select to authenticated using (public.is_server_member(server_id));
create policy "server_members_insert_self" on public.server_members
  for insert to authenticated with check (auth.uid() = user_id);
create policy "server_members_update_self" on public.server_members
  for update to authenticated using (auth.uid() = user_id);
create policy "server_members_delete_self_or_owner" on public.server_members
  for delete to authenticated using (
    auth.uid() = user_id or exists (
      select 1 from public.servers s where s.id = server_id and s.owner_id = auth.uid()
    )
  );

-- Channels
create policy "channels_select_member" on public.channels
  for select to authenticated using (public.is_server_member(server_id));
create policy "channels_insert_member" on public.channels
  for insert to authenticated with check (public.is_server_member(server_id));

-- Messages
create policy "messages_select_member" on public.messages
  for select to authenticated using (
    exists (
      select 1 from public.channels c
      where c.id = channel_id and public.is_server_member(c.server_id)
    )
  );
create policy "messages_insert_member" on public.messages
  for insert to authenticated with check (
    exists (
      select 1 from public.channels c
      where c.id = channel_id and public.is_server_member(c.server_id)
    )
  );

-- Message Reactions
create policy "reactions_select_member" on public.message_reactions
  for select to authenticated using (true);
create policy "reactions_insert_own" on public.message_reactions
  for insert to authenticated with check (auth.uid() = user_id);
create policy "reactions_delete_own" on public.message_reactions
  for delete to authenticated using (auth.uid() = user_id);

-- DM Threads & Messages
create policy "dm_threads_participants" on public.dm_threads
  for all to authenticated using (auth.uid() = user_a or auth.uid() = user_b)
  with check (auth.uid() = user_a or auth.uid() = user_b);
create policy "dm_messages_participants" on public.dm_messages
  for all to authenticated using (
    exists (
      select 1 from public.dm_threads t
      where t.id = thread_id and (t.user_a = auth.uid() or t.user_b = auth.uid())
    )
  );

-- Soundboard Clips
create policy "soundboard_select_member_or_global" on public.soundboard_clips
  for select to authenticated using (
    server_id is null or public.is_server_member(server_id)
  );
create policy "soundboard_insert_member" on public.soundboard_clips
  for insert to authenticated with check (
    server_id is null or public.is_server_member(server_id)
  );
create policy "soundboard_delete_uploader" on public.soundboard_clips
  for delete to authenticated using (auth.uid() = uploaded_by);

-- Music Queues & Items
create policy "music_queues_member" on public.music_queues
  for all to authenticated using (
    exists (
      select 1 from public.channels c
      where c.id = channel_id and public.is_server_member(c.server_id)
    )
  );
create policy "music_queue_items_member" on public.music_queue_items
  for all to authenticated using (
    exists (
      select 1 from public.channels c
      where c.id = channel_id and public.is_server_member(c.server_id)
    )
  );

-- =============================================================================
-- REALTIME PUBLICATIONS
-- =============================================================================
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.message_reactions;
alter publication supabase_realtime add table public.channels;
alter publication supabase_realtime add table public.soundboard_clips;
alter publication supabase_realtime add table public.music_queues;
alter publication supabase_realtime add table public.music_queue_items;
alter publication supabase_realtime add table public.dm_messages;

-- =============================================================================
-- STORAGE BUCKETS & POLICIES
-- =============================================================================
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', true),
  ('attachments', 'attachments', true),
  ('soundboard', 'soundboard', true),
  ('voice-notes', 'voice-notes', true),
  ('music-uploads', 'music-uploads', true)
on conflict (id) do nothing;

create policy "storage_public_read" on storage.objects
  for select to public
  using (bucket_id in ('avatars', 'attachments', 'soundboard', 'voice-notes', 'music-uploads'));

create policy "storage_authenticated_upload" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('avatars', 'attachments', 'soundboard', 'voice-notes', 'music-uploads'));

create policy "storage_owner_delete" on storage.objects
  for delete to authenticated
  using (auth.uid() = owner);
