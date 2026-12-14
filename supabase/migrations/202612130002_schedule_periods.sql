begin;

create type public.worship_period as enum ('morning', 'afternoon', 'evening');

alter table public.schedules add column service_period public.worship_period;

update public.schedules
set service_period = case
  when service_time < time '12:00' then 'morning'
  when service_time < time '18:00' then 'afternoon'
  else 'evening'
end::public.worship_period;

alter table public.schedules
  alter column service_period set not null,
  alter column service_time drop not null;

create index schedules_group_date_period_idx
  on public.schedules (group_id, service_date, service_period);

drop function public.save_worship_schedule(uuid,uuid,text,date,time,uuid[],uuid[]);

create function public.save_worship_schedule(
  target_group uuid, target_schedule uuid, event_title text, event_date date,
  event_period public.worship_period, song_ids uuid[], member_ids uuid[]
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare saved_id uuid;
begin
  if not cimbalo_private.has_membership(target_group, true) then raise exception 'Acesso negado.'; end if;
  if event_date is null or event_period is null then
    raise exception 'Selecione o dia e o período da escala.';
  end if;
  if coalesce(cardinality(song_ids), 0) = 0 or coalesce(cardinality(member_ids), 0) = 0 then
    raise exception 'Selecione ao menos uma música e um integrante.';
  end if;

  if target_schedule is null then
    insert into public.schedules (group_id, title, service_date, service_period)
      values (target_group, trim(event_title), event_date, event_period) returning id into saved_id;
  else
    update public.schedules set title = trim(event_title), service_date = event_date, service_period = event_period
      where id = target_schedule and group_id = target_group returning id into saved_id;
    if not found then raise exception 'Escala não encontrada.'; end if;
    delete from public.schedule_songs where schedule_id = saved_id;
    delete from public.schedule_members where schedule_id = saved_id;
  end if;

  insert into public.schedule_songs (group_id, schedule_id, song_id, position)
    select target_group, saved_id, id, ord from unnest(song_ids) with ordinality as selection(id, ord);
  insert into public.schedule_members (group_id, schedule_id, user_id)
    select target_group, saved_id, id from unnest(member_ids) as selection(id);
  return saved_id;
end;
$$;

revoke all on function public.save_worship_schedule(uuid,uuid,text,date,public.worship_period,uuid[],uuid[]) from public, anon;
grant execute on function public.save_worship_schedule(uuid,uuid,text,date,public.worship_period,uuid[],uuid[]) to authenticated;

commit;
