-- 1. Tabel Utama My Love
create table if not exists public.couple_stats (
  id uuid primary key default gen_random_uuid(),
  couple_code text unique not null,
  level int not null default 1,
  current_xp int not null default 0,
  streak_days int not null default 0,
  last_active_date date not null default current_date
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couple_stats(id) on delete cascade,
  sender_name text not null,
  text text,
  message_type text not null default 'TEXT' check (message_type in ('TEXT', 'INTERACTIVE_EMOJI', 'POKE')),
  reaction text,
  created_at timestamptz not null default now()
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couple_stats(id) on delete cascade,
  media_url text not null,
  is_video boolean not null default false,
  caption text,
  uploaded_by text not null,
  created_at timestamptz not null default now()
);

-- 2. Tabel penghubung user Supabase Auth ke couple_stats
create table if not exists public.couple_members (
  couple_id uuid references public.couple_stats(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  joined_at timestamptz not null default now(),
  primary key (couple_id, user_id)
);

create index if not exists idx_messages_couple_created on public.messages (couple_id, created_at);
create index if not exists idx_memories_couple_created on public.memories (couple_id, created_at desc);
create index if not exists idx_couple_members_user_id on public.couple_members (user_id);

alter table public.couple_stats enable row level security;
alter table public.messages enable row level security;
alter table public.memories enable row level security;
alter table public.couple_members enable row level security;

-- 3. Fungsi helper cek keanggotaan pasangan
create or replace function public.is_couple_member(target_couple_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.couple_members
    where couple_id = target_couple_id
      and user_id = (select auth.uid())
  );
$$;

revoke execute on function public.is_couple_member(uuid) from public, anon;
grant execute on function public.is_couple_member(uuid) to authenticated;

-- 4. RPC buat/gabung pasangan dengan couple_code (maks 2 anggota)
create or replace function public.join_or_create_couple(p_couple_code text)
returns public.couple_stats
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(btrim(coalesce(p_couple_code, '')));
  v_couple public.couple_stats;
  v_member_count int;
  v_already_member boolean;
begin
  if v_uid is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  if char_length(v_code) < 3 then
    raise exception 'Kode pasangan minimal 3 karakter.';
  end if;

  select * into v_couple from public.couple_stats where couple_code = v_code;

  if not found then
    insert into public.couple_stats (couple_code, level, current_xp, streak_days, last_active_date)
    values (v_code, 1, 0, 1, current_date)
    on conflict (couple_code) do update set couple_code = excluded.couple_code
    returning * into v_couple;
  end if;

  select exists (
    select 1 from public.couple_members where couple_id = v_couple.id and user_id = v_uid
  ) into v_already_member;

  if not v_already_member then
    select count(*) into v_member_count from public.couple_members where couple_id = v_couple.id;
    if v_member_count >= 2 then
      raise exception 'Kode pasangan % sudah terisi penuh (2 orang). Gunakan kode baru.', v_code;
    end if;

    insert into public.couple_members (couple_id, user_id)
    values (v_couple.id, v_uid)
    on conflict do nothing;
  end if;

  return v_couple;
end;
$$;

revoke execute on function public.join_or_create_couple(text) from public, anon;
grant execute on function public.join_or_create_couple(text) to authenticated;

grant select, insert, update, delete on public.couple_stats, public.messages, public.memories, public.couple_members to authenticated;

-- 5. RLS Policies berbasis is_couple_member
create policy "Members can view their couple memberships"
on public.couple_members for select
to authenticated
using (user_id = (select auth.uid()) or public.is_couple_member(couple_id));

create policy "Authenticated users can join a couple"
on public.couple_members for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "Couple members can view stats"
on public.couple_stats for select
to authenticated
using (public.is_couple_member(id));

create policy "Couple members can update stats"
on public.couple_stats for update
to authenticated
using (public.is_couple_member(id))
with check (public.is_couple_member(id));

create policy "Authenticated users can create couple_stats"
on public.couple_stats for insert
to authenticated
with check ((select auth.uid()) is not null);

create policy "Couple members can read messages"
on public.messages for select
to authenticated
using (public.is_couple_member(couple_id));

create policy "Couple members can send messages"
on public.messages for insert
to authenticated
with check (public.is_couple_member(couple_id));

create policy "Couple members can update reactions"
on public.messages for update
to authenticated
using (public.is_couple_member(couple_id))
with check (public.is_couple_member(couple_id));

create policy "Couple members can delete messages"
on public.messages for delete
to authenticated
using (public.is_couple_member(couple_id));

create policy "Couple members can view memories"
on public.memories for select
to authenticated
using (public.is_couple_member(couple_id));

create policy "Couple members can add memories"
on public.memories for insert
to authenticated
with check (public.is_couple_member(couple_id));

create policy "Couple members can delete memories"
on public.memories for delete
to authenticated
using (public.is_couple_member(couple_id));

-- 6. Storage Bucket & RLS ('memories')
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('memories', 'memories', true, 15728640, array['image/webp', 'image/jpeg', 'image/png', 'video/mp4', 'video/quicktime'])
on conflict (id) do nothing;

create policy "Couple members can view their memory files"
on storage.objects for select
to authenticated
using (
  bucket_id = 'memories'
  and public.is_couple_member((storage.foldername(name))[1]::uuid)
);

create policy "Couple members can upload memory files"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'memories'
  and public.is_couple_member((storage.foldername(name))[1]::uuid)
);

