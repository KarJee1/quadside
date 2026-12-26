-- Quadmere roommate and sublease boards, and listing reports. Run once in the Supabase SQL editor.
-- Only signed-in users whose verified email is on a campus domain can read or write posts, on that campus's board.

-- Which campus an email address belongs to. The domain is whatever follows the last @ and must match exactly,
-- so look-alikes such as you@evil-ucf.edu or you@ufl.edu.example.com are refused.
-- Adding a campus: add its domains here and to emailDomains in data/campuses.json.
create or replace function public.campus_of(email text)
returns text language sql immutable set search_path = '' as $$
  select case substring(lower(email) from '@([^@]+)$')
    when 'illinois.edu'        then 'uiuc'
    when 'ufl.edu'             then 'uf'
    when 'ucf.edu'             then 'ucf'
    when 'fsu.edu'             then 'fsu'
    when 'umd.edu'             then 'umd'
    when 'terpmail.umd.edu'    then 'umd'
    when 'osu.edu'             then 'osu'
    when 'buckeyemail.osu.edu' then 'osu'
    when 'tamu.edu'            then 'tamu'
    when 'purdue.edu'          then 'purdue'
    when 'psu.edu'             then 'psu'
    when 'iu.edu'              then 'iu'
    when 'indiana.edu'         then 'iu'
    when 'wisc.edu'            then 'uw'
    when 'vols.utk.edu'        then 'utk'
    when 'utk.edu'             then 'utk'
    when 'uiowa.edu'           then 'iowa'
    when 'mail.missouri.edu'   then 'mizzou'
    when 'missouri.edu'        then 'mizzou'
    when 'vt.edu'              then 'vt'
    when 'uga.edu'             then 'uga'
    when 'auburn.edu'          then 'auburn'
    when 'ua.edu'              then 'ua'
    when 'crimson.ua.edu'      then 'ua'
    when 'uark.edu'            then 'uark'
    when 'virginia.edu'        then 'uva'
    when 'umn.edu'             then 'umn'
    when 'colorado.edu'        then 'cu'
    when 'my.utexas.edu'       then 'ut'
    when 'eid.utexas.edu'      then 'ut'
    when 'utexas.edu'          then 'ut'
    when 'pitt.edu'            then 'pitt'
    when 'ucsb.edu'            then 'ucsb'
    when 'iastate.edu'         then 'isu'
    when 'ksu.edu'             then 'ksu'
    when 'k-state.edu'         then 'ksu'
    when 'ilstu.edu'           then 'ilstu'
    when 'okstate.edu'         then 'okst'
    when 'bsu.edu'             then 'bsu'
    when 'wvu.edu'             then 'wvu'
    when 'mix.wvu.edu'         then 'wvu'
    when 'baylor.edu'          then 'baylor'
    when 'appstate.edu'        then 'appstate'
    when 'bgsu.edu'            then 'bgsu'
    when 'usc.edu'             then 'usc'
    when 'calpoly.edu'         then 'calpoly'
    when 'csuchico.edu'        then 'csuchico'
    when 'temple.edu'          then 'temple'
    when 'arizona.edu'         then 'arizona'
    when 'uni.edu'             then 'uni'
    when 'georgiasouthern.edu' then 'gasou'
    when 'uky.edu'             then 'uky'
    when 'topper.wku.edu'      then 'wku'
    when 'wku.edu'             then 'wku'
    when 'uvm.edu'             then 'uvm'
    when 'duke.edu'            then 'duke'
    when 'vanderbilt.edu'      then 'vanderbilt'
    when 'umich.edu'           then 'umich'
  end
$$;

-- The signed-in student's campus, or null. Password sessions are refused on purpose. The site only signs in with
-- emailed codes, but the auth API also accepts passwords, so someone could pre-register a student's address with
-- a password of their own.
create or replace function public.my_campus()
returns text language sql stable set search_path = '' as $$
  select case when not coalesce(auth.jwt() -> 'amr' @> '[{"method":"password"}]'::jsonb, false)
    then public.campus_of(auth.jwt() ->> 'email') end
