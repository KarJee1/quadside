-- Quadside roommate board. Run once in the Supabase SQL editor.
-- Only signed-in users whose verified email is on a campus domain can read or write posts.

create or replace function public.is_student()
returns boolean language sql stable as $$
  select coalesce(lower(auth.jwt() ->> 'email') like '%@illinois.edu', false)
$$;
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

drop policy if exists "students read posts" on public.roommate_posts;
create policy "students read posts" on public.roommate_posts
  for select to authenticated using (public.is_student());

drop policy if exists "students write own post" on public.roommate_posts;
create policy "students write own post" on public.roommate_posts
  for insert to authenticated with check (public.is_student() and user_id = auth.uid());

drop policy if exists "students update own post" on public.roommate_posts;
create policy "students update own post" on public.roommate_posts
  for update to authenticated using (user_id = auth.uid()) with check (public.is_student() and user_id = auth.uid());

drop policy if exists "students delete own post" on public.roommate_posts;
create policy "students delete own post" on public.roommate_posts
  for delete to authenticated using (user_id = auth.uid());

-- Optional but recommended: refuse sign-ups from other domains entirely.
-- Register this as a "Before User Created" hook under Authentication > Hooks (type: Postgres function).
create or replace function public.hook_require_student_email(event jsonb)
returns jsonb language plpgsql as $$
begin
  if lower(event->'user'->>'email') like '%@illinois.edu' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'Please sign up with your university email address.'));
end $$;
grant execute on function public.hook_require_student_email to supabase_auth_admin;
revoke execute on function public.hook_require_student_email from authenticated, anon, public;
