begin;

create table if not exists cimbalo_private.numeric_invites (
  code text primary key check (code ~ '^[0-9]{6}$'),
  original_code uuid not null,
  expires_at timestamptz not null
);

create table if not exists cimbalo_private.numeric_invite_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  attempts integer not null
);

alter table cimbalo_private.numeric_invites enable row level security;
alter table cimbalo_private.numeric_invite_attempts enable row level security;

create or replace function public.issue_numeric_worship_invite(target_group uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  original uuid;
  candidate text;
  issued_code text;
begin
  original := public.issue_worship_invite(target_group);
  for attempt in 1..50 loop
    candidate := lpad(floor(random() * 1000000)::integer::text, 6, '0');
    insert into cimbalo_private.numeric_invites as invites (code, original_code, expires_at)
    values (candidate, original, now() + interval '7 days')
    on conflict (code) do update set
      original_code = excluded.original_code, expires_at = excluded.expires_at
    where invites.expires_at <= now()
    returning invites.code into issued_code;

    if found then return issued_code; end if;
  end loop;
  raise exception 'Não foi possível gerar um código. Tente novamente.';
end;
$$;

create or replace function public.join_numeric_worship_group(invite_code text, member_name text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  original uuid;
begin
  if actor is null then raise exception 'Entre na sua conta.'; end if;
  if invite_code is null or invite_code !~ '^[0-9]{6}$' then return null; end if;

  insert into cimbalo_private.numeric_invite_attempts as limits (user_id, window_start, attempts)
  values (actor, now(), 1)
  on conflict (user_id) do update set
    window_start = case when limits.window_start <= now() - interval '1 hour'
      then now() else limits.window_start end,
    attempts = case when limits.window_start <= now() - interval '1 hour'
      then 1 else limits.attempts + 1 end
  where limits.window_start <= now() - interval '1 hour' or limits.attempts < 10;

  if not found then raise exception 'Limite de tentativas atingido. Tente novamente mais tarde.'; end if;

  select original_code into original
  from cimbalo_private.numeric_invites
  where code = invite_code and expires_at > now();

  if not found then return null; end if;
  if to_regprocedure('public.join_worship_group(uuid,text)') is not null then
    return public.join_worship_group(original, member_name);
  end if;
  return public.join_worship_group(original::text, member_name);
end;
$$;

revoke all on function public.issue_numeric_worship_invite(uuid),
  public.join_numeric_worship_group(text, text) from public, anon;
grant execute on function public.issue_numeric_worship_invite(uuid),
  public.join_numeric_worship_group(text, text) to authenticated;

notify pgrst, 'reload schema';
commit;
