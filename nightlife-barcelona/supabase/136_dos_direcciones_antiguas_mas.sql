-- =====================================================================================
-- Noctua · Dos direcciones antiguas más (27/11/2026). Ejecutar entero en Supabase › SQL Editor. Se puede repetir.
-- Repasando la lista del 135, dos de las «sin ficha» sí la tienen con otro nombre: Disco Bar Joe's y The George Payne.
-- =====================================================================================

with m(new_slug, old_slug) as (
  values
    ('disco-bar-joe-s', 'disco-bar-joes'),
    ('the-george-payne', 'the-george-payne-irish-pub')
)
update public.clubs c
set old_slugs = array(
  select distinct x
  from unnest(coalesce(c.old_slugs, '{}'::text[]) || (select array_agg(m.old_slug) from m where m.new_slug = c.slug)) as x
  where x is not null and x <> c.slug
)
where c.slug in (select new_slug from m)
  and not exists (select 1 from public.clubs o join m on m.new_slug = c.slug where o.slug = m.old_slug);

-- Comprobación: 2 filas, cada una con su dirección antigua.
select slug, name, old_slugs from public.clubs where slug in ('disco-bar-joe-s', 'the-george-payne') order by slug;
