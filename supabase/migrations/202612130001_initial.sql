begin;

create table public.worship_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100)
);

create table public.group_members (
  group_id uuid not null references public.worship_groups on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  instrument text not null check (length(trim(instrument)) between 1 and 80),
  role text not null default 'member' check (role in ('leader','member')),
  primary key (group_id, user_id)
);

create table public.songs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.worship_groups on delete cascade,
  title text not null check (length(trim(title)) between 1 and 150),
  artist text not null check (length(trim(artist)) between 1 and 150),
  musical_key text not null check (length(trim(musical_key)) between 1 and 16),
  lyrics text not null default '',
  chords text not null default '',
  reference_url text not null default '' check (
    reference_url = '' or reference_url ~* '^https://((www\.|m\.)?youtube\.com|youtu\.be|open\.spotify\.com)/[^[:space:]]+$'
  ),
  unique (group_id, id)
);

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.worship_groups on delete cascade,
  title text not null check (length(trim(title)) between 1 and 150),
  service_date date not null,
  service_time time not null,
  unique (group_id, id)
);

create table public.schedule_songs (
  group_id uuid not null,
  schedule_id uuid not null,
  song_id uuid not null,
  position integer not null check (position > 0),
  primary key (schedule_id, song_id),
  unique (schedule_id, position),
  foreign key (group_id, schedule_id) references public.schedules(group_id, id) on delete cascade,
  foreign key (group_id, song_id) references public.songs(group_id, id)
);

create table public.schedule_members (
  group_id uuid not null,
  schedule_id uuid not null,
  user_id uuid not null,
  primary key (schedule_id, user_id),
  foreign key (group_id, schedule_id) references public.schedules(group_id, id) on delete cascade,
  foreign key (group_id, user_id) references public.group_members(group_id, user_id) on delete cascade
);

create schema cimbalo_private;
revoke all on schema cimbalo_private from public;
grant usage on schema cimbalo_private to authenticated;

create table cimbalo_private.invites (
  code uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.worship_groups on delete cascade,
  expires_at timestamptz not null default (now() + interval '7 days'),
  used_at timestamptz
);
alter table cimbalo_private.invites enable row level security;

create function cimbalo_private.has_membership(target uuid, leader_only boolean default false)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.group_members
    where group_id = target and user_id = (select auth.uid())
      and (not leader_only or role = 'leader')
  );
$$;
revoke all on function cimbalo_private.has_membership(uuid, boolean) from public;
grant execute on function cimbalo_private.has_membership(uuid, boolean) to authenticated;

alter table public.worship_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.songs enable row level security;
alter table public.schedules enable row level security;
alter table public.schedule_songs enable row level security;
alter table public.schedule_members enable row level security;

revoke all on public.worship_groups, public.group_members, public.songs, public.schedules,
  public.schedule_songs, public.schedule_members from public, anon, authenticated;
grant select on public.worship_groups, public.group_members, public.songs, public.schedules,
  public.schedule_songs, public.schedule_members to authenticated;
grant update (name, instrument) on public.group_members to authenticated;
grant insert, update, delete on public.songs to authenticated;
grant delete on public.schedules to authenticated;

create policy groups_read on public.worship_groups for select to authenticated
  using (cimbalo_private.has_membership(id));
create policy members_read on public.group_members for select to authenticated
  using (cimbalo_private.has_membership(group_id));
create policy members_update on public.group_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy songs_read on public.songs for select to authenticated
  using (cimbalo_private.has_membership(group_id));
create policy songs_insert on public.songs for insert to authenticated
  with check (cimbalo_private.has_membership(group_id, true));
create policy songs_update on public.songs for update to authenticated
  using (cimbalo_private.has_membership(group_id, true))
  with check (cimbalo_private.has_membership(group_id, true));
create policy songs_delete on public.songs for delete to authenticated
  using (cimbalo_private.has_membership(group_id, true));
create policy schedules_read on public.schedules for select to authenticated
  using (cimbalo_private.has_membership(group_id));
create policy schedules_delete on public.schedules for delete to authenticated
  using (cimbalo_private.has_membership(group_id, true));
create policy schedule_songs_read on public.schedule_songs for select to authenticated
  using (cimbalo_private.has_membership(group_id));
create policy schedule_members_read on public.schedule_members for select to authenticated
  using (cimbalo_private.has_membership(group_id));

create function public.create_worship_group(group_name text, member_name text, member_instrument text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare new_group uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  insert into public.worship_groups (name) values (trim(group_name)) returning id into new_group;
  insert into public.group_members (group_id, user_id, name, instrument, role)
    values (new_group, auth.uid(), trim(member_name), trim(member_instrument), 'leader');
  return new_group;
end;
$$;

create function public.issue_worship_invite(target_group uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare new_code uuid;
begin
  if not cimbalo_private.has_membership(target_group, true) then raise exception 'Acesso negado.'; end if;
  insert into cimbalo_private.invites (group_id) values (target_group) returning code into new_code;
  return new_code;
end;
$$;

create function public.join_worship_group(invite_code uuid, member_name text, member_instrument text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare target_group uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  select group_id into target_group from cimbalo_private.invites
    where code = invite_code and used_at is null and expires_at > now() for update;
  if not found then raise exception 'Convite inválido, expirado ou já utilizado.'; end if;
  if cimbalo_private.has_membership(target_group) then return target_group; end if;
  insert into public.group_members (group_id, user_id, name, instrument)
    values (target_group, auth.uid(), trim(member_name), trim(member_instrument))
    on conflict (group_id, user_id) do nothing;
  if found then update cimbalo_private.invites set used_at = now() where code = invite_code; end if;
  return target_group;
end;
$$;

create function public.save_worship_schedule(
  target_group uuid, target_schedule uuid, event_title text, event_date date,
  event_time time, song_ids uuid[], member_ids uuid[]
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare saved_id uuid;
begin
  if not cimbalo_private.has_membership(target_group, true) then raise exception 'Acesso negado.'; end if;
  if coalesce(cardinality(song_ids), 0) = 0 or coalesce(cardinality(member_ids), 0) = 0 then
    raise exception 'Selecione ao menos uma música e um integrante.';
  end if;
  if target_schedule is null then
    insert into public.schedules (group_id, title, service_date, service_time)
      values (target_group, trim(event_title), event_date, event_time) returning id into saved_id;
  else
    update public.schedules set title = trim(event_title), service_date = event_date, service_time = event_time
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

revoke all on function public.create_worship_group(text,text,text),
  public.issue_worship_invite(uuid), public.join_worship_group(uuid,text,text),
  public.save_worship_schedule(uuid,uuid,text,date,time,uuid[],uuid[]) from public, anon;
grant execute on function public.create_worship_group(text,text,text),
  public.issue_worship_invite(uuid), public.join_worship_group(uuid,text,text),
  public.save_worship_schedule(uuid,uuid,text,date,time,uuid[],uuid[]) to authenticated;

commit;
