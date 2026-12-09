-- Amigo Invisible: esquema inicial.
--
-- Seguridad: las tablas tienen RLS activado y NINGUNA policy, así que el
-- cliente (anon) no puede leerlas ni escribirlas directamente. Todo pasa por
-- funciones SECURITY DEFINER que exigen un token secreto:
--   * admin_token       -> lo tiene solo quien creó el grupo
--   * participant token -> cada participante tiene el suyo
--   * invite_code       -> link para sumarse (solo permite unirse)
-- Nadie, ni siquiera el admin, puede ver a quién le tocó a otra persona.

create table public.groups (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  invite_code  text not null unique,
  admin_token  text not null unique,
  drawn_at     timestamptz,
  created_at   timestamptz not null default now()
);

create table public.participants (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  token       text not null unique,
  created_at  timestamptz not null default now()
);
create unique index participants_group_name_uniq
  on public.participants (group_id, lower(btrim(name)));
create index participants_group_idx on public.participants (group_id);

-- Par excluido (no se regalan entre sí, en ninguna dirección). a_id < b_id.
create table public.exclusions (
  group_id  uuid not null references public.groups(id) on delete cascade,
  a_id      uuid not null references public.participants(id) on delete cascade,
  b_id      uuid not null references public.participants(id) on delete cascade,
  primary key (a_id, b_id),
  check (a_id < b_id)
);
create index exclusions_group_idx on public.exclusions (group_id);

create table public.assignments (
  giver_id     uuid primary key references public.participants(id) on delete cascade,
  receiver_id  uuid not null references public.participants(id) on delete cascade,
  group_id     uuid not null references public.groups(id) on delete cascade
);
create index assignments_group_idx on public.assignments (group_id);

alter table public.groups       enable row level security;
alter table public.participants enable row level security;
alter table public.exclusions   enable row level security;
alter table public.assignments  enable row level security;

revoke all on public.groups, public.participants, public.exclusions, public.assignments
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers internos
-- ---------------------------------------------------------------------------

create or replace function public._new_token(len int)
returns text
language sql
volatile
as $$
  select left(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), len);
$$;

create or replace function public._group_by_admin(p_admin_token text)
returns public.groups
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  g public.groups;
begin
  select * into g from public.groups where admin_token = p_admin_token;
  if not found then
    raise exception 'Link de administrador inválido' using errcode = 'P0002';
  end if;
  return g;
end;
$$;

-- ---------------------------------------------------------------------------
-- API pública (RPC)
-- ---------------------------------------------------------------------------

-- Crea un grupo. Si p_admin_name viene, el admin también participa.
create or replace function public.create_group(p_name text, p_admin_name text default null)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.groups;
  v_token text;
begin
  insert into public.groups (name, invite_code, admin_token)
  values (btrim(p_name), public._new_token(10), public._new_token(32))
  returning * into g;

  if p_admin_name is not null and btrim(p_admin_name) <> '' then
    v_token := public._new_token(32);
    insert into public.participants (group_id, name, token)
    values (g.id, btrim(p_admin_name), v_token);
  end if;

  return json_build_object(
    'admin_token', g.admin_token,
    'invite_code', g.invite_code,
    'participant_token', v_token
  );
end;
$$;

-- Info mínima para la pantalla de "unirse".
create or replace function public.get_invite(p_invite_code text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'name', g.name,
    'drawn', g.drawn_at is not null,
    'participants', coalesce(
      (select json_agg(p.name order by p.created_at) from public.participants p where p.group_id = g.id),
      '[]'::json)
  )
  from public.groups g
  where g.invite_code = p_invite_code;
$$;

