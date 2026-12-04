-- 155 · Admin: dueños vinculados y personas con la app instalada (04/12/2026)
--
-- Solo lee datos; no cambia nada de las fichas. Lo usan dos sitios del admin:
--
--   · Admin › Dueños vinculados (admin_owner_activity): cada club con dueño vinculado, el correo del dueño, cuándo entró
--     por última vez, cuándo se vinculó (si consta en el registro de cambios, que empezó el 25/10/2026), cuántos cambios
--     ha hecho en 30 días y el último, sus historias, el último «tranquilo / animado / lleno» y su último mensaje.
--
--   · Admin › Resumen › Usuarios (admin_app_installs): cuántas personas tienen la app instalada. Se cuenta a quien ha
--     abierto Noctua desde el icono de la pantalla de inicio (en iPhone es la única forma de saberlo: Safari no avisa
--     al instalar). Tus propios móviles no cuentan.
--
-- Las dos funciones solo responden al admin.

-- Para contar rápido las visitas desde la app sin recorrer toda la analítica.
create index if not exists analytics_pwa_idx on public.analytics (created_at) where source = 'pwa';

create or replace function public.admin_app_installs()
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v jsonb;
begin
  if not public.is_noctua_admin() then
    raise exception 'Solo el admin';
  end if;

  with mine as (
    -- Tus dispositivos: los visitantes que alguna vez han tenido tu sesión iniciada.
    select distinct coalesce(a.visitor_id, a.session_id::text) as who
    from public.analytics a
    where a.user_id = auth.uid()
  ),
  app as (
    select coalesce(a.visitor_id, a.session_id::text) as who, a.created_at
    from public.analytics a
    where a.source = 'pwa'
  ),
  app_people as (
    select who, min(created_at) as first_at, max(created_at) as last_at
    from app
    where who is not null and who not in (select who from mine where who is not null)
    group by who
  )
  select jsonb_build_object(
    'people', (select count(*) from app_people),
    'active_7d', (select count(*) from app_people where last_at >= now() - interval '7 days'),
    'active_30d', (select count(*) from app_people where last_at >= now() - interval '30 days'),
    'new_7d', (select count(*) from app_people where first_at >= now() - interval '7 days'),
    'confirmed', (
      select count(distinct coalesce(a.visitor_id, a.session_id::text))
      from public.analytics a
      where a.event_type = 'app_installed'
        and coalesce(a.visitor_id, a.session_id::text) not in (select who from mine where who is not null)
    ),
    'since', (select min(first_at) from app_people)
  ) into v;

  return v;
end $$;

revoke all on function public.admin_app_installs() from public, anon;
grant execute on function public.admin_app_installs() to authenticated;

drop function if exists public.admin_owner_activity();
create or replace function public.admin_owner_activity()
returns table (
  club_id bigint,
  club_name text,
  slug text,
  city text,
  hidden boolean,
  owner_user_id uuid,
  owner_email text,
  owner_last_sign_in timestamptz,
  linked_at timestamptz,
  last_edit_at timestamptz,
  edits_30d integer,
  last_story_at timestamptz,
  stories_30d integer,
  live_status_at timestamptz,
  last_message_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not public.is_noctua_admin() then
    raise exception 'Solo el admin';
  end if;

  return query
  select
    c.id::bigint,
    c.name::text,
    c.slug::text,
    c.city::text,
    coalesce(c.hidden, false),
    c.owner_user_id,
    u.email::text,
    u.last_sign_in_at,
    (
      select min(l.at) from public.admin_audit_log l
      where l.table_name = 'clubs' and l.row_id = c.id::text
        and l.changes ? 'owner_user_id'
        and coalesce(l.changes -> 'owner_user_id' ->> 'despues', l.changes ->> 'owner_user_id') = c.owner_user_id::text
    ),
    -- Cambios del dueño en cualquier parte de lo suyo (ficha, programación, promos…).
    (select max(l.at) from public.admin_audit_log l where l.user_id = c.owner_user_id),
    (select count(*)::int from public.admin_audit_log l where l.user_id = c.owner_user_id and l.at >= now() - interval '30 days'),
    (select max(s.created_at) from public.club_stories s where s.club_id = c.id),
    (select count(*)::int from public.club_stories s where s.club_id = c.id and s.created_at >= now() - interval '30 days'),
    c.live_status_updated_at,
    (select max(m.created_at) from public.owner_messages m where m.owner_user_id = c.owner_user_id and m.sender = 'owner')
  from public.clubs c
  left join auth.users u on u.id = c.owner_user_id
  where c.owner_user_id is not null
  order by c.name;
end $$;

revoke all on function public.admin_owner_activity() from public, anon;
grant execute on function public.admin_owner_activity() to authenticated;

select 'Dueños vinculados y app instalada listos' as resultado;