create policy "Couple members can delete memory files"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'memories'
  and public.is_couple_member((storage.foldername(name))[1]::uuid)
);

alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.couple_stats;

-- 7. Tabel Lokasi Terakhir Pasangan (Realtime Map)
create table if not exists public.user_locations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  couple_id uuid references public.couple_stats(id) on delete cascade not null,
  display_name text not null,
  latitude double precision not null,
  longitude double precision not null,
  battery_level int,
  is_sharing boolean default true,
  updated_at timestamptz default now()
);

create index if not exists idx_user_locations_couple_id on public.user_locations (couple_id);

alter table public.user_locations enable row level security;
grant select, insert, update, delete on public.user_locations to authenticated;

create policy "Couple members can view partner location"
on public.user_locations for select
to authenticated
using (public.is_couple_member(couple_id));

create policy "Users can upsert their own location"
on public.user_locations for insert
to authenticated
with check ((select auth.uid()) = user_id and public.is_couple_member(couple_id));

create policy "Users can update their own location"
on public.user_locations for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id and public.is_couple_member(couple_id));

alter publication supabase_realtime add table public.user_locations;

-- 8. Tabel Tabungan Pasangan (Shared Savings)
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid references public.couple_stats(id) on delete cascade not null,
  title text not null,
  target_amount numeric default 0,
  current_amount numeric default 0,
  created_at timestamptz default now()
);

create table if not exists public.savings_transactions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid references public.savings_goals(id) on delete cascade not null,
  couple_id uuid references public.couple_stats(id) on delete cascade not null,
  amount numeric not null,
  note text,
  added_by text not null,
  created_at timestamptz default now()
);

-- 9. Tabel Kalender / Jadwal Pasangan
create table if not exists public.couple_events (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid references public.couple_stats(id) on delete cascade not null,
  title text not null,
  event_date date not null,
  event_time text,
  category text default 'DATE',
  note text,
  created_at timestamptz default now()
);

-- 10. Tabel Room Game Online Real-time (Ular Tangga & Uno)
create table if not exists public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid references public.couple_stats(id) on delete cascade not null,
  game_type text not null,
  status text default 'WAITING',
  turn_user_id uuid,
  state jsonb default '{}'::jsonb,
  winner_name text,
  updated_at timestamptz default now()
);

