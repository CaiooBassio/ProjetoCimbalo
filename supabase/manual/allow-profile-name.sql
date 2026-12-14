begin;

revoke update on public.group_members from public, anon, authenticated;
grant update (name) on public.group_members to authenticated;

drop policy if exists group_members_update_own_name on public.group_members;
create policy group_members_update_own_name
  on public.group_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

commit;
