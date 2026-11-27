-- =====================================================================================
-- Noctua · Direcciones antiguas de fichas que daban «página no encontrada» · 27/11/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- Cruzando las visitas de los últimos 140 días con las fichas actuales salen direcciones que la gente (y Google) todavía usa y
-- que ahora dan error 404, porque la ficha cambió de nombre o era una copia repetida que se borró. La peor: la de Charlie
-- Privée que tenía Google (/clubs/club-swinger-charlie-privee, 44 visitantes), que no estaba entre las guardadas.
-- Esto añade cada dirección antigua a la lista old_slugs de su ficha actual: la web ya redirige (301) de una a otra
-- (src/lib/slugLookup.ts, SQL 131). No cambia ningún nombre ni ninguna dirección actual.
--
-- Fuera a propósito (sin ficha actual que sea claramente la misma; seguirán dando 404, que es lo correcto si cerraron):
-- elephant-club, koitton-club, zahara-cocktail-club, bodegon-club, eiffel-lounge, bonker, disco-bar-joes, los-panda-lounge,
-- casavin-palace, club-soda, jazz-petit, twenty-two, the-george-payne-irish-pub.
-- =====================================================================================

with m(new_slug, old_slug) as (
  values
    ('tres-rombos', 'club-swinger-charlie-privee'),
    ('discoteca-juanchito', 'juanchito-bcn'),
    ('caribe-caliente', 'caribe-caliente-barcelona'),
    ('uhomo-barcelona-swinger-club', 'uhomo-barcelona-swinger-club-2'),
    ('new-hemisferium-sant-boi', 'hemisferium-cocktails-drinks'),
    ('disco-karaoke-nick', 'karaoke-nick'),
    ('night-day-bcn', 'night-day-bcn-2'),
    ('cocteleria-la-clave-black-and-white', 'bar-la-clave'),
    ('sala-river', 'sala-river-2'),
    ('casa-astor', 'casa-astor-2'),
    ('shisha-lounge-dejavu', 'shisha-lounge-dejavu-2'),
    ('razzmatazz', 'sala-razzmatazz'),
    ('lennon-s-club', 'lennon-s-club-2'),
    ('madame-george-lounge-bar', 'madame-george-lounge-bar-2'),
    ('network-music-bar', 'network-music-bar-2'),
    ('on-the-vas', 'on-the-vas-2'),
    ('dow-jones-bar-diagonal', 'dow-jones-bar')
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

-- Comprobación: 17 filas, cada una con su dirección antigua en old_slugs (si alguna antigua sigue siendo la dirección de
-- otra ficha, oculta por ejemplo, se deja fuera para no pisarla).
select slug, name, old_slugs
from public.clubs
where slug in ('tres-rombos','discoteca-juanchito','caribe-caliente','uhomo-barcelona-swinger-club','new-hemisferium-sant-boi',
  'disco-karaoke-nick','night-day-bcn','cocteleria-la-clave-black-and-white','sala-river','casa-astor','shisha-lounge-dejavu',
  'razzmatazz','lennon-s-club','madame-george-lounge-bar','network-music-bar','on-the-vas','dow-jones-bar-diagonal')
order by slug;
