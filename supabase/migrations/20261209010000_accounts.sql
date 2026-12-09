-- Cuentas opcionales: la cuenta funciona como "llavero" de grupos.
-- Guarda qué links (admin o participante) tiene cada usuario, para que
-- aparezcan en "Mis grupos" desde cualquier dispositivo. No da acceso a
-- nada que el link no diera ya.

create table public.user_links (
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('admin', 'participant')),
  token       text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, kind, token)
);

alter table public.user_links enable row level security;
revoke all on public.user_links from anon, authenticated;

-- Vincula a la cuenta los links que el usuario ya tiene en este dispositivo.
-- Ignora los que no existen. p_items: [{"kind": "admin", "token": "..."}, ...]
create or replace function public.link_my_groups(p_items json)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Tenés que iniciar sesión' using errcode = '42501';
  end if;

  insert into public.user_links (user_id, kind, token)
  select v_uid, i.kind, i.token
    from json_to_recordset(coalesce(p_items, '[]'::json)) as i(kind text, token text)
   where (i.kind = 'admin' and exists (select 1 from public.groups g where g.admin_token = i.token))
      or (i.kind = 'participant' and exists (select 1 from public.participants p where p.token = i.token))
  on conflict do nothing;
end;
$$;

-- Lista de grupos de la cuenta (descarta los que ya no existen).
create or replace function public.my_groups()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Tenés que iniciar sesión' using errcode = '42501';
  end if;

  return coalesce((
    select json_agg(x order by x.created_at desc)
    from (
      select 'admin' as kind, l.token, g.name as group_name, g.invite_code, l.created_at
        from public.user_links l
        join public.groups g on g.admin_token = l.token
       where l.user_id = v_uid and l.kind = 'admin'
      union all
      select 'participant', l.token, g.name, g.invite_code, l.created_at
        from public.user_links l
        join public.participants p on p.token = l.token
        join public.groups g on g.id = p.group_id
       where l.user_id = v_uid and l.kind = 'participant'
    ) x
  ), '[]'::json);
end;
$$;

revoke execute on function public.link_my_groups(json), public.my_groups() from public, anon;
grant execute on function public.link_my_groups(json), public.my_groups() to authenticated;
