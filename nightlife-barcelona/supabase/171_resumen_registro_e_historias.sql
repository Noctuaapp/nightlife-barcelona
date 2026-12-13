-- =====================================================================================
-- Noctua · Resumen, registro con Google e historias · 13/12/2026
-- Ejecutar entero en Supabase › SQL Editor (después del 170). Se puede repetir sin problema.
--
-- 1) «Personas» nunca más que «visitas» (Resumen del admin: «60 personas hoy» y «58 visitas»).
--    El código anónimo de persona sale de la IP + el navegador (50_visitante_anonimo.sql). Si alguien cambia de red A MITAD de
--    una visita (wifi del local → 4G al salir), esa única visita traía dos códigos y contaba como dos personas. Ahora, cada
--    día, se juntan los códigos que comparten visita: una visita = como mucho una persona. Con los datos de esta semana el
--    11/12 pasa de 122 a 114 personas (137 visitas). Misma función y mismos datos de salida.
--
-- 2) Género «Prefiero no decirlo». El registro, «Antes de continuar», el perfil y el admin lo ofrecen, pero la tabla solo
--    aceptaba «Hombre» o «Mujer»: quien lo elegía no podía guardar (error en inglés) y se quedaba atascado sin poder entrar.
--
-- 3) username_available: ¿está libre este nombre de usuario? Para avisar ANTES de crear la cuenta o guardar el perfil, en vez
--    del error «duplicate key…». Solo dice sí o no; no enseña datos de nadie.
--
-- 4) Analítica: nuevos tipos de evento (entrar con Google desde Instagram/TikTok, errores de Google, error al confirmar la
--    edad, historia vista). Copia del 170 con esos seis añadidos.
--
-- 5) owner_story_views: cuántas personas distintas han visto cada historia del local. Solo el dueño vinculado y el admin.
--    No cuenta las del propio dueño ni las de quien la subió. Se apoya en los eventos «story_view» de la analítica (sin guardar
--    nada en el móvil de nadie: el código anónimo del día lo calcula la base de datos).
-- =====================================================================================

-- 1) Personas por día ------------------------------------------------------------------------------------------------------
create or replace function public.admin_people_by_day(p_from date, p_to date, p_city text default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_from timestamptz := p_from::timestamp at time zone 'Europe/Madrid';
  v_to   timestamptz := (p_to + 1)::timestamp at time zone 'Europe/Madrid';
  r jsonb;
begin
  if not public.is_noctua_admin() then raise exception 'forbidden'; end if;
  with a as materialized (
    select coalesce(x.visitor_id, x.session_id::text) as pid,
           coalesce(x.session_id::text, x.visitor_id) as sid,
           x.user_id,
           (x.created_at at time zone 'Europe/Madrid')::date as d
    from public.analytics_of_city(p_city) x
    where x.created_at >= v_from and x.created_at < v_to
  ),
  p as (select distinct d, sid, pid from a where pid is not null and sid is not null),
  -- Dos pasadas: visita → código más bajo; código → el más bajo de sus visitas; visita → el más bajo de sus códigos.
  s1 as (select d, sid, min(pid) as l from p group by d, sid),
  v1 as (select p.d, p.pid, min(s1.l) as l from p join s1 using (d, sid) group by p.d, p.pid),
  s2 as (select p.d, p.sid, min(v1.l) as l from p join v1 using (d, pid) group by p.d, p.sid),
  pe as (select d, count(distinct l) as people from s2 group by d),
  ac as (select d, count(distinct user_id) as accounts from a group by d)
  select jsonb_build_object(
    'daily', coalesce((select jsonb_agg(jsonb_build_object('d', to_char(ac.d, 'YYYY-MM-DD'), 'people', coalesce(pe.people, 0), 'accounts', ac.accounts) order by ac.d)
                       from ac left join pe using (d)), '[]'::jsonb),
    'accounts_total', (select count(distinct user_id) from a)
  ) into r;
  return r;
end $function$;

revoke all on function public.admin_people_by_day(date, date, text) from public, anon;
grant execute on function public.admin_people_by_day(date, date, text) to authenticated;

-- 2) Género ---------------------------------------------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_gender_check;
alter table public.profiles add constraint profiles_gender_check
  check (gender is null or gender in ('Hombre', 'Mujer', 'Prefiero no decirlo'));

-- 3) ¿Nombre de usuario libre? --------------------------------------------------------------------------------------------
create or replace function public.username_available(p_username text, p_self uuid default null)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select not exists (
    select 1 from public.profiles p
    where p.username = lower(trim(p_username))
      and (p_self is null or p.id <> p_self)
  );
$function$;
revoke all on function public.username_available(text, uuid) from public;
grant execute on function public.username_available(text, uuid) to anon, authenticated;