$$;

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

-- Students read and write only their own campus's board.
drop policy if exists "students read posts" on public.roommate_posts;
create policy "students read posts" on public.roommate_posts
  for select to authenticated using (campus = (select public.my_campus()));

drop policy if exists "students write own post" on public.roommate_posts;
create policy "students write own post" on public.roommate_posts
  for insert to authenticated with check (campus = (select public.my_campus()) and user_id = (select auth.uid()));

drop policy if exists "students update own post" on public.roommate_posts;
create policy "students update own post" on public.roommate_posts
  for update to authenticated using (user_id = (select auth.uid())) with check (campus = (select public.my_campus()) and user_id = (select auth.uid()));

drop policy if exists "students delete own post" on public.roommate_posts;
create policy "students delete own post" on public.roommate_posts
  for delete to authenticated using (campus = (select public.my_campus()) and user_id = (select auth.uid()));

drop function if exists public.is_student();

create or replace function public.stamp_post() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
revoke execute on function public.stamp_post from public, anon, authenticated;
drop trigger if exists stamp_post on public.roommate_posts;
create trigger stamp_post before insert or update on public.roommate_posts for each row execute function public.stamp_post();

-- Subleases: one post per student, on their own campus's board. Same access rules as roommate_posts.
create table if not exists public.sublease_posts (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  campus      text not null,
  place       text not null check (char_length(place) between 1 and 80),
  listing     text check (char_length(listing) <= 60),  -- id of the building in data/<campus>/listings.json, if it is there
  room        text not null check (room in ('private','shared','whole')),
  plan        text not null check (plan in ('studio','br1','br2','br3','br4plus')),
  rent        int  not null check (rent between 50 and 10000),
  starts      date not null,
  ends        date not null,
  extras      text[] not null default '{}' check (cardinality(extras) <= 10 and char_length(array_to_string(extras, '')) <= 300),
  landlord_ok text not null check (landlord_ok in ('yes','asked','no')),
  about       text check (char_length(about) <= 400),
  name        text not null check (char_length(name) between 1 and 40),
  contact     text not null check (char_length(contact) between 1 and 80),
  updated_at  timestamptz not null default now(),
  check (ends > starts and ends <= starts + interval '2 years')
);
create index if not exists sublease_posts_campus on public.sublease_posts (campus, updated_at desc);

alter table public.sublease_posts enable row level security;
revoke all on public.sublease_posts from anon, authenticated;
grant select, insert, update, delete on public.sublease_posts to authenticated;

drop policy if exists "students read subleases" on public.sublease_posts;
create policy "students read subleases" on public.sublease_posts
  for select to authenticated using (campus = (select public.my_campus()));

drop policy if exists "students write own sublease" on public.sublease_posts;
create policy "students write own sublease" on public.sublease_posts
  for insert to authenticated with check (campus = (select public.my_campus()) and user_id = (select auth.uid()));

drop policy if exists "students update own sublease" on public.sublease_posts;
create policy "students update own sublease" on public.sublease_posts
  for update to authenticated using (user_id = (select auth.uid())) with check (campus = (select public.my_campus()) and user_id = (select auth.uid()));

drop policy if exists "students delete own sublease" on public.sublease_posts;
create policy "students delete own sublease" on public.sublease_posts
  for delete to authenticated using (campus = (select public.my_campus()) and user_id = (select auth.uid()));

drop trigger if exists stamp_post on public.sublease_posts;
create trigger stamp_post before insert or update on public.sublease_posts for each row execute function public.stamp_post();

-- Optional but recommended: refuse sign-ups from other domains entirely.
-- Register this as a "Before User Created" hook under Authentication > Hooks (type: Postgres function).
create or replace function public.hook_require_student_email(event jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  if public.campus_of(event->'user'->>'email') is not null then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'Please sign up with your university email address.'));
end $$;
grant execute on function public.hook_require_student_email to supabase_auth_admin;
grant execute on function public.campus_of to supabase_auth_admin;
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
