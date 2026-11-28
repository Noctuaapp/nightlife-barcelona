-- =====================================================================================
-- Noctua · Código Noctua (promos exclusivas por local) · 28/11/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- Qué es: una promo que un local da SOLO a la gente de Noctua (p. ej. «Chupito gratis con tu entrada», código NOCTUA). Es lo que
-- se le pide al local a cambio de entrar como «local fundador» y lo que permite medir cuánta gente llega gracias a Noctua.
--
--   · public.club_promos: la promo de cada local (título, condiciones, código, activa, hasta qué día).
--     Todo el mundo ve el título y las condiciones; el CÓDIGO no se puede leer directamente: solo se obtiene con
--     reveal_promo(), que exige tener cuenta y deja apuntado que se ha visto. Así el código sirve para conseguir registros
--     y cada vista y cada canje cuenta.
--   · public.promo_events: cada vez que alguien ve el código («view») o el personal lo marca como usado («redeem»).
--     Nadie lo lee directamente; los números salen con promo_stats() (admin y dueño del local).
--   · Crear y editar promos: el admin o el dueño vinculado de ese local (igual que el resto de su ficha).
-- =====================================================================================

create table if not exists public.club_promos (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  details text check (details is null or char_length(details) <= 300),
  code text not null check (code ~ '^[A-Z0-9-]{3,20}$'),
  active boolean not null default true,
  ends_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists club_promos_club_idx on public.club_promos (club_id) where active;

alter table public.club_promos enable row level security;

drop policy if exists "Promos activas para todos" on public.club_promos;
create policy "Promos activas para todos" on public.club_promos for select
  using (
    (active and (ends_on is null or ends_on >= (now() at time zone 'Europe/Madrid')::date))
    or public.is_noctua_admin()
    or public.noctua_owns_club(club_id)
  );

drop policy if exists "Promos: crea admin o dueño" on public.club_promos;
create policy "Promos: crea admin o dueño" on public.club_promos for insert
  with check (public.is_noctua_admin() or public.noctua_owns_club(club_id));

drop policy if exists "Promos: edita admin o dueño" on public.club_promos;
create policy "Promos: edita admin o dueño" on public.club_promos for update
  using (public.is_noctua_admin() or public.noctua_owns_club(club_id))
  with check (public.is_noctua_admin() or public.noctua_owns_club(club_id));

drop policy if exists "Promos: borra admin o dueño" on public.club_promos;
create policy "Promos: borra admin o dueño" on public.club_promos for delete
  using (public.is_noctua_admin() or public.noctua_owns_club(club_id));

-- El código no se lee directamente (ni con cuenta): se pide con reveal_promo() o, el admin y el dueño, con promo_codes_for_club().
revoke all on public.club_promos from anon, authenticated;
grant select (id, club_id, title, details, active, ends_on, created_at) on public.club_promos to anon, authenticated;
grant insert (club_id, title, details, code, active, ends_on) on public.club_promos to authenticated;
grant update (title, details, code, active, ends_on, updated_at) on public.club_promos to authenticated;
grant delete on public.club_promos to authenticated;

create table if not exists public.promo_events (
  id bigint generated always as identity primary key,
  promo_id bigint not null references public.club_promos(id) on delete cascade,
  club_id bigint not null,
  kind text not null check (kind in ('view', 'redeem')),
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists promo_events_club_idx on public.promo_events (club_id, created_at);
create index if not exists promo_events_user_idx on public.promo_events (promo_id, user_id, kind, created_at);
alter table public.promo_events enable row level security;
revoke all on public.promo_events from anon, authenticated;

-- Promo vigente (activa y sin caducar).
create or replace function public.noctua_promo_live(p_promo bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.club_promos
    where id = p_promo and active and (ends_on is null or ends_on >= (now() at time zone 'Europe/Madrid')::date)
  )
$$;

-- Ver el código (con cuenta). Apunta una vista por persona y promo cada 12 h. Devuelve también si ya lo usó en las últimas 12 h.
create or replace function public.reveal_promo(p_promo bigint)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  p public.club_promos%rowtype;
  last_redeem timestamptz;
begin
  if uid is null then
    raise exception 'login';
  end if;
  if not public.noctua_promo_live(p_promo) then
    raise exception 'no_disponible';
  end if;
  select * into p from public.club_promos where id = p_promo;
  if not exists (
    select 1 from public.promo_events
    where promo_id = p_promo and user_id = uid and kind = 'view' and created_at > now() - interval '12 hours'
  ) then
    insert into public.promo_events (promo_id, club_id, kind, user_id) values (p_promo, p.club_id, 'view', uid);
  end if;
  select max(created_at) into last_redeem from public.promo_events
  where promo_id = p_promo and user_id = uid and kind = 'redeem' and created_at > now() - interval '12 hours';
  return jsonb_build_object('code', p.code, 'redeemed_at', last_redeem);
end $$;

-- Marcar como usado (lo pulsa el personal en el móvil de la persona). Una vez por persona y promo cada 12 h.
create or replace function public.redeem_promo(p_promo bigint)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  cid bigint;
  last_redeem timestamptz;
begin
  if uid is null then
    raise exception 'login';
  end if;
  if not public.noctua_promo_live(p_promo) then
    raise exception 'no_disponible';
  end if;
  select max(created_at) into last_redeem from public.promo_events
  where promo_id = p_promo and user_id = uid and kind = 'redeem' and created_at > now() - interval '12 hours';
  if last_redeem is not null then
    return jsonb_build_object('ok', false, 'redeemed_at', last_redeem);
  end if;
  select club_id into cid from public.club_promos where id = p_promo;
  insert into public.promo_events (promo_id, club_id, kind, user_id) values (p_promo, cid, 'redeem', uid)
  returning created_at into last_redeem;
  return jsonb_build_object('ok', true, 'redeemed_at', last_redeem);
end $$;

-- Las promos de un local con su código (para el editor de la ficha): admin o dueño.
create or replace function public.promo_codes_for_club(p_club bigint)
returns setof public.club_promos language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_noctua_admin() or public.noctua_owns_club(p_club)) then
    raise exception 'sin permiso';
  end if;
  return query select * from public.club_promos where club_id = p_club order by created_at desc;
end $$;

-- Números del código Noctua de un local en los últimos días: personas que lo vieron y canjes. Admin o dueño.
create or replace function public.promo_stats(p_club bigint, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  t_from timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
begin
  if not (public.is_noctua_admin() or public.noctua_owns_club(p_club)) then
    raise exception 'sin permiso';
  end if;
  return jsonb_build_object(
    'has_promo', exists (select 1 from public.club_promos where club_id = p_club),
    'viewers', (select count(distinct user_id) from public.promo_events where club_id = p_club and kind = 'view' and created_at >= t_from),
    'redeems', (select count(*) from public.promo_events where club_id = p_club and kind = 'redeem' and created_at >= t_from)
  );
end $$;

revoke all on function public.noctua_promo_live(bigint) from public;
revoke all on function public.reveal_promo(bigint) from public;
revoke all on function public.redeem_promo(bigint) from public;
revoke all on function public.promo_codes_for_club(bigint) from public;
revoke all on function public.promo_stats(bigint, int) from public;
grant execute on function public.reveal_promo(bigint) to authenticated;
grant execute on function public.redeem_promo(bigint) to authenticated;
grant execute on function public.promo_codes_for_club(bigint) to authenticated;
grant execute on function public.promo_stats(bigint, int) to authenticated;