create index if not exists idx_savings_goals_couple_id on public.savings_goals (couple_id, created_at desc);
create index if not exists idx_savings_tx_goal_id on public.savings_transactions (goal_id, created_at desc);
create index if not exists idx_savings_tx_couple_id on public.savings_transactions (couple_id);
create index if not exists idx_couple_events_couple_date on public.couple_events (couple_id, event_date);
create index if not exists idx_game_rooms_couple_type on public.game_rooms (couple_id, game_type, updated_at desc);

alter table public.savings_goals enable row level security;
alter table public.savings_transactions enable row level security;
alter table public.couple_events enable row level security;
alter table public.game_rooms enable row level security;

grant select, insert, update, delete
  on public.savings_goals, public.savings_transactions, public.couple_events, public.game_rooms
  to authenticated;

create policy "Couple access savings_goals" on public.savings_goals for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
create policy "Couple access savings_tx" on public.savings_transactions for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
create policy "Couple access events" on public.couple_events for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
create policy "Couple access game_rooms" on public.game_rooms for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));

alter publication supabase_realtime add table public.game_rooms;
alter publication supabase_realtime add table public.savings_goals;
alter publication supabase_realtime add table public.couple_events;

-- 11. Kolom Geofence Rumah 50m, Foto Profil, & Status Centang Pesan
alter table public.user_locations
  add column if not exists home_lat double precision,
  add column if not exists home_lng double precision,
  add column if not exists is_at_home boolean default false,
  add column if not exists avatar_url text;

alter table public.couple_members
  add column if not exists display_name text,
  add column if not exists avatar_url text;

create policy "Members can update own profile"
  on public.couple_members for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter table public.messages
  add column if not exists sender_id uuid references auth.users(id) on delete set null,
  add column if not exists status text default 'delivered' check (status in ('pending', 'delivered', 'read')),
  add column if not exists read_at timestamptz;

alter publication supabase_realtime add table public.couple_members;
alter publication supabase_realtime add table public.memories;
alter publication supabase_realtime add table public.savings_transactions;

-- 12. RPC Auto-Pairing Sistem 2 User (Tanpa couple_code manual)
create or replace function public.ensure_couple_membership(p_display_name text default null)
returns public.couple_stats
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_couple public.couple_stats;
  v_existing_couple_id uuid;
  v_clean_name text;
begin
  if v_uid is null then
    raise exception 'Silakan login terlebih dahulu.';
  end if;

  select cm.couple_id into v_existing_couple_id
  from public.couple_members cm
  where cm.user_id = v_uid
  limit 1;

  if v_existing_couple_id is not null then
    select * into v_couple from public.couple_stats where id = v_existing_couple_id;
  else
    select cs.* into v_couple
    from public.couple_stats cs
    where (select count(*) from public.couple_members cm where cm.couple_id = cs.id) < 2
    order by (select count(*) from public.couple_members cm where cm.couple_id = cs.id) desc, cs.id asc
    limit 1;

    if not found then
      insert into public.couple_stats (couple_code, level, current_xp, streak_days, last_active_date)
      values ('MYLOVE', 1, 0, 1, current_date)
      on conflict (couple_code) do update set couple_code = excluded.couple_code
      returning * into v_couple;
    end if;

    insert into public.couple_members (couple_id, user_id, display_name)
    values (v_couple.id, v_uid, coalesce(nullif(btrim(p_display_name), ''), 'Sayang'))
    on conflict (couple_id, user_id) do nothing;
  end if;

  v_clean_name := nullif(btrim(coalesce(p_display_name, '')), '');
  if v_clean_name is not null then
    update public.couple_members
    set display_name = v_clean_name
    where couple_id = v_couple.id and user_id = v_uid and (display_name is null or btrim(display_name) = '');
  end if;

  return v_couple;
end;
$$;

revoke execute on function public.ensure_couple_membership(text) from public, anon;
grant execute on function public.ensure_couple_membership(text) to authenticated;

