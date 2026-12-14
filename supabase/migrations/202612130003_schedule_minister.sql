begin;

alter table public.schedules
  add column minister_user_id uuid,
  add constraint schedules_minister_group_fkey
    foreign key (group_id, minister_user_id)
    references public.group_members (group_id, user_id)
    on delete set null (minister_user_id);

create index schedules_minister_group_idx
  on public.schedules (group_id, minister_user_id)
  where minister_user_id is not null;

alter policy schedules_delete on public.schedules
  using (cimbalo_private.has_membership(group_id));

drop function public.save_worship_schedule(uuid,uuid,text,date,public.worship_period,uuid[],uuid[]);

create function public.save_worship_schedule(
  target_group uuid, target_schedule uuid, event_title text, event_date date,
  event_period public.worship_period, event_minister uuid, song_ids uuid[], member_ids uuid[]
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare saved_id uuid;
begin
  if not cimbalo_private.has_membership(target_group) then raise exception 'Acesso negado.'; end if;

  if event_date is null or event_period is null then
    raise exception 'Selecione o dia e o período da escala.';
  end if;
  if not exists (
    select 1 from public.group_members where group_id = target_group and user_id = event_minister
  ) then
    raise exception 'Selecione um ministrante cadastrado neste grupo.';
  end if;
  if coalesce(cardinality(song_ids), 0) = 0 then
    raise exception 'Selecione ao menos uma música.';
  end if;

  if target_schedule is null then
    insert into public.schedules (group_id, title, service_date, service_period, minister_user_id)
      values (target_group, trim(event_title), event_date, event_period, event_minister) returning id into saved_id;
  else
    update public.schedules
      set title = trim(event_title), service_date = event_date, service_period = event_period,
        minister_user_id = event_minister
      where id = target_schedule and group_id = target_group returning id into saved_id;
    if not found then raise exception 'Escala não encontrada.'; end if;
    delete from public.schedule_songs where schedule_id = saved_id;
    delete from public.schedule_members where schedule_id = saved_id;
  end if;

  insert into public.schedule_songs (group_id, schedule_id, song_id, position)
    select target_group, saved_id, id, ord from unnest(song_ids) with ordinality as selection(id, ord);
  insert into public.schedule_members (group_id, schedule_id, user_id)
    select target_group, saved_id, id from (
      select unnest(member_ids) as id
      union select event_minister
    ) as selection;
  return saved_id;
end;
$$;

revoke all on function public.save_worship_schedule(uuid,uuid,text,date,public.worship_period,uuid,uuid[],uuid[])
  from public, anon;
grant execute on function public.save_worship_schedule(uuid,uuid,text,date,public.worship_period,uuid,uuid[],uuid[])
  to authenticated;

commit;
