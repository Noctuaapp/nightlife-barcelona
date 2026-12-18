-- =====================================================================================
-- Noctua · Ocultar los 16 locales de la tanda 176 · 18/12/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- Pedido: «han entrado en visible, quiero que estén en oculto de momento».
-- Pone hidden = true a los locales que añadió o completó el 176 (Barcelona, mismo nombre, slug u otro nombre, y en su
-- calle). No toca nada más: ni datos, ni etiquetas, ni la papelera. Para enseñarlos, desde Admin › Clubs › «Ocultos».
-- Un local con el mismo nombre en otra calle (los «REVISAR» del 176) no se toca.
-- =====================================================================================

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
objetivo as (
  select distinct on (c.id) t.orden, t.name as local, c.id, c.name, c.hidden as estaba_oculto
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
ocultados as (
  update public.clubs c set hidden = true
  from objetivo o
  where c.id = o.id and not c.hidden
  returning c.id
)
select o.orden as n, o.local, o.name as ficha, o.id,
       case when o.estaba_oculto then 'ya estaba oculto' else 'OCULTADO' end as resultado
from objetivo o
order by o.orden, o.id;
