-- =====================================================================================
-- Noctua · Enlace de la puerta para el personal del local · 28/11/2026
-- Ejecutar entero en Supabase › SQL Editor DESPUÉS del 139. Se puede repetir sin problema.
--
-- Hasta ahora la Lista Noctua de la puerta (/lista/<local>) solo la abrían el admin y la cuenta del dueño, así que el
-- portero tenía que entrar con la contraseña del dueño. Ahora cada local tiene un enlace secreto para su personal
-- (/lista/<local>?k=...): con él se ve la lista de la noche y se marca quién entra, sin cuenta. El dueño lo copia en
-- /mi-club y lo puede cambiar cuando quiera (el enlace anterior deja de funcionar al momento).
--
--   · public.guest_list_door_keys: el enlace de cada local. Nadie la lee directamente.
--   · guest_list_door_link(club) y guest_list_door_reset(club): para el admin y el dueño.
--   · guest_list_for_club y guest_list_mark aceptan ahora la clave del enlace (p_key).
-- =====================================================================================

create table if not exists public.guest_list_door_keys (
  club_id bigint primary key references public.clubs(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);
alter table public.guest_list_door_keys enable row level security;
revoke all on public.guest_list_door_keys from anon, authenticated;

-- ¿Puede ver y marcar la lista de este local? Admin, dueño vinculado o quien tenga el enlace del personal.
create or replace function public.guest_list_can_door(p_club bigint, p_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_noctua_admin()
      or public.noctua_owns_club(p_club)
      or (p_key is not null and length(p_key) >= 24
          and exists (select 1 from public.guest_list_door_keys k where k.club_id = p_club and k.token = p_key))
$$;

-- El enlace del personal (lo crea la primera vez).
create or replace function public.guest_list_door_link(p_club bigint)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_token text;
begin
  if not (public.is_noctua_admin() or public.noctua_owns_club(p_club)) then raise exception 'forbidden'; end if;
  select token into v_token from public.guest_list_door_keys where club_id = p_club;
  if v_token is null then
    v_token := replace(gen_random_uuid()::text, '-', '');
    insert into public.guest_list_door_keys (club_id, token) values (p_club, v_token)
      on conflict (club_id) do nothing;
    select token into v_token from public.guest_list_door_keys where club_id = p_club;
  end if;
  return v_token;
end $$;

-- Cambiar el enlace: el anterior deja de funcionar.
create or replace function public.guest_list_door_reset(p_club bigint)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v_token text := replace(gen_random_uuid()::text, '-', '');
begin
  if not (public.is_noctua_admin() or public.noctua_owns_club(p_club)) then raise exception 'forbidden'; end if;
  insert into public.guest_list_door_keys (club_id, token) values (p_club, v_token)
    on conflict (club_id) do update set token = excluded.token, created_at = now();
  return v_token;
end $$;

-- Las dos funciones de la puerta, ahora con la clave del enlace. Se quitan las versiones del 139 (sin clave).
drop function if exists public.guest_list_for_club(bigint, date);
drop function if exists public.guest_list_mark(bigint, text);

create or replace function public.guest_list_for_club(p_club bigint, p_night date default null, p_key text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_night date := coalesce(p_night, public.guest_list_night());
begin
  if not public.guest_list_can_door(p_club, p_key) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'night', v_night,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'party', party, 'status', status, 'created_at', created_at, 'checked_at', checked_at) order by lower(name))
      from public.guest_list_entries where club_id = p_club and night = v_night
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.guest_list_mark(p_entry bigint, p_status text, p_key text default null)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  v_club bigint;
begin
  if p_status not in ('pending', 'in', 'no') then raise exception 'bad_status'; end if;
  select club_id into v_club from public.guest_list_entries where id = p_entry;
  if v_club is null then raise exception 'not_found'; end if;
  if not public.guest_list_can_door(v_club, p_key) then raise exception 'forbidden'; end if;
  update public.guest_list_entries
    set status = p_status, checked_at = case when p_status = 'pending' then null else now() end
    where id = p_entry;
end $$;

revoke all on function public.guest_list_can_door(bigint, text) from public;
revoke all on function public.guest_list_door_link(bigint) from public;
revoke all on function public.guest_list_door_reset(bigint) from public;
revoke all on function public.guest_list_for_club(bigint, date, text) from public;
revoke all on function public.guest_list_mark(bigint, text, text) from public;
grant execute on function public.guest_list_door_link(bigint) to authenticated;
grant execute on function public.guest_list_door_reset(bigint) to authenticated;
-- El personal de la puerta puede no tener cuenta: con el enlace basta.
grant execute on function public.guest_list_for_club(bigint, date, text) to anon, authenticated;
grant execute on function public.guest_list_mark(bigint, text, text) to anon, authenticated;
