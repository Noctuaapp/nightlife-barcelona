-- =====================================================================================
-- Noctua · Lista Noctua (lista de invitados de cada local) · 28/11/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- Qué es: el local abre una lista para las noches que quiera (p. ej. «Entrada gratis antes de la 1:30»). La gente de Noctua
-- se apunta desde la ficha (hace falta cuenta) y en la puerta el personal marca quién entra desde /lista/<local>. Es la base
-- del «pago por resultado» del plan: el local paga solo por la gente que entra.
--
--   · public.guest_list_settings: la lista de cada local (activa, título, condiciones, días, hora de cierre, máximo por grupo
--     y máximo por noche). La ve todo el mundo si está activa; la cambian el admin o el dueño vinculado.
--   · public.guest_list_entries: quién se apunta cada noche. Nadie la lee directamente: todo pasa por las funciones de abajo.
--
-- La «noche» es la del calendario de Madrid restando 8 horas: a las 3:00 del sábado sigue siendo la noche del viernes.
-- La hora de cierre antes de las 12:00 se entiende de madrugada (01:30 = la 1:30 del día siguiente).
-- =====================================================================================

create table if not exists public.guest_list_settings (
  club_id bigint primary key references public.clubs(id) on delete cascade,
  active boolean not null default true,
  title text not null check (char_length(title) between 3 and 80),
  details text check (details is null or char_length(details) <= 300),
  -- Días de la semana con lista, como extract(dow): 0 = domingo … 6 = sábado.
  days smallint[] not null default '{5,6}' check (cardinality(days) between 1 and 7 and days <@ array[0,1,2,3,4,5,6]::smallint[]),
  closes_at time not null default '01:00',
  max_party smallint not null default 4 check (max_party between 1 and 10),
  max_per_night int check (max_per_night is null or max_per_night between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.guest_list_settings enable row level security;

drop policy if exists "Listas activas para todos" on public.guest_list_settings;
create policy "Listas activas para todos" on public.guest_list_settings for select
  using (active or public.is_noctua_admin() or public.noctua_owns_club(club_id));

drop policy if exists "Listas: crea admin o dueño" on public.guest_list_settings;
create policy "Listas: crea admin o dueño" on public.guest_list_settings for insert
  with check (public.is_noctua_admin() or public.noctua_owns_club(club_id));

drop policy if exists "Listas: edita admin o dueño" on public.guest_list_settings;
create policy "Listas: edita admin o dueño" on public.guest_list_settings for update
  using (public.is_noctua_admin() or public.noctua_owns_club(club_id))
  with check (public.is_noctua_admin() or public.noctua_owns_club(club_id));

revoke all on public.guest_list_settings from anon, authenticated;
grant select on public.guest_list_settings to anon, authenticated;
grant insert (club_id, active, title, details, days, closes_at, max_party, max_per_night) on public.guest_list_settings to authenticated;
grant update (active, title, details, days, closes_at, max_party, max_per_night, updated_at) on public.guest_list_settings to authenticated;

create table if not exists public.guest_list_entries (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs(id) on delete cascade,
  night date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  party smallint not null default 1 check (party between 1 and 10),
  status text not null default 'pending' check (status in ('pending', 'in', 'no')),
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (club_id, night, user_id)
);
create index if not exists guest_list_entries_night_idx on public.guest_list_entries (club_id, night);
create index if not exists guest_list_entries_user_idx on public.guest_list_entries (user_id, night);

alter table public.guest_list_entries enable row level security;
revoke all on public.guest_list_entries from anon, authenticated;

-- La noche en curso (Madrid, cambia a las 8:00) y la hora límite para apuntarse a una noche.
create or replace function public.guest_list_night(p_at timestamptz default now())
returns date language sql stable set search_path = public as $$
  select ((p_at at time zone 'Europe/Madrid') - interval '8 hours')::date
$$;

create or replace function public.guest_list_deadline(p_night date, p_closes time)
returns timestamptz language sql stable set search_path = public as $$
  select ((p_night + p_closes) + case when p_closes < time '12:00' then interval '1 day' else interval '0' end) at time zone 'Europe/Madrid'
$$;

-- Lo que enseña la ficha: la lista de esta noche, si está abierta, cuándo es la próxima y si ya estás apuntado.
create or replace function public.guest_list_tonight(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s public.guest_list_settings;
  v_night date := public.guest_list_night();
  v_is_day boolean;
  v_deadline timestamptz;
  v_taken int;
  v_next date;
  v_mine jsonb;
begin
  select * into s from public.guest_list_settings where club_id = p_club and active;
  if not found then return null; end if;
  v_is_day := extract(dow from v_night)::smallint = any (s.days);
  v_deadline := public.guest_list_deadline(v_night, s.closes_at);
  select coalesce(sum(party), 0) into v_taken from public.guest_list_entries where club_id = p_club and night = v_night;
  select d::date into v_next from generate_series((v_night + 1)::timestamp, (v_night + 7)::timestamp, interval '1 day') d
    where extract(dow from d)::smallint = any (s.days) order by d limit 1;
  if auth.uid() is not null then
    select jsonb_build_object('name', name, 'party', party, 'status', status) into v_mine
      from public.guest_list_entries where club_id = p_club and night = v_night and user_id = auth.uid();
  end if;
  return jsonb_build_object(
    'title', s.title,
    'details', s.details,
    'days', to_jsonb(s.days),
    'closes_at', to_char(s.closes_at, 'HH24:MI'),
    'max_party', s.max_party,
    'night', v_night,
    'is_day', v_is_day,
    'open', v_is_day and now() < v_deadline and (s.max_per_night is null or v_taken < s.max_per_night),
    'full', s.max_per_night is not null and v_taken >= s.max_per_night,
    'next_night', v_next,
    'mine', v_mine
  );
end $$;

-- Apuntarse (o cambiar el nombre o cuántos sois) a la lista de esta noche. Máximo 3 locales por noche y persona.
create or replace function public.join_guest_list(p_club bigint, p_name text, p_party int)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  s public.guest_list_settings;
  v_uid uuid := auth.uid();
  v_night date := public.guest_list_night();
  v_name text := btrim(coalesce(p_name, ''));
  v_taken int;
  v_mine int;
  v_other int;
begin
  if v_uid is null then raise exception 'login_required'; end if;
  select * into s from public.guest_list_settings where club_id = p_club and active;
  if not found then raise exception 'no_list'; end if;
  if not (extract(dow from v_night)::smallint = any (s.days)) or now() >= public.guest_list_deadline(v_night, s.closes_at) then
    raise exception 'closed';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'bad_name'; end if;
  if p_party is null or p_party < 1 or p_party > s.max_party then raise exception 'bad_party'; end if;
  select count(*) into v_other from public.guest_list_entries where user_id = v_uid and night = v_night and club_id <> p_club;
  if v_other >= 3 then raise exception 'too_many'; end if;
  if s.max_per_night is not null then
    select coalesce(sum(party), 0) into v_taken from public.guest_list_entries where club_id = p_club and night = v_night;
    select coalesce(sum(party), 0) into v_mine from public.guest_list_entries where club_id = p_club and night = v_night and user_id = v_uid;
    if v_taken - v_mine + p_party > s.max_per_night then raise exception 'full'; end if;
  end if;
  insert into public.guest_list_entries (club_id, night, user_id, name, party)
    values (p_club, v_night, v_uid, v_name, p_party)
    on conflict (club_id, night, user_id) do update set name = excluded.name, party = excluded.party
      where public.guest_list_entries.status = 'pending';
  return jsonb_build_object('name', v_name, 'party', p_party, 'night', v_night);
end $$;

-- Salir de la lista de esta noche (solo si aún no te han marcado en la puerta).
create or replace function public.leave_guest_list(p_club bigint)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  delete from public.guest_list_entries
    where club_id = p_club and night = public.guest_list_night() and user_id = auth.uid() and status = 'pending';
end $$;

-- La lista de una noche para la puerta (admin y dueño del local). Sin p_night, la de esta noche.
create or replace function public.guest_list_for_club(p_club bigint, p_night date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_night date := coalesce(p_night, public.guest_list_night());
begin
  if not (public.is_noctua_admin() or public.noctua_owns_club(p_club)) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'night', v_night,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'party', party, 'status', status, 'created_at', created_at, 'checked_at', checked_at) order by lower(name))
      from public.guest_list_entries where club_id = p_club and night = v_night
    ), '[]'::jsonb)
  );
