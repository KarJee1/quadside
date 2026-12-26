-- Quadmere roommate board and listing reports. Run once in the Supabase SQL editor.
-- Only signed-in users whose verified email is on a campus domain can read or write posts.

create or replace function public.is_student()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(lower(auth.jwt() ->> 'email') like '%@illinois.edu', false)
     and not coalesce(auth.jwt() -> 'amr' @> '[{"method":"password"}]'::jsonb, false)
$$;
-- Password sessions are refused on purpose. The site only signs in with emailed codes, but the auth API also
-- accepts passwords, so someone could pre-register a student's address with a password of their own.
-- Adding a campus: extend the check above, e.g. "... or lower(auth.jwt()->>'email') like '%@purdue.edu'".

create table if not exists public.roommate_posts (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  campus     text not null default 'uiuc',
  name       text not null check (char_length(name) between 1 and 40),
  year       text check (char_length(year) <= 20),
  budget     int  check (budget between 0 and 10000),
  move       text check (move ~ '^\d{4}-\d{2}$'),
  kind       text not null check (kind in ('have','need','group')),
  areas      text[] not null default '{}' check (cardinality(areas) <= 10),
  tags       text[] not null default '{}' check (cardinality(tags) <= 20),
  about      text check (char_length(about) <= 400),
  contact    text not null check (char_length(contact) between 1 and 80),
  updated_at timestamptz not null default now()
);

alter table public.roommate_posts enable row level security;
revoke all on public.roommate_posts from anon, authenticated;
grant select, insert, update, delete on public.roommate_posts to authenticated;

drop policy if exists "students read posts" on public.roommate_posts;
create policy "students read posts" on public.roommate_posts
  for select to authenticated using ((select public.is_student()));

drop policy if exists "students write own post" on public.roommate_posts;
create policy "students write own post" on public.roommate_posts
  for insert to authenticated with check ((select public.is_student()) and user_id = (select auth.uid()));

drop policy if exists "students update own post" on public.roommate_posts;
create policy "students update own post" on public.roommate_posts
  for update to authenticated using (user_id = (select auth.uid())) with check ((select public.is_student()) and user_id = (select auth.uid()));

drop policy if exists "students delete own post" on public.roommate_posts;
create policy "students delete own post" on public.roommate_posts
  for delete to authenticated using ((select public.is_student()) and user_id = (select auth.uid()));

create or replace function public.stamp_post() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
revoke execute on function public.stamp_post from public, anon, authenticated;
drop trigger if exists stamp_post on public.roommate_posts;
create trigger stamp_post before insert or update on public.roommate_posts for each row execute function public.stamp_post();

-- Optional but recommended: refuse sign-ups from other domains entirely.
-- Register this as a "Before User Created" hook under Authentication > Hooks (type: Postgres function).
create or replace function public.hook_require_student_email(event jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  if lower(event->'user'->>'email') like '%@illinois.edu' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'Please sign up with your university email address.'));
end $$;
grant execute on function public.hook_require_student_email to supabase_auth_admin;
revoke execute on function public.hook_require_student_email from authenticated, anon, public;

-- "Report wrong info" notes. Anyone may send one without an account; nobody can read them through the
-- public API. Read them in the Supabase table editor.
create table if not exists public.listing_reports (
  id         bigint generated always as identity primary key,
  campus     text not null default 'uiuc' check (char_length(campus) <= 20),
  listing    text not null check (char_length(listing) between 1 and 40),
  field      text not null check (field in ('price','amenities','location','deal','closed','other')),
  details    text not null check (char_length(details) between 3 and 600),
  created_at timestamptz not null default now()
);
alter table public.listing_reports enable row level security;
revoke all on public.listing_reports from anon, authenticated;
revoke all on sequence public.listing_reports_id_seq from anon, authenticated;
grant insert (campus, listing, field, details) on public.listing_reports to anon, authenticated;
drop policy if exists "anyone can report" on public.listing_reports;
create policy "anyone can report" on public.listing_reports for insert to anon, authenticated with check (true);

-- Basic flood guard: at most 100 reports an hour across the site.
create or replace function public.limit_listing_reports()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.listing_reports where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Too many reports right now. Please try again later.';
  end if;
  return new;
end $$;
revoke execute on function public.limit_listing_reports() from public, anon, authenticated;
create index if not exists listing_reports_created_at on public.listing_reports (created_at);
drop trigger if exists limit_listing_reports on public.listing_reports;
create trigger limit_listing_reports before insert on public.listing_reports
  for each row execute function public.limit_listing_reports();
