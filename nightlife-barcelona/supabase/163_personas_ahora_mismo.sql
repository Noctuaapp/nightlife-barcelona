-- 163 · Admin: cuánta gente hay ahora mismo en la web (05/12/2026). Solo lee.
--
-- Para el recuadro «Ahora mismo» de Admin › Resumen: personas distintas que han hecho algo en Noctua en los últimos
-- 5 minutos (y en los últimos 30), cuántas con la sesión iniciada, cuántas desde la app instalada, qué páginas están
-- mirando y de qué país. Cuentas tú también si tienes la web abierta. Solo responde al admin.

-- Para que mirar los últimos minutos sea instantáneo aunque la analítica crezca.
create index if not exists analytics_created_at_idx on public.analytics (created_at desc);

create or replace function public.admin_live_now()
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

  with r as (
    select coalesce(a.visitor_id, a.session_id::text) as who, a.user_id, a.source::text as source,
           split_part(coalesce(a.path::text, ''), '?', 1) as path, a.created_at,
           nullif(upper(trim(coalesce(a.country::text, ''))), '') as country
    from public.analytics a
    where a.created_at >= now() - interval '30 minutes'
  ),
  r5 as (select * from r where created_at >= now() - interval '5 minutes')
  select jsonb_build_object(
    'at', now(),
    'now', (select count(distinct who) from r5),
    'with_account', (select count(distinct user_id) from r5),
    'from_app', (select count(distinct who) from r5 where source = 'pwa'),
    'last_30m', (select count(distinct who) from r),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('path', path, 'people', n) order by n desc)
                       from (select path, count(distinct who) as n from r5 where path <> '' group by path order by count(distinct who) desc limit 6) p), '[]'::jsonb),
    'countries', coalesce((select jsonb_agg(jsonb_build_object('country', country, 'people', n) order by n desc)
                           from (select country, count(distinct who) as n from r5 where country is not null group by country order by count(distinct who) desc limit 5) c), '[]'::jsonb)
  ) into v;

  return v;
end $$;

revoke all on function public.admin_live_now() from public, anon;
grant execute on function public.admin_live_now() to authenticated;

select 'Personas ahora mismo: listo' as resultado;
