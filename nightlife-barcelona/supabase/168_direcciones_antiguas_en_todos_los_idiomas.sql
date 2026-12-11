-- =====================================================================================
-- Noctua · Direcciones antiguas de fichas renombradas (también en inglés, alemán, francés e italiano) · 11/12/2026
-- Ejecutar entero en Supabase › SQL Editor (después del 167). Se puede repetir sin problema.
--
-- Search Console (Páginas › «No se ha encontrado (404)» y Rendimiento de los últimos 7 días) todavía tenía direcciones de
-- fichas que cambiaron de nombre o eran copias repetidas que se borraron. Con esto, cada una lleva (301) a su ficha actual:
--
--   · Nuevas (daban 404 y seguían saliendo en Google esta semana):
--       l-oncle-jack-music-cocktail-bar-2       → l-oncle-jack-music-cocktail-bar
--       club-sauvage-live-music-club-sessions   → club-sauvage
--       shenanigans-irish-pub                   → shenanigans-pub
--       salamandra-1                            → sala-salamandra   (Av. del Carrilet, 235)
--   · Ya redirigían, pero solo en castellano (next.config.ts). Al pasarlas aquí, /en/clubs/…, /de/…, /fr/… e /it/… también:
--       almayerbar, collage-cocktail-bar, discoteca-capitolio, jamboree-jazz-dance-club, juanchito,
--       shisha-lounge-dejavu-esplugues, two-schmucks-2
--
-- Los locales que quitaste o borraste NO están aquí a propósito: siguen dando 404, que es lo correcto, y se han pedido
-- retirar de Google en Search Console › Retirada de URLs.
-- No cambia ningún nombre ni ninguna dirección actual.
-- =====================================================================================

with m(new_slug, old_slug) as (
  values
    ('l-oncle-jack-music-cocktail-bar', 'l-oncle-jack-music-cocktail-bar-2'),
    ('club-sauvage', 'club-sauvage-live-music-club-sessions'),
    ('shenanigans-pub', 'shenanigans-irish-pub'),
    ('sala-salamandra', 'salamandra-1'),
    ('almayer-cocktail-bar', 'almayerbar'),
    ('collage-art-cocktail-social-club', 'collage-cocktail-bar'),
    ('capitolio', 'discoteca-capitolio'),
    ('jamboree-dance-club', 'jamboree-jazz-dance-club'),
    ('discoteca-juanchito', 'juanchito'),
    ('shisha-lounge-dejavu', 'shisha-lounge-dejavu-esplugues'),
    ('two-schmucks', 'two-schmucks-2')
)
update public.clubs c
set old_slugs = array(
  select distinct x
  from unnest(coalesce(c.old_slugs, '{}'::text[]) || (select array_agg(m.old_slug) from m where m.new_slug = c.slug)) as x
  where x is not null and x <> c.slug
)
where c.slug in (select new_slug from m)
  -- una dirección antigua nunca puede ser la dirección actual de otra ficha
  and not exists (select 1 from public.clubs o join m on m.new_slug = c.slug where o.slug = m.old_slug);

-- Comprobación: 11 filas, cada una con su dirección antigua en old_slugs.
select slug, name, old_slugs
from public.clubs
where slug in ('l-oncle-jack-music-cocktail-bar','club-sauvage','shenanigans-pub','sala-salamandra','almayer-cocktail-bar',
  'collage-art-cocktail-social-club','capitolio','jamboree-dance-club','discoteca-juanchito','shisha-lounge-dejavu','two-schmucks')
order by slug;
