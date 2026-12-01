-- Security lockdown. Run once in the Supabase SQL Editor.
-- The website server uses the service_role key, which bypasses these rules.
begin;

-- Remove every existing policy on the app tables, including ones added by hand.
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in
    ('school_profiles','principal_messages','student_strength','gallery_items',
     'faculty','notices','alumni','feedback','admin_users')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

alter table public.school_profiles enable row level security;
alter table public.principal_messages enable row level security;
alter table public.student_strength enable row level security;
alter table public.gallery_items enable row level security;
alter table public.faculty enable row level security;
alter table public.notices enable row level security;
alter table public.alumni enable row level security;
alter table public.feedback enable row level security;
alter table public.admin_users enable row level security;

-- Public, read-only access to published content. No public or signed-in writes.
create policy "school_profiles_select" on public.school_profiles for select to anon, authenticated using (true);
create policy "principal_messages_select" on public.principal_messages for select to anon, authenticated using (is_active = true);
create policy "student_strength_select" on public.student_strength for select to anon, authenticated using (is_active = true);
create policy "gallery_items_select" on public.gallery_items for select to anon, authenticated using (is_active = true);
create policy "faculty_select" on public.faculty for select to anon, authenticated using (is_active = true);
create policy "notices_select" on public.notices for select to anon, authenticated using (is_active = true);
create policy "alumni_select" on public.alumni for select to anon, authenticated using (approved = true);

-- feedback and admin_users get no public policy at all.
revoke all on public.feedback, public.admin_users from anon, authenticated;

-- Stored plain-text passwords are no longer used.
delete from public.admin_users;

commit;
