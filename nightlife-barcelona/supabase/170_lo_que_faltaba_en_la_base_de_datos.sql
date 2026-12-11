-- =====================================================================================
-- Noctua · Cosas que faltaban en la base de datos · 11/12/2026
-- Ejecutar entero en Supabase › SQL Editor (después del 169). Se puede repetir sin problema.
--
-- Comparando cada archivo de supabase/ con lo que hay de verdad en la base de datos, salieron cuatro que nunca
-- se llegaron a ejecutar, y un fallo de la analítica. Lo que fallaba en la web por eso:
--
--   1) «Tus gustos» (Perfil › Cuenta) no se guardaba: faltaba profiles.tastes (era el 159). La portada pedía
--      tus gustos y Supabase respondía con error en cada visita.
--   2) El borrado de mensajes de contacto de más de 12 meses (lo que promete la Privacidad) fallaba cada lunes:
--      faltaba la función (era el 58).
--   3) El botón «X» de las redes del local no se podía rellenar: faltaba clubs.twitter (era el 145).
--   4) El resumen diario de avisos por email necesitaba admin_notifications.emailed_at (parte del 46). Solo la
--      columna: el envío por email sigue apagado hasta que configures Resend en Vercel.
--   5) La analítica tiraba sin avisar los clics en «X», en «Añadir al calendario» de los eventos y (nuevo) en el
--      botón «Correo» de la ficha, porque no estaban en la lista de tipos permitidos. Ahora sí se guardan.
-- =====================================================================================

-- 1) Gustos del perfil (159)
alter table public.profiles add column if not exists tastes jsonb not null default '{}'::jsonb;
alter table public.profiles drop constraint if exists profiles_tastes_check;
alter table public.profiles add constraint profiles_tastes_check
  check (jsonb_typeof(tastes) = 'object' and length(tastes::text) <= 2000);

-- 2) Borrado de mensajes de contacto de más de 12 meses (58)
create or replace function public.purge_old_contact_messages(p_months int default 12)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  delete from public.contact_messages
  where created_at < now() - make_interval(months => greatest(p_months, 12));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_old_contact_messages(int) from public, anon, authenticated;
grant execute on function public.purge_old_contact_messages(int) to service_role;

-- 3) X (antes Twitter) en las redes del local (145)
alter table public.clubs add column if not exists twitter text;
alter table public.clubs drop constraint if exists clubs_twitter_len;
alter table public.clubs add constraint clubs_twitter_len check (twitter is null or char_length(twitter) <= 200);
grant select (twitter) on public.clubs to anon, authenticated;
grant update (twitter) on public.clubs to authenticated;

-- 4) Avisos por email: solo la columna (46)
alter table public.admin_notifications add column if not exists emailed_at timestamptz;

-- 5) Tipos de evento de la analítica (copia del 128 con los tres nuevos)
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
    'x_click', 'calendar_click', 'email_click'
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

-- Comprobación: todo debe salir true.
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'tastes') as gustos,
  exists (select 1 from pg_proc where proname = 'purge_old_contact_messages') as borrado_contacto,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'clubs' and column_name = 'twitter') as red_x,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'admin_notifications' and column_name = 'emailed_at') as avisos_email,
  pg_get_functiondef('public.analytics_guard()'::regprocedure) like '%''calendar_click''%' as analitica;
