-- 165 · El plan del local decide qué puede hacer en «Mi club» (07/12/2026)
--
-- «Poder seleccionar un plan a la hora de vincular un club, y que esa selección repercuta en lo que puede hacer o no en la
-- edición de ese club.» Hasta ahora los planes (supabase/152) solo servían para llevar las cuentas: cualquier dueño
-- vinculado podía usarlo todo.
--
--   · noctua_plans.features: las casillas de cada plan (qué partes de «Mi club» incluye). Se marcan en Admin › Planes.
--     historias (stories), promo flash (flash_promo), estado de la cola (live_status), código Noctua (promo_code),
--     Lista Noctua (guest_list), agenda de noches (nights), precios (price_list), preguntas frecuentes (faq) y responder
--     opiniones (review_replies). Editar la ficha básica (horario, música, precio, fotos de portada, redes…), los avisos,
--     la pegatina y los mensajes con Noctua van siempre incluidos.
--   · noctua_plans.max_photos: cuántas fotos puede tener la galería (aparte de la portada). Vacío = sin límite.
--   · noctua_plans.is_default: el plan de quien no tiene plan o lo tiene terminado (el «Gratis»). Solo uno.
--
-- Qué plan tiene un club hoy: el de su fila en venue_subscriptions si ya ha empezado y no ha terminado («desde» y
-- «hasta»). Es una suscripción mensual: mientras paga, sigue; para darle de baja se pone la fecha de «hasta» (08/12/2026:
-- «el "pagado hasta" no tiene sentido si es suscripción mensual»; la columna paid_until se queda pero ya no cuenta).
-- Si no tiene plan en vigor, el plan por defecto. Si no hay plan por defecto, no se limita nada.
--
-- Si se le acaba el plan, se le quita el beneficio (08/12/2026): lo que su plan ya no incluye deja de verse en la web
-- (código Noctua, Lista Noctua, historias, respuestas a opiniones; en la ficha, los precios, las preguntas, la promo flash
-- y las fotos de más). No se borra nada: si vuelve a tener el plan, reaparece. Esto solo afecta a locales con dueño
-- vinculado: lo que Noctua pone en los locales sin dueño se ve siempre. El dueño no puede crear ni cambiar esas partes
-- (sí borrarlas o apagarlas). El admin puede siempre con todo.
--
-- Al final se crean los planes de /para-locales (Gratis, Pro, Destacado y Socio) si aún no existen. Sus casillas se
-- cambian luego en Admin › Planes.
--
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.

alter table public.noctua_plans add column if not exists features text[] not null default '{}';
alter table public.noctua_plans add column if not exists max_photos int;
alter table public.noctua_plans add column if not exists is_default boolean not null default false;

alter table public.noctua_plans drop constraint if exists noctua_plans_max_photos_check;
alter table public.noctua_plans add constraint noctua_plans_max_photos_check check (max_photos is null or max_photos between 0 and 200);

create unique index if not exists noctua_plans_one_default on public.noctua_plans (is_default) where is_default;

-- ── Qué plan tiene hoy un club (id del plan; null = no hay planes configurados) ──
create or replace function public.club_plan_id(p_club bigint)
returns bigint language plpgsql stable security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Europe/Madrid')::date;
  v bigint;
begin
  select p.id into v
    from public.venue_subscriptions s
    join public.noctua_plans p on p.id = s.plan_id
   where s.club_id = p_club
     and s.starts_on <= d
     and (s.ends_on is null or s.ends_on >= d)
   limit 1;
  if v is null then
    select id into v from public.noctua_plans where is_default limit 1;
  end if;
  return v;
end $$;

-- ¿Incluye el plan de hoy de este club esta parte? (true si no hay planes configurados)
create or replace function public.club_plan_has(p_club bigint, p_feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p_feature = any (features) from public.noctua_plans where id = public.club_plan_id(p_club)), true)
$$;

-- Tope de fotos de la galería del plan de hoy (null = sin límite).
create or replace function public.club_plan_max_photos(p_club bigint)
returns int language sql stable security definer set search_path = public as $$
  select max_photos from public.noctua_plans where id = public.club_plan_id(p_club)
$$;

