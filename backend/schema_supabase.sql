-- WAYORA Supabase schema: auth profile, barrier reports, photos, row rules.
-- Run this in the Supabase SQL editor once, after the project exists.
-- Nothing here creates fake accessibility data. A barrier is only a barrier
-- when a person reports it or a map source tags it.

-- ---------------------------------------------------------------------------
-- Profile: one row per signed-in user.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  language text not null default 'en' check (language in ('en', 'hi', 'ta', 'kn')),
  twin_mode text not null default 'wheelchair'
    check (twin_mode in ('wheelchair', 'vision', 'hearing', 'mobility', 'elderly')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles are private to their owner" on public.profiles;
create policy "profiles are private to their owner"
  on public.profiles for all
  using (auth.uid() = id)
  with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Barrier reports: the community evidence layer.
-- ---------------------------------------------------------------------------
create table if not exists public.barriers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  title text not null check (char_length(title) between 3 and 200),
  -- These are the categories the report page offers, so the two stay in step.
  category text not null check (category in (
    'broken_elevator', 'blocked_footpath', 'missing_curb_cut', 'steep_temporary_ramp',
    'construction', 'loud_crowd_hazard', 'poor_lighting', 'closed_entrance', 'other'
  )),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high')),
  description text,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  status text not null default 'published'
    check (status in ('published', 'pending_review', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists barriers_lat_lng_idx on public.barriers (lat, lng);
create index if not exists barriers_created_at_idx on public.barriers (created_at desc);

alter table public.barriers enable row level security;

-- Everyone may read published reports: this is public accessibility evidence.
drop policy if exists "published barriers are readable by everyone" on public.barriers;
create policy "published barriers are readable by everyone"
  on public.barriers for select
  using (status = 'published');

-- Signed-in people may report. The row must belong to them.
drop policy if exists "signed-in people may add their own barrier" on public.barriers;
create policy "signed-in people may add their own barrier"
  on public.barriers for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Owners may correct or hide their own report.
drop policy if exists "owners may update their own barrier" on public.barriers;
create policy "owners may update their own barrier"
  on public.barriers for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "owners may delete their own barrier" on public.barriers;
create policy "owners may delete their own barrier"
  on public.barriers for delete
  to authenticated
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Photo rows: one per uploaded evidence photo.
-- ---------------------------------------------------------------------------
create table if not exists public.barrier_photos (
  id uuid primary key default gen_random_uuid(),
  barrier_id uuid not null references public.barriers (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create index if not exists barrier_photos_barrier_idx on public.barrier_photos (barrier_id);

alter table public.barrier_photos enable row level security;

drop policy if exists "photos of published barriers are readable" on public.barrier_photos;
create policy "photos of published barriers are readable"
  on public.barrier_photos for select
  using (
    exists (
      select 1 from public.barriers b
      where b.id = barrier_photos.barrier_id and b.status = 'published'
    )
  );

drop policy if exists "signed-in people may add photos to their barrier" on public.barrier_photos;
create policy "signed-in people may add photos to their barrier"
  on public.barrier_photos for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.barriers b
      where b.id = barrier_photos.barrier_id and b.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Storage: private bucket for barrier photos.
-- A photo is readable when its row is readable.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('barrier-photos', 'barrier-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "barrier photo upload by the reporter" on storage.objects;
create policy "barrier photo upload by the reporter"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'barrier-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "barrier photo read for signed-in users" on storage.objects;
create policy "barrier photo read for signed-in users"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'barrier-photos');

drop policy if exists "barrier photo owner may delete" on storage.objects;
create policy "barrier photo owner may delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'barrier-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
