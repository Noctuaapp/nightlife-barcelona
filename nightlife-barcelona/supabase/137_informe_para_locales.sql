-- =====================================================================================
-- Noctua · Informe para locales · 27/11/2026
-- Ejecutar entero en Supabase › SQL Editor (después del 50). Se puede repetir sin problema.
--
-- Para el «Informe para el local» (Admin › Informe para locales), que es lo que se enseña o se envía
-- a un club para proponerle ser local fundador. Rehace owner_item_stats() (la última versión es la del
-- supabase/50, que ya cuenta personas distintas) con dos cambios, sin tocar quién puede verlo:
--   1. Las llamadas a un taxi desde la ficha (phone_click con category = taxi) salen aparte como
--      «taxi_call». Antes se sumaban a «phone_click» y el local habría visto más llamadas de las reales.
--   2. Solo para Noctua: personas y acciones del periodo anterior (visitors_prev, actions_prev), para
--      comparar. El dueño sigue sin ver ninguna comparación.
-- Todo son números agregados: nunca quién ha sido.
-- =====================================================================================

create or replace function public.owner_item_stats(p_type text, p_id bigint, p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  uid uuid := auth.uid();
  allowed boolean;
  n_days int := greatest(1, least(coalesce(p_days, 30), 365));
  t_to timestamptz := now();
  t_from timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
  t_prev timestamptz := now() - make_interval(days => 2 * greatest(1, least(coalesce(p_days, 30), 365)));
  nights bigint[];
  action_types text[] := array['tickets_click', 'directions_click', 'phone_click', 'website_click', 'instagram_click',
                               'tiktok_click', 'ride_click', 'share_click', 'favorite_click'];
  result jsonb;
begin
  if p_type not in ('club', 'event') then
    raise exception 'tipo no válido';
  end if;
  allowed := public.is_noctua_admin()
    or (p_type = 'club' and exists (select 1 from public.clubs where id = p_id and owner_user_id = uid))
    or (p_type = 'event' and exists (select 1 from public.events where id = p_id and owner_user_id = uid));
  if not coalesce(allowed, false) then
    raise exception 'sin permiso';
  end if;
  -- Para el dueño, solo si Noctua le ha activado las estadísticas (Admin › Usuarios). Si no, null.
  if not public.is_noctua_admin() then
    if p_type = 'club' and not exists (select 1 from public.clubs where id = p_id and coalesce(owner_stats_enabled, false)) then
      return null;
    end if;
    if p_type = 'event' and not exists (select 1 from public.events where id = p_id and coalesce(owner_stats_enabled, false)) then
      return null;
    end if;
  end if;

  if p_type = 'club' then
    select coalesce(array_agg(id), '{}') into nights from public.club_events where club_id = p_id;
  else
    nights := '{}';
  end if;

  with ev as (
    select
      case when event_type = 'phone_click' and coalesce(meta ->> 'category', '') = 'taxi' then 'taxi_call' else event_type end as event_type,
      coalesce(visitor_id, session_id::text) as pid, source, device, created_at
    from public.analytics
    where item_type = p_type and item_id::text = p_id::text and created_at >= t_from and created_at < t_to
  ),
  prev as (
    select
      case when event_type = 'phone_click' and coalesce(meta ->> 'category', '') = 'taxi' then 'taxi_call' else event_type end as event_type,
      coalesce(visitor_id, session_id::text) as pid
    from public.analytics
    where item_type = p_type and item_id::text = p_id::text and created_at >= t_prev and created_at < t_from
  )
  select jsonb_build_object(
    'days', n_days,
    'views', (select count(*) from ev where event_type = 'page_view'),
    'visitors', (select count(distinct pid) from ev where event_type = 'page_view'),
    'views_prev', (select count(*) from prev where event_type = 'page_view'),
    'visitors_prev', (select count(distinct pid) from prev where event_type = 'page_view'),
    'actions_prev', (select count(*) from prev where event_type = any (action_types)),
    'clicks', coalesce((
      select jsonb_object_agg(event_type, n) from (
        select event_type, count(*) n from ev where event_type <> 'page_view' group by event_type
      ) c
    ), '{}'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d, 'views', n) order by d) from (
        select (created_at at time zone 'Europe/Madrid')::date d, count(*) n
        from ev where event_type = 'page_view' group by 1
      ) x
    ), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('label', s, 'n', n) order by n desc) from (
        select coalesce(source, 'direct') s, count(distinct pid) n from ev where event_type = 'page_view' group by 1
      ) x
    ), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('label', dv, 'n', n) order by n desc) from (
        select coalesce(device, 'unknown') dv, count(distinct pid) n from ev where event_type = 'page_view' group by 1
      ) x
    ), '[]'::jsonb),
    'hours', coalesce((
      select jsonb_agg(jsonb_build_object('h', h, 'n', n) order by h) from (
        select extract(hour from created_at at time zone 'Europe/Madrid')::int h, count(*) n
        from ev where event_type = 'page_view' group by 1
      ) x
    ), '[]'::jsonb),
    'night_views', (
      select count(*) from public.analytics
      where item_type = 'club_event' and item_id::text = any (select unnest(nights)::text)
        and event_type = 'page_view' and created_at >= t_from and created_at < t_to
    ),
    'favorites', (select count(*) from public.favorites where item_type = p_type and item_id = p_id),
    'attendances', (
      select count(*) from public.attendances
      where item_type = p_type and item_id = p_id and night >= (t_from at time zone 'Europe/Madrid')::date
    ),
    'checkins', case when p_type = 'club' then (
      select count(*) from public.club_checkins
      where club_id = p_id and checkin_date >= (t_from at time zone 'Europe/Madrid')::date
    ) else 0 end,
    'entry_denials', (
      select count(*) from public.entry_denials
      where venue_type = p_type and venue_id = p_id and created_at >= t_from
    )
  ) into result;

  -- Lo que solo ve Noctua: comparación con el periodo anterior y avisos de "no me dejan entrar".
  if not public.is_noctua_admin() then
    result := result - 'views_prev' - 'visitors_prev' - 'actions_prev' - 'entry_denials';
  end if;
  return result;
end $$;

revoke all on function public.owner_item_stats(text, bigint, int) from public;
grant execute on function public.owner_item_stats(text, bigint, int) to authenticated;
