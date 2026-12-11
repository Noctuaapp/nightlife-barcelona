-- =====================================================================================
-- Noctua · Avisos de seguridad y rendimiento de Supabase · 11/12/2026
-- Ejecutar entero en Supabase › SQL Editor (después del 168). Se puede repetir sin problema.
--
-- Supabase › Advisors daba 0 errores, pero sí avisos. Esto arregla los que tienen arreglo seguro y no cambia
-- quién puede ver o hacer qué:
--
--   1) 15 funciones sin «search_path» fijo (aviso de seguridad «Function Search Path Mutable»). Se les fija
--      public, extensions, que es donde ya buscaban.
--   2) 91 reglas de acceso (RLS) que calculaban auth.uid() / auth.jwt() / auth.email() una vez POR FILA
--      (aviso de rendimiento «Auth RLS Initialization Plan»). Ahora se calcula una sola vez por consulta,
--      escribiéndolo como (select auth.uid()). La regla dice exactamente lo mismo: solo va más rápido,
--      sobre todo en tablas grandes como la analítica.
--   3) Un índice repetido en la analítica (analytics_created_idx era igual que analytics_created_at_idx):
--      cada visita escribía dos veces el mismo índice.
--
-- Lo que se queda como está, a propósito:
--   · «Public/Signed-in can execute SECURITY DEFINER function»: revisadas una a una. Las que escriben datos
--     comprueban por dentro quién llama (admin, dueño, código de puerta), salvo el contador del local del día
--     y votar/apuntarse a un plan compartido, que son públicas por diseño (se usan con el enlace del plan).
--   · «Leaked password protection»: es un ajuste de Auth del plan Pro de Supabase; con el plan gratis no se
--     puede activar.
-- =====================================================================================

-- 1) search_path fijo
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.proconfig is null
      and p.proname = any (array[
        'analytics_clean_return_id','analytics_of_city','cap_profile_xp','clubs_remember_old_slug',
        'essential_suggestions_before_insert','is_madrid_place','item_city','item_in_city','local_del_dia_before',
        'noctua_make_slug','noctua_norm_venue_name','noctua_plan_guard_clubs','owner_messages_before_update',
        'protect_club_columns','protect_event_columns'])
  loop
    execute format('alter function %s set search_path = public, extensions', f.sig);
  end loop;
end $$;

-- 2) auth.uid() y compañía, una vez por consulta
do $$
declare r record; q text; c text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') ~ '(?<!SELECT )auth\.(uid|jwt|email|role)\(\)'
        or coalesce(with_check, '') ~ '(?<!SELECT )auth\.(uid|jwt|email|role)\(\)')
  loop
    q := r.qual; c := r.with_check;
    if q is not null then q := regexp_replace(q, '(?<!SELECT )auth\.(uid|jwt|email|role)\(\)', '(select auth.\1())', 'g'); end if;
    if c is not null then c := regexp_replace(c, '(?<!SELECT )auth\.(uid|jwt|email|role)\(\)', '(select auth.\1())', 'g'); end if;
    execute format('alter policy %I on %I.%I %s %s', r.policyname, r.schemaname, r.tablename,
      case when q is not null then 'using (' || q || ')' else '' end,
      case when c is not null then 'with check (' || c || ')' else '' end);
  end loop;
end $$;

-- 3) índice repetido
drop index if exists public.analytics_created_idx;

-- Comprobación: las tres cifras deben salir a 0.
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.proconfig is null
      and p.proname in ('analytics_clean_return_id','analytics_of_city','cap_profile_xp','clubs_remember_old_slug',
        'essential_suggestions_before_insert','is_madrid_place','item_city','item_in_city','local_del_dia_before',
        'noctua_make_slug','noctua_norm_venue_name','noctua_plan_guard_clubs','owner_messages_before_update',
        'protect_club_columns','protect_event_columns')) as funciones_sin_search_path,
  (select count(*) from pg_policies where schemaname = 'public'
    and (coalesce(qual, '') ~ '(?<!SELECT )auth\.(uid|jwt|email|role)\(\)'
      or coalesce(with_check, '') ~ '(?<!SELECT )auth\.(uid|jwt|email|role)\(\)')) as reglas_por_fila,
  (select count(*) from pg_indexes where schemaname = 'public' and indexname = 'analytics_created_idx') as indice_repetido;
