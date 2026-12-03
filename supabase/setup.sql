-- Quire accounts: run this once in your Supabase project (SQL Editor → New query → paste → Run).
-- It is safe to run again.

-- 1. One row per account holds that person's reading journal (books, sessions, shelves, settings).
create table if not exists public.libraries (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.libraries enable row level security;

-- Newer Supabase projects don't expose new tables to signed-in users on their own; allow it
-- (the policies below still limit each account to its own row).
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.libraries to authenticated;

drop policy if exists "Own library: read"   on public.libraries;
drop policy if exists "Own library: add"    on public.libraries;
drop policy if exists "Own library: change" on public.libraries;
drop policy if exists "Own library: delete" on public.libraries;

create policy "Own library: read"   on public.libraries for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Own library: add"    on public.libraries for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Own library: change" on public.libraries for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own library: delete" on public.libraries for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 2. A private bucket for uploaded ebooks. Each account can only see the folder named after its own id.
insert into storage.buckets (id, name, public, file_size_limit)
values ('ebooks', 'ebooks', false, 52428800)  -- 50 MB per file, the free plan's limit
on conflict (id) do nothing;

drop policy if exists "Own ebooks: read"   on storage.objects;
drop policy if exists "Own ebooks: add"    on storage.objects;
drop policy if exists "Own ebooks: change" on storage.objects;
drop policy if exists "Own ebooks: delete" on storage.objects;

create policy "Own ebooks: read" on storage.objects for select to authenticated
  using (bucket_id = 'ebooks' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own ebooks: add" on storage.objects for insert to authenticated
  with check (bucket_id = 'ebooks' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own ebooks: change" on storage.objects for update to authenticated
  using (bucket_id = 'ebooks' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'ebooks' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own ebooks: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'ebooks' and (storage.foldername(name))[1] = (select auth.uid())::text);
