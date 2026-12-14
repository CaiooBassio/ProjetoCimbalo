begin;

alter table public.group_members
  drop constraint if exists group_members_role_check;
alter table public.group_members
  add constraint group_members_role_check
  check (role in ('leader', 'member', 'observer'));

-- Role changes go through set_worship_member_role. Keep the existing name policies.
revoke update on public.group_members from public, anon, authenticated;
revoke update (role) on public.group_members from public, anon, authenticated;
grant update (name) on public.group_members to authenticated;

-- The app writes schedule details through save_worship_schedule.
revoke insert, update, delete
  on public.schedule_songs, public.schedule_members, public.schedule_member_instruments
  from public, anon, authenticated;

create or replace function cimbalo_private.reject_observer_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is not null and exists (
    select 1 from public.group_members m
    where m.user_id = actor and m.role = 'observer'
      and m.group_id in (old.group_id, new.group_id)
  ) then
    raise exception 'Observadores têm acesso somente para consulta.' using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function cimbalo_private.reject_observer_write() from public, anon, authenticated;

drop trigger if exists reject_observer_schedule_write on public.schedules;
create trigger reject_observer_schedule_write
before insert or update or delete on public.schedules
for each row execute function cimbalo_private.reject_observer_write();

drop trigger if exists reject_observer_profile_update on public.group_members;
create trigger reject_observer_profile_update
before update on public.group_members
for each row execute function cimbalo_private.reject_observer_write();

create or replace function public.set_worship_member_role(
  target_group uuid, target_user uuid, new_role text
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or target_user = auth.uid()
    or not cimbalo_private.has_membership(target_group, true) then
    raise exception 'Só a liderança pode alterar o perfil de outro integrante.' using errcode = '42501';
  end if;

  perform 1 from public.worship_groups where id = target_group for update;
  if not cimbalo_private.has_membership(target_group, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  if new_role is null or new_role not in ('leader', 'member', 'observer') then
    raise exception 'Perfil inválido.' using errcode = '22023';
  end if;

  update public.group_members
  set role = new_role
  where group_id = target_group and user_id = target_user;
  if not found then
    raise exception 'Integrante não encontrado neste grupo.';
  end if;
end;
$$;

revoke all on function public.set_worship_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_worship_member_role(uuid, uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