end $$;

-- Marcar en la puerta: 'in' (entró), 'no' (no vino) o 'pending' (deshacer).
create or replace function public.guest_list_mark(p_entry bigint, p_status text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  v_club bigint;
begin
  if p_status not in ('pending', 'in', 'no') then raise exception 'bad_status'; end if;
  select club_id into v_club from public.guest_list_entries where id = p_entry;
  if v_club is null then raise exception 'not_found'; end if;
  if not (public.is_noctua_admin() or public.noctua_owns_club(v_club)) then raise exception 'forbidden'; end if;
  update public.guest_list_entries
    set status = p_status, checked_at = case when p_status = 'pending' then null else now() end
    where id = p_entry;
end $$;

-- Números para el informe del local: apuntados, personas y cuántas entraron en los últimos p_days días.
create or replace function public.guest_list_stats(p_club bigint, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_from date := public.guest_list_night() - greatest(coalesce(p_days, 30), 1) + 1;
begin
  if not (public.is_noctua_admin() or public.noctua_owns_club(p_club)) then raise exception 'forbidden'; end if;
  return (
    select jsonb_build_object(
      'has_list', exists (select 1 from public.guest_list_settings where club_id = p_club),
      'signups', count(*),
      'people', coalesce(sum(party), 0),
      'entered', coalesce(sum(party) filter (where status = 'in'), 0)
    )
    from public.guest_list_entries where club_id = p_club and night >= v_from
  );
end $$;

revoke all on function public.guest_list_tonight(bigint) from public;
revoke all on function public.join_guest_list(bigint, text, int) from public;
revoke all on function public.leave_guest_list(bigint) from public;
revoke all on function public.guest_list_for_club(bigint, date) from public;
revoke all on function public.guest_list_mark(bigint, text) from public;
revoke all on function public.guest_list_stats(bigint, int) from public;
grant execute on function public.guest_list_tonight(bigint) to anon, authenticated;
grant execute on function public.join_guest_list(bigint, text, int) to authenticated;
grant execute on function public.leave_guest_list(bigint) to authenticated;
grant execute on function public.guest_list_for_club(bigint, date) to authenticated;
grant execute on function public.guest_list_mark(bigint, text) to authenticated;
grant execute on function public.guest_list_stats(bigint, int) to authenticated;
