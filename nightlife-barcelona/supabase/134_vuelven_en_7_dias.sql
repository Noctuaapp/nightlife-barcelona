-- =====================================================================================
-- Noctua · ¿Vuelve la gente? También sin cuenta (código anónimo con permiso de cookies) · 26/11/2026
-- Ejecutar entero en Supabase › SQL Editor ANTES de subir la web nueva. Se puede repetir sin problema.
--
-- Hasta hoy solo se sabía si volvían las cuentas registradas: el código anónimo de cada visita (visitor_id, ver el 50) cambia
-- cada día a propósito, así que alguien sin cuenta que entraba el lunes y el jueves eran dos personas sin relación.
--
-- Ahora, SOLO si la persona acepta las cookies, su navegador guarda un código aleatorio (no dice nada de quién es: no sale
-- de la IP, ni del correo, ni de nada) y lo manda con cada evento en la columna nueva analytics.return_id. Si rechaza las
-- cookies o retira el permiso, el código se borra del navegador y no se manda nada. Con eso, Admin › Retención enseña:
--   · De la gente que llega por primera vez, cuántos vuelven otro día: al día siguiente, en 7 días y en 30 días.
--   · Cada día, cuántas personas son nuevas y cuántas ya habían venido otro día.
--   · Sobre qué parte de la gente se mide (los que aceptan cookies).
--
-- Qué cambia en la base de datos:
--   1. Columna analytics.return_id (texto) + índice. Las filas antiguas quedan vacías.
--   2. Un trigger que deja la columna vacía si lo que llega no es un código aleatorio válido (nada de textos inventados).
--   3. La función admin_returning(), que solo puede usar el admin.
-- =====================================================================================

alter table public.analytics add column if not exists return_id text;
create index if not exists analytics_return_idx on public.analytics (return_id, created_at) where return_id is not null;

create or replace function public.analytics_clean_return_id()
returns trigger
language plpgsql
as $$
begin
  if new.return_id is not null
     and lower(new.return_id) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    new.return_id := null;
  else
    new.return_id := lower(new.return_id);
  end if;
  return new;
end $$;

revoke all on function public.analytics_clean_return_id() from public, anon, authenticated;

drop trigger if exists analytics_clean_return_id_trg on public.analytics;
create trigger analytics_clean_return_id_trg
  before insert on public.analytics
  for each row execute function public.analytics_clean_return_id();

drop function if exists public.admin_returning(int, text);
create or replace function public.admin_returning(p_days int default 60, p_city text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Europe/Madrid')::date;
  v_days int := greatest(14, least(coalesce(p_days, 60), 365));
  v_from date;
  r jsonb;
begin
  if not public.is_noctua_admin() then
    raise exception 'No autorizado';
  end if;
  v_from := v_today - (v_days - 1);

  with seen as materialized (
    -- Días distintos en que se ha visto cada código (desde siempre: así se sabe cuál es su primer día de verdad).
    select a.return_id as rid, (a.created_at at time zone 'Europe/Madrid')::date as d
    from public.analytics_of_city(p_city) a
    where a.return_id is not null
    group by 1, 2
  ),
  firsts as (
    select rid, min(d) as first from seen group by rid
  ),
  cohort as (
    select f.rid, f.first,
      coalesce(bool_or(s.d = f.first + 1), false) as d1,
      coalesce(bool_or(s.d between f.first + 1 and f.first + 7), false) as w1,
      coalesce(bool_or(s.d between f.first + 1 and f.first + 30), false) as m1
    from firsts f
    left join seen s on s.rid = f.rid and s.d > f.first
    where f.first >= v_from
    group by f.rid, f.first
  ),
  days as (
    select generate_series(v_today - 29, v_today, interval '1 day')::date as day
  ),
  daily as (
    select dd.day,
      count(s.rid) filter (where f.first = dd.day) as fresh,
      count(s.rid) filter (where f.first < dd.day) as back
    from days dd
    left join seen s on s.d = dd.day
    left join firsts f on f.rid = s.rid
    group by dd.day
  ),
  cover as (
    -- Personas del día (código anónimo del 50) y cuántas de ellas mandan código de vuelta (han aceptado cookies).
    select count(distinct (a.visitor_id, (a.created_at at time zone 'Europe/Madrid')::date)) as people,
           count(distinct (a.visitor_id, (a.created_at at time zone 'Europe/Madrid')::date)) filter (where a.return_id is not null) as with_code
    from public.analytics_of_city(p_city) a
    where a.visitor_id is not null
      and a.created_at >= ((v_today - 29)::timestamp at time zone 'Europe/Madrid')
  )
  select jsonb_build_object(
    'today', v_today,
    'since', (select min(first) from firsts),
    'cohort_days', v_days,
    'new_people', (select count(*) from cohort),
    'd1', jsonb_build_object(
      'eligible', (select count(*) from cohort where first <= v_today - 1),
      'returned', (select count(*) from cohort where first <= v_today - 1 and d1)),
    'w1', jsonb_build_object(
      'eligible', (select count(*) from cohort where first <= v_today - 7),
      'returned', (select count(*) from cohort where first <= v_today - 7 and w1)),
    'm1', jsonb_build_object(
      'eligible', (select count(*) from cohort where first <= v_today - 30),
      'returned', (select count(*) from cohort where first <= v_today - 30 and m1)),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'fresh', fresh, 'back', back) order by day) from daily), '[]'::jsonb),
    'coverage', (select jsonb_build_object('people', people, 'with_code', with_code) from cover)
  ) into r;

  return r;
end $$;

revoke all on function public.admin_returning(int, text) from public, anon;
grant execute on function public.admin_returning(int, text) to authenticated;

-- Comprobación: debe salir «true» en las tres columnas.
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'analytics' and column_name = 'return_id') as columna_creada,
  exists (select 1 from pg_trigger where tgname = 'analytics_clean_return_id_trg' and not tgisinternal) as filtro_activo,
  exists (select 1 from pg_proc where proname = 'admin_returning') as funcion_lista;