-- 13. Kebun Boba Isometrik v3 (Hay Day Style: Upgrade Bangunan, Ternak, & Mesin)
create table if not exists public.garden_state (
  couple_id uuid primary key references public.couple_stats(id) on delete cascade,
  garden_level int not null default 1,
  garden_xp int not null default 0,
  coins int not null default 200,
  house_level int not null default 1 check (house_level >= 1 and house_level <= 10),
  barn_level int not null default 1 check (barn_level >= 1 and barn_level <= 5),
  silo_level int not null default 1 check (silo_level >= 1 and silo_level <= 5),
  silo_capacity int not null default 50,
  barn_capacity int not null default 50,
  boba_outfit text not null default 'farmer',
  harvest_counts jsonb not null default '{}'::jsonb,
  roadside_slots jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.garden_plots (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid references public.couple_stats(id) on delete cascade not null,
  plot_index int not null,
  seed_id text,
  planted_at timestamptz,
  ready_at timestamptz,
  last_watered_at timestamptz,
  planted_by text,
  updated_at timestamptz not null default now(),
  unique (couple_id, plot_index)
);

create table if not exists public.garden_inventory (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid references public.couple_stats(id) on delete cascade not null,
  item_type text not null check (item_type in ('CROP', 'PRODUCT', 'MATERIAL', 'OUTFIT', 'FURNITURE')),
  item_id text not null,
  quantity int not null default 1,
  updated_at timestamptz not null default now(),
  unique (couple_id, item_type, item_id)
);

create table if not exists public.garden_machines (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couple_stats(id) on delete cascade,
  machine_id text not null,
  queue_slots int not null default 3,
  queue jsonb not null default '[]'::jsonb,
  completed jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (couple_id, machine_id)
);

create table if not exists public.garden_animals (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couple_stats(id) on delete cascade,
  animal_type text not null check (animal_type in ('CHICKEN', 'COW')),
  slot_index int not null check (slot_index >= 0 and slot_index < 8),
  stage text not null default 'BABY' check (stage in ('BABY', 'ADULT')),
  feed_count int not null default 0 check (feed_count >= 0),
  ready_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (couple_id, animal_type, slot_index)
);

create table if not exists public.garden_orders (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couple_stats(id) on delete cascade,
  slot_index int not null check (slot_index >= 0 and slot_index < 6),
  customer_name text not null,
  title text not null,
  items jsonb not null default '[]'::jsonb,
  reward_coins int not null default 50,
  reward_xp int not null default 30,
  cooldown_until timestamptz,
  updated_at timestamptz not null default now(),
  unique (couple_id, slot_index)
);

alter table public.garden_state enable row level security;
alter table public.garden_plots enable row level security;
alter table public.garden_inventory enable row level security;
alter table public.garden_machines enable row level security;
alter table public.garden_animals enable row level security;
alter table public.garden_orders enable row level security;

grant select, insert, update, delete
  on public.garden_state, public.garden_plots, public.garden_inventory, public.garden_machines, public.garden_animals, public.garden_orders
  to authenticated;

create policy "Couple access garden_state" on public.garden_state for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
create policy "Couple access garden_plots" on public.garden_plots for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
create policy "Couple access garden_inventory" on public.garden_inventory for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
create policy "Couple access garden_machines" on public.garden_machines for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
create policy "Couple access garden_animals" on public.garden_animals for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));
create policy "Couple access garden_orders" on public.garden_orders for all to authenticated using (public.is_couple_member(couple_id)) with check (public.is_couple_member(couple_id));

alter publication supabase_realtime add table public.garden_state;
alter publication supabase_realtime add table public.garden_plots;
alter publication supabase_realtime add table public.garden_inventory;
alter publication supabase_realtime add table public.garden_machines;
alter publication supabase_realtime add table public.garden_animals;
alter publication supabase_realtime add table public.garden_orders;