create or replace function public.join_group(p_invite_code text, p_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.groups;
  v_token text := public._new_token(32);
begin
  select * into g from public.groups where invite_code = p_invite_code;
  if not found then
    raise exception 'El link de invitación no es válido' using errcode = 'P0002';
  end if;
  if g.drawn_at is not null then
    raise exception 'El sorteo ya se realizó, no se puede sumar gente nueva' using errcode = 'P0001';
  end if;
  if btrim(coalesce(p_name, '')) = '' then
    raise exception 'Escribí tu nombre' using errcode = 'P0001';
  end if;

  begin
    insert into public.participants (group_id, name, token)
    values (g.id, btrim(p_name), v_token);
  exception when unique_violation then
    raise exception 'Ya hay alguien con ese nombre en el grupo. Probá agregando tu apellido.' using errcode = 'P0001';
  end;

  return v_token;
end;
$$;

-- Vista del participante. Solo devuelve SU resultado.
create or replace function public.get_participant(p_token text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'group_name', g.name,
    'invite_code', g.invite_code,
    'my_name', me.name,
    'drawn', g.drawn_at is not null,
    'participants', (select json_agg(p.name order by p.created_at) from public.participants p where p.group_id = g.id),
    'receiver_name', (select r.name
                        from public.assignments a
                        join public.participants r on r.id = a.receiver_id
                       where a.giver_id = me.id)
  )
  from public.participants me
  join public.groups g on g.id = me.group_id
  where me.token = p_token;
$$;

-- Vista del admin: participantes y exclusiones, nunca las asignaciones.
create or replace function public.get_admin(p_admin_token text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  g public.groups := public._group_by_admin(p_admin_token);
begin
  return json_build_object(
    'name', g.name,
    'invite_code', g.invite_code,
    'drawn', g.drawn_at is not null,
    'drawn_at', g.drawn_at,
    'participants', coalesce(
      (select json_agg(json_build_object('id', p.id, 'name', p.name) order by p.created_at)
         from public.participants p where p.group_id = g.id),
      '[]'::json),
    'exclusions', coalesce(
      (select json_agg(json_build_object('a', e.a_id, 'b', e.b_id))
         from public.exclusions e where e.group_id = g.id),
      '[]'::json)
  );
end;
$$;

create or replace function public.admin_remove_participant(p_admin_token text, p_participant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.groups := public._group_by_admin(p_admin_token);
begin
  if g.drawn_at is not null then
    raise exception 'Primero tenés que deshacer el sorteo' using errcode = 'P0001';
  end if;
  delete from public.participants where id = p_participant_id and group_id = g.id;
end;
$$;

create or replace function public.admin_set_exclusion(
  p_admin_token text, p_a uuid, p_b uuid, p_excluded boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.groups := public._group_by_admin(p_admin_token);
  v_a uuid := least(p_a, p_b);
  v_b uuid := greatest(p_a, p_b);
begin
  if g.drawn_at is not null then
    raise exception 'Primero tenés que deshacer el sorteo' using errcode = 'P0001';
  end if;
  if v_a = v_b then
    raise exception 'Elegí dos personas distintas' using errcode = 'P0001';
  end if;
  if (select count(*) from public.participants where group_id = g.id and id in (v_a, v_b)) <> 2 then
    raise exception 'Participante inválido' using errcode = 'P0001';
  end if;

  if p_excluded then
    insert into public.exclusions (group_id, a_id, b_id) values (g.id, v_a, v_b)
    on conflict do nothing;
  else
    delete from public.exclusions where a_id = v_a and b_id = v_b;
  end if;
end;
$$;

-- El sorteo. Prueba primero con un único "círculo" (A->B->C->...->A), que
-- queda más lindo porque nadie se regala de a pares; si las exclusiones no lo
-- permiten, prueba permutaciones al azar sin puntos fijos.
create or replace function public.admin_draw(p_admin_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.groups := public._group_by_admin(p_admin_token);
  ids uuid[];
  perm uuid[];
  n int;
  i int;
  attempt int;
  ok boolean;
  excl text[];
begin
  if g.drawn_at is not null then
    raise exception 'El sorteo ya se realizó' using errcode = 'P0001';
  end if;

  -- Bloquea el grupo para evitar dos sorteos simultáneos.
  perform 1 from public.groups where id = g.id for update;

  select array_agg(id) into ids from public.participants where group_id = g.id;
  n := coalesce(array_length(ids, 1), 0);
  if n < 3 then
    raise exception 'Se necesitan al menos 3 participantes' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(a_id::text || ':' || b_id::text), '{}')
    into excl from public.exclusions where group_id = g.id;

  for attempt in 1..4000 loop
    select array_agg(x order by random()) into perm from unnest(ids) x;
    ok := true;

    if attempt <= 2000 then
      -- Círculo: perm[i] le regala a perm[i+1]
      for i in 1..n loop
        if (least(perm[i], perm[i % n + 1])::text || ':' || greatest(perm[i], perm[i % n + 1])::text) = any(excl) then
          ok := false; exit;
        end if;
      end loop;
      if ok then
        insert into public.assignments (giver_id, receiver_id, group_id)
        select perm[k], perm[k % n + 1], g.id from generate_series(1, n) k;
      end if;
    else
      -- Permutación libre: ids[i] le regala a perm[i]
      for i in 1..n loop
        if ids[i] = perm[i]
           or (least(ids[i], perm[i])::text || ':' || greatest(ids[i], perm[i])::text) = any(excl) then
          ok := false; exit;
        end if;
      end loop;
      if ok then
        insert into public.assignments (giver_id, receiver_id, group_id)
        select ids[k], perm[k], g.id from generate_series(1, n) k;
      end if;
    end if;

    if ok then
      update public.groups set drawn_at = now() where id = g.id;
      return;
    end if;
  end loop;

  raise exception 'Con estas exclusiones no se encontró un sorteo posible. Quitá alguna y probá de nuevo.' using errcode = 'P0001';
end;
$$;

create or replace function public.admin_reset_draw(p_admin_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.groups := public._group_by_admin(p_admin_token);
begin
  delete from public.assignments where group_id = g.id;
  update public.groups set drawn_at = null where id = g.id;
end;
$$;

-- Permisos: solo las funciones públicas son invocables desde el cliente.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.create_group(text, text),
  public.get_invite(text),
  public.join_group(text, text),
  public.get_participant(text),
  public.get_admin(text),
  public.admin_remove_participant(text, uuid),
  public.admin_set_exclusion(text, uuid, uuid, boolean),
  public.admin_draw(text),
  public.admin_reset_draw(text)
to anon, authenticated;
