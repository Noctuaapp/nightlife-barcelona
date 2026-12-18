-- =====================================================================================
-- Noctua · Coordenadas de los locales de la tanda 176 · 18/12/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- Pedido: «hay 4 locales de los nuevos que no pilla sus coordenadas».
-- Pone latitud y longitud a los locales del 176 que aún no las tienen (nunca cambia unas que ya estén puestas).
-- Salen de OpenStreetMap (Nominatim, el mismo servicio que usa la herramienta del panel), buscadas a mano el 18/12/2026:
--   · Casi todos, con el portal exacto (la calle y el número).
--   · Noxe: la herramienta no encuentra «Plaça de la Rosa dels Vents, 1, planta 26 (Hotel W)»; se usa el punto del Hotel W.
--   · Nu Bcn: el portal 12 de Doctor Fleming (el edificio de la antigua Nuba).
--   · The End Bar: OpenStreetMap no tiene el número 34 de Santaló, pero sí el tramo 28-40, que lo incluye.
--   · VPARTY: no tiene dirección, así que no se le puede poner. Cuando le pongas la calle desde Admin, pasa la herramienta.
-- La tabla del final dice además, de cada uno, si ya tiene su ficha de Google enlazada, cuándo se buscó y cuántas fotos tiene.
-- =====================================================================================

alter table public.clubs add column if not exists latitude double precision;
alter table public.clubs add column if not exists longitude double precision;

with tanda(orden, name, slug, alias, street) as (
  values
  (1,  'VPARTY',                 'vparty',                 array['V Party', 'VParty Karaoke', 'V-Party'], null),
  (2,  'Arde Lounge',            'arde-lounge',            array['Arde Shisha Lounge & Cocktails', 'Arde Shisha Lounge', 'Arde Shisha', 'Arde'], 'ubach'),
  (3,  'Nu Bcn',                 'nu-bcn',                 array['Nu Barcelona', 'Nubcn', 'NU BCN Restaurant', 'Nu Bcn Restaurant', 'Nuba', 'Nuba Barcelona'], 'fleming'),
  (4,  'Wonderbar',              'wonderbar',              array['Wonder Bar', 'Wonderbar BCN', 'Wonderbar Barcelona'], 'aribau'),
  (5,  'CopaCabana Aribau',      'copacabana-aribau',      array['Copacabana Aribau', 'Copa Cabana Aribau', 'CopaCabana', 'Aura Lounge', 'Suite 191'], 'aribau'),
  (6,  'The End Bar',            'the-end-bar',            array['The End', 'The End Music Bar', 'End Bar'], 'santal'),
  (7,  'Gatsby Barcelona',       'gatsby-barcelona',       array['Gatsby', 'Gatsby Barcelona | Dinner Show', 'Gatsby Dinner Show', 'Gatsby Barcelona Dinner Show'], 'tuset'),
  (8,  'La Traviesa Tuset',      'la-traviesa-tuset',      array['La Traviesa', 'La Traviesa BCN', 'Traviesa Tuset'], 'tuset'),
  (9,  'Duplex Tuset',           'duplex-tuset',           array['Shake Me Duplex', 'Shake Me - Duplex', 'Shake Me Tuset', 'Duplex Tuset Barcelona'], 'tuset'),
  (10, 'La Diferente Disco Bar', 'la-diferente-disco-bar', array['La Diferente', 'La diferente disco bar', 'Diferente Disco Bar'], 'francol'),
  (11, 'Hype Barcelona',         'hype-barcelona',         array['Hype', 'Hype Club', 'Hype Club Barcelona', 'Hype BCN', 'Hype Club BCN'], 'aribau'),
  (12, 'Sala B',                 'sala-b',                 array['Sala B Barcelona', 'Sala B Luz de Gas', 'Luz de Gas Sala B', 'Luz de Gas - Sala B', 'SalaB'], 'muntaner'),
  (13, 'Topxi Music',            'topxi-music',            array['Topxi', 'Bar Topxi', 'Sala Topxi', 'Topxi Sala de Fiesta'], 'val'),
  (14, 'Atlantic Club',          'atlantic-club',          array['Atlantic Club Barcelona', 'Atlàntic Club', 'Atlantic Barcelona', 'Atlantic'], 'tibidabo'),
  (15, 'Mobster''s',             'mobsters',               array['Mobsters', 'Mobster''s Barcelona', 'Mobsters Barcelona', 'Mobsters Tuset'], 'moi'),
  (16, 'Noxe',                   'noxe',                   array['NOXE W Barcelona', 'Noxe Barcelona', 'Noxe W', 'W Barcelona - Noxe', 'Eclipse'], 'rosa')
),
coords(orden, lat, lon) as (
  values
  (2, 41.3974619, 2.1425291),
  (3, 41.3934147, 2.1355373),
  (4, 41.3963985, 2.1490123),
  (5, 41.395192, 2.1501409),
  (6, 41.3956504, 2.1459376),
  (7, 41.3959311, 2.1510507),
  (8, 41.3962698, 2.1516852),
  (9, 41.3952844, 2.1525441),
  (10, 41.402974, 2.1451675),
  (11, 41.3957578, 2.1497718),
  (12, 41.3945996, 2.1490385),
  (13, 41.3977636, 2.1702416),
  (14, 41.4153277, 2.1316326),
  (15, 41.3954764, 2.1521881),
  (16, 41.3687888, 2.1900468)
),
objetivo as (
  select distinct on (c.id) t.orden, t.name as local, c.id, c.name, c.latitude as lat_antes,
         c.google_place_id is not null as ficha_google, c.google_last_refreshed_at as google_buscado,
         case when jsonb_typeof(to_jsonb(c.gallery)) = 'array' then jsonb_array_length(to_jsonb(c.gallery)) else 0 end as fotos
  from tanda t
  join public.clubs c
    on coalesce(nullif(btrim(c.city), ''), 'Barcelona') ilike 'barcelona'
   and (c.slug in (t.slug, t.slug || '-bcn')
        or public.noctua_norm_venue_name(c.name) = public.noctua_norm_venue_name(t.name)
        or public.noctua_norm_venue_name(c.name) in (select public.noctua_norm_venue_name(a) from unnest(t.alias) a))
   and (t.street is null or nullif(btrim(coalesce(c.address, '')), '') is null
        or translate(lower(c.address), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc') like '%' || t.street || '%')
  order by c.id, t.orden
),
puestas as (
  update public.clubs c set latitude = k.lat, longitude = k.lon
  from objetivo o join coords k on k.orden = o.orden
  where c.id = o.id and c.latitude is null
  returning c.id
)
select o.orden as n, o.local, o.name as ficha, o.id,
       case when o.lat_antes is not null then 'ya tenía coordenadas'
            when exists (select 1 from coords k where k.orden = o.orden) then 'PUESTAS'
            else 'sin dirección: no se puede' end as coordenadas,
       -- Para ver qué ha pasado con Google: si ya tiene su ficha enlazada, cuándo se buscó y cuántas fotos tiene.
       case when o.ficha_google then 'sí' else 'no' end as ficha_google,
       to_char(o.google_buscado::timestamptz at time zone 'Europe/Madrid', 'DD/MM HH24:MI') as google_buscado,
       o.fotos
from objetivo o
order by o.orden, o.id;
