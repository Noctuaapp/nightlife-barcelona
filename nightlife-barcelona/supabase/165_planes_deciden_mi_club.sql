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
--   · noctua_plans.is_default: el plan de quien no tiene plan, o lo tiene caducado o sin pagar (el «Gratis»). Solo uno.
--
-- Qué plan tiene un club hoy: el de su fila en venue_subscriptions si ya ha empezado, no ha terminado y, si es de pago
-- (precio pactado o del plan mayor que 0), está pagado hasta hoy o después. Si no, el plan por defecto. Si aún no hay
-- plan por defecto, no se limita nada (es lo que pasa hoy: ningún dueño pierde nada hasta que lo configures).
--
-- Al pasar a un plan que no incluye algo no se borra nada: lo ya publicado se queda, pero el dueño no puede crear ni
-- cambiar esa parte (sí borrarla o apagarla). El admin puede siempre con todo.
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
     and (coalesce(s.price_month, p.price_month, 0) = 0 or s.paid_until >= d)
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

select 'El plan de cada local ya decide qué puede hacer en Mi club' as resultado;
