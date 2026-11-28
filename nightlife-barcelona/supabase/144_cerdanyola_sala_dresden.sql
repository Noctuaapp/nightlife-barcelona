-- =====================================================================================
-- Noctua · Cerdanyola del Vallès: Sala Dresden y The 1916 Irish Pub · 28/11/2026
-- Ejecutar entero en Supabase › SQL Editor DESPUÉS de 28_locales_repetidos.sql (usa su función de nombre limpio). Se puede
-- repetir sin problema: un local que ya esté (mismo nombre sin tildes ni «sala/bar/club…», mismo slug o alguno de sus otros
-- nombres) NO se vuelve a crear, y la tabla del final dice cuál se añadió y cuál ya estaba.
--
-- Cerdanyola del Vallès es desde hoy una zona más del área de Barcelona en la web (lib/zones.ts, página /zona/cerdanyola).
-- Los locales van con city = 'Barcelona' (como los de L'Hospitalet o Badalona) y el municipio en el barrio.
--
-- De dónde sale cada dato (consultado el 28/11/2026):
--   · Sala Dresden: Apple Maps (jueves a sábado de 23:00 a 6:00), Songkick, Xceed, Fourvenues y Tomaticket (fiestas y
--     conciertos de marzo, junio, octubre de 2026 y enero de 2027), Restaurant Guru (teléfono, Instagram @saladresden,
--     entrada de 10 a 20 €). Las fichas dan la dirección como Bosc Tancat 27 nave 48 o Bosc Tancat 48: se pone la primera
--     (la de Apple Maps). El viernes unas fichas lo dan cerrado y otras abierto; hay fiestas en viernes, así que va abierto.
--   · The 1916 Irish Pub: Minube (2026), Yelp (2026), Cerdanyola Comerç (asociación de comercios) y Outgoing (concierto de rock
--     y blues el 13/12/2025). El horario sale de una sola ficha: revísalo cuando puedas.
--
-- Revisados y NO añadidos: Mama Mandawa (cerrada definitivamente), La Sala Circus (cerró), Luckenbach (solo hay una ficha de
-- 2011) y Pubblic (las fichas recientes lo sitúan en Terrassa). Rainbow Copes, Cerveseria 134 y Sete Cel salen en directorios,
-- pero sin horario ni descripción fiables.
--
-- DESPUÉS, en Ajustes y herramientas, pasa estas tres (en este orden): «Poner coordenadas a clubs sin ubicación», «Asignar
-- ficha de Google a clubs nuevos» y «Actualizar datos de Google (clubs)».
-- =====================================================================================

with nuevos(name, address, venue_type, music, hours, description, instagram, phone, age_min, dance_floor, live_music, terrace, alias) as (
  values
  ('Sala Dresden', 'Carrer del Bosc Tancat, 27, nave 48, 08290 Cerdanyola del Vallès', 'Discoteca',
   'Comercial · Reggaeton · Drum and Bass · Techno · House', 'J-S 23:30-06:00',
   'Sala de fiestas y conciertos del polígono de Bosc Tancat, en Cerdanyola del Vallès, con sitio para unas 800 personas. Abre de jueves a sábado: los jueves, fiesta universitaria, y los fines de semana, fiestas propias y de promotoras de drum and bass, techno y house, además de noches especiales de reggaeton. También se alquila para eventos privados.',
   '@saladresden', '+34 935 94 73 88', 18, true, false, false,
   array['Dresden', 'La Dresden', 'Sala Dresden Cerdanyola', 'Dresden Cerdanyola']),

  ('The 1916 Irish Pub', 'Carrer de l''Església, 9, 08290 Cerdanyola del Vallès', 'Pub',
   'Rock · Blues · Indie', 'L/M/X 18:00-01:30, J 18:00-02:00, V/S 18:00-03:00, D 18:00-01:30',
   'Pub irlandés en el centro de Cerdanyola, con terraza, mucha variedad de cervezas y rock, blues e indie de fondo. Algunas noches hay música en directo.',
   null, '+34 936 92 78 84', null, false, true, true,
   array['1916 Irish Pub', 'Pub 1916', 'The 1916', '1916 Pub'])
),
por_anadir as (
  select n.* from nuevos n
  where not exists (
    select 1 from public.clubs c
    where c.slug = public.noctua_make_slug(n.name)
       or public.noctua_norm_venue_name(c.name) = public.noctua_norm_venue_name(n.name)
       or public.noctua_norm_venue_name(c.name) in (select public.noctua_norm_venue_name(a) from unnest(n.alias) a)
  )
),
anadidos as (
  insert into public.clubs (name, slug, address, neighborhood, city, venue_type, music, hours, description, instagram, phone,
                            age_min, dance_floor, live_music, terrace, hidden)
  select p.name, public.noctua_make_slug(p.name), p.address, 'Cerdanyola del Vallès', 'Barcelona', p.venue_type, p.music, p.hours,
         p.description, p.instagram, p.phone, p.age_min, p.dance_floor, p.live_music, p.terrace, false
  from por_anadir p
  returning id, name
)
select n.name as local,
       case when a.id is not null then 'AÑADIDO' else 'YA ESTABA' end as resultado,
       case when a.id is not null then 'visible' else 'ya existe como «' || ex.name || '»' end as detalle,
       coalesce(a.id, ex.id) as id
from nuevos n
left join anadidos a on a.name = n.name
left join lateral (
  select c.id, c.name from public.clubs c
  where a.id is null
    and (c.slug = public.noctua_make_slug(n.name)
         or public.noctua_norm_venue_name(c.name) = public.noctua_norm_venue_name(n.name)
         or public.noctua_norm_venue_name(c.name) in (select public.noctua_norm_venue_name(x) from unnest(n.alias) x))
  limit 1
) ex on true
order by n.name;