-- 4) Tipos de evento de la analítica ---------------------------------------------------------------------------------------
create or replace function public.analytics_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  caller_role text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role';
begin
  -- Solo filtra lo que llega del navegador (anon / authenticated). El servidor y el editor SQL pasan.
  if caller_role is null or caller_role not in ('anon', 'authenticated') then
    return new;
  end if;

  if new.event_type is null or new.event_type not in (
    -- visita y recorrido
    'session_start', 'page_nav', 'page_view', 'search', 'filter_used',
    -- clics en la ficha de un local o evento
    'tickets_click', 'website_click', 'directions_click', 'instagram_click', 'tiktok_click',
    'share_click', 'favorite_click', 'phone_click', 'ride_click',
    'tab_open', 'nearby_click', 'related_click', 'next_click', 'top_pick_click', 'welcome_click',
    -- aviso de registro y registro
    'join_view', 'join_click', 'join_dismiss',
    'signup_view', 'signup_email_open', 'signup_submit', 'signup_ok', 'signup_error', 'google_click',
    'confirm_age_view', 'confirm_age_done',
    -- app instalada y encuesta del día
    'install_click', 'install_choice', 'app_installed', 'party_poll_vote',
    -- portada, aviso de registro de favoritos y franja general de «Crear cuenta»
    'zone_pick', 'home_tile_click', 'auth_gate_view', 'banner_click', 'banner_dismiss',
    -- esenciales
    'essential_category', 'essential_open', 'essential_directions', 'essential_maps', 'essential_nearby',
    -- tiempo que se queda en cada página (segundos con la pestaña a la vista, en meta)
    'page_time',
    -- planes en grupo: crear un plan o una votación, votar y apuntarse (sin cuenta)
    'plan_create', 'plan_poll_create', 'plan_poll_vote', 'plan_rsvp',
    -- Sorpréndeme: abrir la ruleta, local que sale y clic en el resultado
    'surprise_open', 'surprise_result', 'surprise_click',
    -- 11/12/2026: botón X de la ficha, «Añadir al calendario» de un evento y botón Correo de la ficha
    'x_click', 'calendar_click', 'email_click',
    -- 13/12/2026: problemas al entrar con Google (dentro de Instagram/TikTok, error, vuelta cancelada), error al confirmar
    -- la edad e historias vistas (lo que ve el dueño en «Mi club»)
    'google_inapp', 'google_inapp_open', 'google_error', 'google_return_error', 'confirm_age_error', 'story_view'
  ) then
    return null; -- se descarta sin dar error
  end if;

  new.created_at := now();                       -- nada de fechas inventadas
  new.item_name := left(new.item_name, 200);
  new.path := left(new.path, 200);
  new.source := left(new.source, 60);
  new.device := left(new.device, 20);
  new.locale := left(new.locale, 10);
  new.session_id := left(new.session_id, 64);
  if new.meta is not null and length(new.meta::text) > 2000 then
    new.meta := null;
  end if;

  -- Más de 120 eventos en 10 minutos desde la misma sesión/usuario = no es una persona.
  if (new.session_id is not null or new.user_id is not null)
     and public.analytics_recent_count(new.session_id, new.user_id) >= 120 then
    return null;
  end if;

  return new;
end $function$;

-- 5) Visualizaciones de historias para el dueño ----------------------------------------------------------------------------
create index if not exists analytics_story_view_idx on public.analytics (item_id, created_at) where event_type = 'story_view';

create or replace function public.owner_story_views(p_club_id bigint)
 returns table(story_id bigint, views integer)
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not (public.is_noctua_admin() or public.noctua_owns_club(p_club_id)) then
    raise exception 'forbidden';
  end if;
  return query
    select s.id,
           count(distinct coalesce(a.user_id::text, a.visitor_id, a.session_id::text))::integer
    from public.club_stories s
    join public.clubs c on c.id = s.club_id
    left join public.analytics a
      on a.event_type = 'story_view'
     and a.item_id = s.id
     and a.created_at >= s.created_at
     and (a.user_id is null or (a.user_id is distinct from c.owner_user_id and a.user_id is distinct from s.created_by))
    where s.club_id = p_club_id
    group by s.id;
end $function$;
revoke all on function public.owner_story_views(bigint) from public, anon;
grant execute on function public.owner_story_views(bigint) to authenticated;

-- Comprobación: todo debe salir true.
select
  pg_get_functiondef('public.admin_people_by_day(date, date, text)'::regprocedure) like '%s2 as%' as personas,
  pg_get_constraintdef((select oid from pg_constraint where conname = 'profiles_gender_check')) like '%Prefiero no decirlo%' as genero,
  exists (select 1 from pg_proc where proname = 'username_available') as nombre_libre,
  pg_get_functiondef('public.analytics_guard()'::regprocedure) like '%''story_view''%' as analitica,
  exists (select 1 from pg_proc where proname = 'owner_story_views') as historias_vistas;
