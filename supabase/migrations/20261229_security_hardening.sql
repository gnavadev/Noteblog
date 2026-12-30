-- Security hardening. Paste into the Supabase SQL editor and run.
-- Safe to run more than once. Nothing existing is deleted: the rules added here
-- are all named sec_*, and the RESTRICTIVE ones win over any looser existing rule.
begin;

-- The blog's admin. Keep in sync with PUBLIC_ADMIN_USER_ID.
create or replace function public.is_site_admin() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.uid()::text = '4ccf93a8-e708-4b17-82c9-7dd2ed59384b', false)
$$;

alter table public.notes    enable row level security;
alter table public.topics   enable row level security;
alter table public.comments enable row level security;
alter table public.post_its enable row level security;

-- Posts and topics: everyone reads (posts only when public), only the admin writes
drop policy if exists sec_notes_read on public.notes;
drop policy if exists sec_notes_admin on public.notes;
drop policy if exists sec_notes_limit_read on public.notes;
drop policy if exists sec_notes_limit_insert on public.notes;
drop policy if exists sec_notes_limit_update on public.notes;
drop policy if exists sec_notes_limit_delete on public.notes;
create policy sec_notes_read  on public.notes for select using (is_public);
create policy sec_notes_admin on public.notes for all using (public.is_site_admin()) with check (public.is_site_admin());
create policy sec_notes_limit_read   on public.notes as restrictive for select using (is_public or public.is_site_admin());
create policy sec_notes_limit_insert on public.notes as restrictive for insert with check (public.is_site_admin());
create policy sec_notes_limit_update on public.notes as restrictive for update using (public.is_site_admin());
create policy sec_notes_limit_delete on public.notes as restrictive for delete using (public.is_site_admin());

drop policy if exists sec_topics_read on public.topics;
drop policy if exists sec_topics_admin on public.topics;
drop policy if exists sec_topics_limit_insert on public.topics;
drop policy if exists sec_topics_limit_update on public.topics;
drop policy if exists sec_topics_limit_delete on public.topics;
create policy sec_topics_read  on public.topics for select using (true);
create policy sec_topics_admin on public.topics for all using (public.is_site_admin()) with check (public.is_site_admin());
create policy sec_topics_limit_insert on public.topics as restrictive for insert with check (public.is_site_admin());
create policy sec_topics_limit_update on public.topics as restrictive for update using (public.is_site_admin());
create policy sec_topics_limit_delete on public.topics as restrictive for delete using (public.is_site_admin());

-- Comments and post-its: everyone reads, signed-in people manage only their own
do $$
declare t text;
begin
  foreach t in array array['comments', 'post_its'] loop
    execute format('drop policy if exists sec_read on public.%I', t);
    execute format('drop policy if exists sec_own on public.%I', t);
    execute format('drop policy if exists sec_limit_insert on public.%I', t);
    execute format('drop policy if exists sec_limit_update on public.%I', t);
    execute format('drop policy if exists sec_limit_delete on public.%I', t);
    execute format('create policy sec_read on public.%I for select using (true)', t);
    execute format($p$create policy sec_own on public.%I for all to authenticated
      using (user_id::text = auth.uid()::text or public.is_site_admin())
      with check (user_id::text = auth.uid()::text or public.is_site_admin())$p$, t);
    execute format($p$create policy sec_limit_insert on public.%I as restrictive for insert
      with check (user_id::text = auth.uid()::text)$p$, t);
    execute format($p$create policy sec_limit_update on public.%I as restrictive for update
      using (user_id::text = auth.uid()::text or public.is_site_admin())$p$, t);
    execute format($p$create policy sec_limit_delete on public.%I as restrictive for delete
      using (user_id::text = auth.uid()::text or public.is_site_admin())$p$, t);
  end loop;
end $$;

-- Post-its: size limits (every visitor downloads the whole board) and one per person
alter table public.post_its drop constraint if exists sec_post_it_limits;
alter table public.post_its add constraint sec_post_it_limits check (
  length(coalesce(content, '')) <= 2000
  and (drawing_data is null or (jsonb_typeof(drawing_data) = 'array' and length(drawing_data::text) <= 200000))
  and (color is null or color ~ '^#[0-9a-fA-F]{3,8}$')
) not valid;
create unique index if not exists sec_one_post_it_per_user on public.post_its (user_id)
  where user_id::text <> '4ccf93a8-e708-4b17-82c9-7dd2ed59384b';

-- Comments: the website's checks can be skipped by calling the API directly, so
-- the length limit, the author's name and pinning are enforced here.
create or replace function public.sec_guard_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  profile jsonb;
begin
  if uid is null then return new; end if; -- SQL editor / service role

  if length(btrim(coalesce(new.content, ''))) not between 1 and 5000 then
    raise exception 'Comments must be between 1 and 5000 characters.';
  end if;

  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.user_metadata := old.user_metadata;
    new.post_id := old.post_id;
    new.parent_id := old.parent_id;
    new.created_at := old.created_at;
    if not public.is_site_admin() then new.is_pinned := old.is_pinned; end if;
    return new;
  end if;

  if not public.is_site_admin() then
    if (select count(*) from public.comments c
        where c.user_id = uid and c.created_at > now() - interval '10 minutes') >= 10 then
      raise exception 'You are commenting too fast. Please wait a few minutes.';
    end if;
    new.is_pinned := false;
  end if;

  select u.raw_user_meta_data into profile from auth.users u where u.id = uid;
  new.user_id := uid;
  new.created_at := now();
  new.user_metadata := jsonb_build_object(
    'full_name', left(coalesce(profile->>'full_name', profile->>'name', 'Anonymous'), 80),
    'avatar_url', coalesce(profile->>'avatar_url', profile->>'picture'));
  return new;
end $$;
drop trigger if exists sec_guard_comment on public.comments;
create trigger sec_guard_comment before insert or update on public.comments
  for each row execute function public.sec_guard_comment();

-- Storage: images stay public by link, but only the admin can list, upload or change them
drop policy if exists sec_assets_admin on storage.objects;
drop policy if exists sec_assets_limit_read on storage.objects;
drop policy if exists sec_assets_limit_insert on storage.objects;
drop policy if exists sec_assets_limit_update on storage.objects;
drop policy if exists sec_assets_limit_delete on storage.objects;
create policy sec_assets_admin on storage.objects for all
  using (bucket_id = 'post-assets' and public.is_site_admin()) with check (bucket_id = 'post-assets' and public.is_site_admin());
create policy sec_assets_limit_read   on storage.objects as restrictive for select using (bucket_id <> 'post-assets' or public.is_site_admin());
create policy sec_assets_limit_insert on storage.objects as restrictive for insert with check (bucket_id <> 'post-assets' or public.is_site_admin());
create policy sec_assets_limit_update on storage.objects as restrictive for update using (bucket_id <> 'post-assets' or public.is_site_admin());
create policy sec_assets_limit_delete on storage.objects as restrictive for delete using (bucket_id <> 'post-assets' or public.is_site_admin());

commit;

-- Result: every rule on every table, plus any table that has no protection at all.
select tablename as "table", policyname as rule, permissive as kind, cmd as action, roles::text, qual as "using", with_check
from pg_policies where schemaname in ('public', 'storage')
union all
select c.relname, '!! NO ROW LEVEL SECURITY !!', null, null, null, null, null
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity
order by 1, 2;