-- Para las reglas de las tablas: el admin siempre; quien no es el dueño, lo deciden las reglas de siempre; el dueño,
-- solo si su plan lo incluye.
create or replace function public.club_plan_allows(p_club bigint, p_feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_noctua_admin() or not public.noctua_owns_club(p_club) or public.club_plan_has(p_club, p_feature)
$$;

-- Para «Mi club» y la ficha: el plan del local y qué plan incluye lo que le falta (solo el dueño o el admin).
create or replace function public.my_club_plan(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  pid bigint;
  pl public.noctua_plans;
  unl jsonb;
  photos_plan text;
begin
  if not (public.is_noctua_admin() or public.noctua_owns_club(p_club)) then
    return null;
  end if;
  pid := public.club_plan_id(p_club);
  if pid is null then
    return jsonb_build_object('limited', false);
  end if;
  select * into pl from public.noctua_plans where id = pid;
  select coalesce(jsonb_object_agg(f, n), '{}'::jsonb) into unl
    from (
      select distinct on (f) f, p.name as n
        from public.noctua_plans p, unnest(p.features) as f
       where p.id <> pid and not (f = any (pl.features))
       order by f, p.sort_order, coalesce(p.price_month, 0), p.id
    ) x;
  if pl.max_photos is not null then
    select name into photos_plan from public.noctua_plans
     where id <> pid and (max_photos is null or max_photos > pl.max_photos)
     order by sort_order, coalesce(price_month, 0), id
     limit 1;
  end if;
  return jsonb_build_object(
    'limited', true,
    'plan', pl.name,
    'features', to_jsonb(pl.features),
    'max_photos', pl.max_photos,
    'unlocks', unl,
    'photos_unlock', photos_plan
  );
end $$;

revoke all on function public.club_plan_id(bigint) from public, anon, authenticated;
revoke all on function public.club_plan_has(bigint, text) from public, anon;
revoke all on function public.club_plan_max_photos(bigint) from public, anon;
revoke all on function public.club_plan_allows(bigint, text) from public, anon;
revoke all on function public.my_club_plan(bigint) from public, anon;
grant execute on function public.club_plan_has(bigint, text) to authenticated;
grant execute on function public.club_plan_max_photos(bigint) to authenticated;
grant execute on function public.club_plan_allows(bigint, text) to authenticated;
grant execute on function public.my_club_plan(bigint) to authenticated;

-- ── Lo que se ve en la web: si el local tiene dueño, solo lo que incluye su plan ──
create or replace function public.club_public_has(p_club bigint, p_feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.clubs where id = p_club and owner_user_id is not null)
      or public.club_plan_has(p_club, p_feature)
$$;

-- Para la ficha (en el servidor): qué partes no se enseñan y el tope de fotos. Sin dueño o sin planes, nada oculto.
create or replace function public.club_public_limits(p_club bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  pid bigint;
  pl public.noctua_plans;
begin
  if not exists (select 1 from public.clubs where id = p_club and owner_user_id is not null) then
    return jsonb_build_object('hidden', '[]'::jsonb, 'max_photos', null);
  end if;
  pid := public.club_plan_id(p_club);
  if pid is null then
    return jsonb_build_object('hidden', '[]'::jsonb, 'max_photos', null);
  end if;
  select * into pl from public.noctua_plans where id = pid;
  return jsonb_build_object(
    'hidden', coalesce((
      select jsonb_agg(f) from unnest(array['stories', 'flash_promo', 'live_status', 'promo_code', 'guest_list', 'nights',
        'price_list', 'faq', 'review_replies']) as f
      where not (f = any (pl.features))
    ), '[]'::jsonb),
    'max_photos', pl.max_photos
  );
end $$;

revoke all on function public.club_public_has(bigint, text) from public;
revoke all on function public.club_public_limits(bigint) from public;
grant execute on function public.club_public_has(bigint, text) to anon, authenticated;
grant execute on function public.club_public_limits(bigint) to anon, authenticated;

-- Código Noctua: el público solo ve (y solo puede pedir o canjear) el de los locales cuyo plan lo incluye.
drop policy if exists "Promos activas para todos" on public.club_promos;
create policy "Promos activas para todos" on public.club_promos for select
  using (
    (active and (ends_on is null or ends_on >= (now() at time zone 'Europe/Madrid')::date) and public.club_public_has(club_id, 'promo_code'))
    or public.is_noctua_admin()
    or public.noctua_owns_club(club_id)
  );

create or replace function public.noctua_promo_live(p_promo bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.club_promos
    where id = p_promo and active and (ends_on is null or ends_on >= (now() at time zone 'Europe/Madrid')::date)
      and public.club_public_has(club_id, 'promo_code')
  )
$$;

-- Lista Noctua: igual (y no se puede apuntar nadie).
drop policy if exists "Listas activas para todos" on public.guest_list_settings;
create policy "Listas activas para todos" on public.guest_list_settings for select
  using ((active and public.club_public_has(club_id, 'guest_list')) or public.is_noctua_admin() or public.noctua_owns_club(club_id));

-- guest_list_tonight() y join_guest_list() leen la lista directamente: se les añade la misma condición sobre la versión
-- que haya ahora en la base de datos (sin reescribirlas enteras).
do $$
declare
  fn text;
  def text;
begin
  foreach fn in array array['public.guest_list_tonight(bigint)', 'public.join_guest_list(bigint,text,integer)'] loop
    if to_regprocedure(fn) is null then
      raise notice 'No existe %, se salta', fn;
      continue;
    end if;
    def := pg_get_functiondef(fn::regprocedure);
    if position('club_public_has' in def) > 0 then
      continue;
    end if;
    if position('where club_id = p_club and active;' in def) = 0 then
      raise notice 'No se ha podido añadir el plan a %: revisa la función', fn;
      continue;
    end if;
    execute replace(def, 'where club_id = p_club and active;', 'where club_id = p_club and active and public.club_public_has(p_club, ''guest_list'');');
  end loop;
end $$;

-- Historias
drop policy if exists "Historias activas para todos" on public.club_stories;
create policy "Historias activas para todos" on public.club_stories for select
  using ((expires_at > now() and public.club_public_has(club_id, 'stories')) or public.is_noctua_admin() or public.noctua_owns_club(club_id));

-- Respuestas a opiniones (el dueño ve siempre las suyas)
drop policy if exists "Respuestas: leer" on public.venue_review_replies;
create policy "Respuestas: leer" on public.venue_review_replies
  for select to anon, authenticated
  using (
    (hidden = false and (venue_type <> 'club' or public.club_public_has(venue_id, 'review_replies')))
    or public.is_noctua_admin()
    or public.noctua_owns_venue(venue_type, venue_id)
  );

-- ── La ficha (tabla clubs): promo flash, estado de la cola, precios, preguntas y tope de fotos ──
-- Solo frena al dueño desde la web al poner o cambiar algo que su plan no incluye. Quitarlo (vaciarlo) siempre puede.
create or replace function public.noctua_plan_guard_clubs()
returns trigger language plpgsql as $$
declare
  maxp int;
  n_new int;
  n_old int;
begin
  if current_user not in ('anon', 'authenticated') or public.is_noctua_admin() or not public.noctua_owns_club(new.id) then
    return new;
  end if;

  if new.flash_promo is not null
     and (new.flash_promo is distinct from old.flash_promo or new.flash_promo_night is distinct from old.flash_promo_night)
     and not public.club_plan_has(new.id, 'flash_promo') then
    raise exception 'Tu plan no incluye la promo flash' using hint = 'plan:flash_promo';
  end if;

  if new.live_status is not null
     and (new.live_status is distinct from old.live_status or new.live_status_updated_at is distinct from old.live_status_updated_at)
     and not public.club_plan_has(new.id, 'live_status') then
    raise exception 'Tu plan no incluye el estado de la cola' using hint = 'plan:live_status';
  end if;

  if new.price_list is distinct from old.price_list
     and coalesce(jsonb_array_length(case when jsonb_typeof(new.price_list) = 'array' then new.price_list end), 0) > 0
     and not public.club_plan_has(new.id, 'price_list') then
    raise exception 'Tu plan no incluye los precios del local' using hint = 'plan:price_list';
  end if;

  if new.owner_faq is distinct from old.owner_faq
     and coalesce(jsonb_array_length(case when jsonb_typeof(new.owner_faq) = 'array' then new.owner_faq end), 0) > 0
     and not public.club_plan_has(new.id, 'faq') then
    raise exception 'Tu plan no incluye las preguntas frecuentes' using hint = 'plan:faq';
  end if;

  if new.gallery is distinct from old.gallery then
    maxp := public.club_plan_max_photos(new.id);
    if maxp is not null then
      n_new := coalesce(cardinality(new.gallery), 0);
      n_old := coalesce(cardinality(old.gallery), 0);
      if n_new > n_old and n_new > maxp then
        raise exception 'Tu plan incluye hasta % fotos en la galería', maxp using hint = 'plan:max_photos';
      end if;
    end if;
  end if;

  return new;
end $$;

drop trigger if exists noctua_plan_guard_trg on public.clubs;
create trigger noctua_plan_guard_trg
  before update on public.clubs
  for each row execute function public.noctua_plan_guard_clubs();

-- ── El resto de tablas: reglas restrictivas (se suman a las de siempre, no las sustituyen) ──
-- Historias
drop policy if exists "Plan: historias" on public.club_stories;
create policy "Plan: historias" on public.club_stories as restrictive for insert to authenticated
  with check (public.club_plan_allows(club_id, 'stories'));

-- Código Noctua: crear o cambiar, solo si el plan lo incluye; apagarlo (active = false), siempre.
drop policy if exists "Plan: código Noctua (crear)" on public.club_promos;
create policy "Plan: código Noctua (crear)" on public.club_promos as restrictive for insert to authenticated
  with check (public.club_plan_allows(club_id, 'promo_code'));
drop policy if exists "Plan: código Noctua (cambiar)" on public.club_promos;
create policy "Plan: código Noctua (cambiar)" on public.club_promos as restrictive for update to authenticated
  using (true)
  with check (public.club_plan_allows(club_id, 'promo_code') or not active);

-- Lista Noctua: igual (cerrarla, siempre).
drop policy if exists "Plan: Lista Noctua (crear)" on public.guest_list_settings;
create policy "Plan: Lista Noctua (crear)" on public.guest_list_settings as restrictive for insert to authenticated
  with check (public.club_plan_allows(club_id, 'guest_list'));
drop policy if exists "Plan: Lista Noctua (cambiar)" on public.guest_list_settings;
create policy "Plan: Lista Noctua (cambiar)" on public.guest_list_settings as restrictive for update to authenticated
  using (true)
  with check (public.club_plan_allows(club_id, 'guest_list') or not active);

-- Agenda de noches (noches sueltas y sesiones semanales)
drop policy if exists "Plan: noches (crear)" on public.club_events;
create policy "Plan: noches (crear)" on public.club_events as restrictive for insert to authenticated
  with check (public.club_plan_allows(club_id, 'nights'));
drop policy if exists "Plan: noches (cambiar)" on public.club_events;
create policy "Plan: noches (cambiar)" on public.club_events as restrictive for update to authenticated
  using (true)
  with check (public.club_plan_allows(club_id, 'nights'));

do $$
begin
  if to_regclass('public.club_sessions') is not null then
    execute 'drop policy if exists "Plan: sesiones (crear)" on public.club_sessions';
    execute 'create policy "Plan: sesiones (crear)" on public.club_sessions as restrictive for insert to authenticated with check (public.club_plan_allows(club_id, ''nights''))';
    execute 'drop policy if exists "Plan: sesiones (cambiar)" on public.club_sessions';
    execute 'create policy "Plan: sesiones (cambiar)" on public.club_sessions as restrictive for update to authenticated using (true) with check (public.club_plan_allows(club_id, ''nights''))';
  end if;
end $$;

-- Responder opiniones (solo las de clubs; las de eventos no tienen plan)
drop policy if exists "Plan: responder opiniones (crear)" on public.venue_review_replies;
create policy "Plan: responder opiniones (crear)" on public.venue_review_replies as restrictive for insert to authenticated
  with check (venue_type <> 'club' or public.club_plan_allows(venue_id, 'review_replies'));
drop policy if exists "Plan: responder opiniones (cambiar)" on public.venue_review_replies;
create policy "Plan: responder opiniones (cambiar)" on public.venue_review_replies as restrictive for update to authenticated
  using (true)
  with check (venue_type <> 'club' or public.club_plan_allows(venue_id, 'review_replies'));

-- ── Los planes de /para-locales (solo si aún no existen; luego se cambian en Admin › Planes) ──
-- Gratis lleva todo lo que hoy tiene «Mi club» (es lo que promete /para-locales) con hasta 5 fotos en la galería; los
-- de pago, sin tope de fotos. Lo demás que prometen Pro y Destacado (varios códigos, botón de reserva, destacados) no
-- depende de estas casillas.
insert into public.noctua_plans (name, price_month, description, color, sort_order, features, max_photos, is_default)
select v.name, v.price, v.descr, v.color, v.ord,
       array['stories', 'flash_promo', 'live_status', 'promo_code', 'guest_list', 'nights', 'price_list', 'faq', 'review_replies'],
       v.maxp, v.def and not exists (select 1 from public.noctua_plans where is_default)
from (values
  ('Gratis', 0::numeric, 'Ficha verificada que editas tú, código Noctua, historias, promo flash y Lista Noctua.', '#94a3b8', 0, 5, true),
  ('Pro', 24::numeric, 'Todo lo del plan Gratis, más fotos, 8 idiomas y botón de reserva. 240 € al año.', '#a08bff', 1, null::int, false),
  ('Destacado', 59::numeric, 'Todo lo de Pro, destacado por turnos en su zona, el mapa y Planifica, y 1 evento destacado y 1 publicación al mes. 590 € al año.', '#f5c542', 2, null::int, false),
  ('Socio', null::numeric, 'Sin cuota: paga por cliente (1,50 € por canje en bares, 2,50 € en discotecas), con el tope al mes que elija.', '#2dd4bf', 3, null::int, false)
) as v(name, price, descr, color, ord, maxp, def)
where not exists (select 1 from public.noctua_plans p where lower(p.name) = lower(v.name));

select 'El plan de cada local ya decide qué puede hacer en Mi club' as resultado;
