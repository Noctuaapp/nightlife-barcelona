-- =====================================================================================
-- Noctua · Tanda de 16 locales (zona alta, Tuset, Aribau, Eixample, Barceloneta y Badalona) · 18/12/2026
-- Ejecutar entero en Supabase › SQL Editor DESPUÉS de 28_locales_repetidos.sql (usa su función de nombre limpio) y de
-- 175_papelera_de_clubs.sql (usa deleted_at). Se puede repetir sin problema.
--
-- Pedido: «Quiero añadir estos clubs en Barcelona… descripción, edad, precios, horario, vestimenta, fotos, etiquetas de la
-- ficha, redes sociales». Los 16 de las capturas de Google: VPARTY, Arde, Nu Bcn, Wonderbar, CopaCabana Aribau, The End Bar,
-- Gatsby, La Traviesa Tuset, Duplex Tuset, La Diferente, Hype, Sala B, Topxi, Atlantic Club, Mobster's y Noxe.
--
-- QUÉ HACE CON CADA UNO
--   · Si no está en la web → lo AÑADE con todos los datos.
--   · Si ya está (mismo nombre sin tildes ni «bar/club/bcn…», mismo slug o alguno de sus otros nombres, en Barcelona y en la
--     misma calle o sin dirección) → solo RELLENA lo que esté vacío (nunca cambia lo que ya escribisteis), añade las
--     etiquetas que falten (no quita ninguna), y si estaba en la papelera, lo saca de ella (oculto).
--   · Si está con su nombre ANTIGUO (Nuba → Nu Bcn, Eclipse → Noxe, Aura Lounge / Suite 191 → CopaCabana Aribau) → le pone
--     el nombre nuevo y la dirección web nueva; la antigua sigue funcionando (se guarda en old_slugs y redirige).
--   · Si hay uno con el mismo nombre pero en OTRA calle → no toca nada y sale como «REVISAR» en la tabla del final.
--
-- QUÉ ENTRA OCULTO: los 16 (cambiado el 18/12 a las 14:10, «quiero que estén en oculto de momento»; el 177 oculta los que
-- ya habían entrado visibles). Si este SQL se repite, ninguno vuelve a quedar visible. Se enseñan desde Admin › Clubs.
-- VPARTY: fuera de su ficha de Google (5,0 con 1 reseña) no hay nada en internet: ni dirección, ni horario, ni redes.
-- Míralo en Google y pon calle y horario desde Admin antes de enseñarlo.
--
-- FOTOS: no se suben fotos sacadas de webs ajenas. Salen de la ficha de Google con la herramienta de siempre (abajo).
--
-- HORARIOS: letras del día en que EMPIEZA la noche (L M X J V S D). Si empieza pasada la medianoche (Topxi, 01:00) va la
-- letra del día de calendario, como hace el editor de horarios. «variable» = abre, pero sin hora fija (no sale «abierto»).
--
-- DE DÓNDE SALE CADA DATO (consultado el 18/12/2026; en las capturas de Google que mandaste, el tipo y el precio por
-- persona):
--   · Arde: su web ardelounge.com (dirección, horario, WhatsApp, shishas desde 18 € y cócteles desde 11 €, zona VIP).
--   · Nu Bcn: su web nu-bcn.com (horario y contacto), su Instagram @nu.barcelona, grupo Costa Este, Macarfi y Time Out.
--   · Wonderbar: su Instagram @wonderbar.bcn (horario, +18, música urbana, teléfono), Privateaser, Apple Maps.
--   · CopaCabana Aribau: Restaurant Guru y Corner (mismo horario), Nitbcn (@copacabana.aribau), Esencia Nights (bachata
--     los martes), goandance (tardeo latino), Xceed y Peerspace.
--   · The End Bar: Yelp (2026) y Cylex (mismo horario), Salir, Privateaser, su Facebook (cenas de grupo, fiestas privadas).
--   · Gatsby: su web gatsbybarcelona.com (teléfono, dress code), Nox, Premium Guest y Barcelona Secreta (X-S 21-03 h).
--   · La Traviesa Tuset: su web latraviesabcn.com (@latraviesabcn, abre de miércoles a sábado), Privateaser (horas).
--   · Duplex Tuset: Privateaser (horas, copa de vino 8 €, cóctel 10 €, terraza), Wanderlog, Restaurant Guru.
--   · La Diferente: su Instagram @ladiferentediscobar (jueves a domingo) y Privateaser (pinta 3 €, cóctel 7 €).
--   · Hype: su web hypebcn.com (noches, copas a 6 €, +18 con DNI físico, normas de ropa, @hypeclubbcn), Fourvenues.
--   · Sala B: la web de Luz de Gas (programación jueves a sábado y horas), Ayuntamiento de Barcelona (agenda), COMB.
--   · Topxi: su web topximusic.com (01:00-05:00), Restaurant Guru (hasta las 6 sábado y domingo), Time Out.
--   · Atlantic Club: Xceed, Salir, Venuu, Songkick (web), Fever y Resident Advisor (fiestas de 2026).
--   · Mobster's: Privateaser (horas, cerveza 5 €, vino 6 €, cóctel 12 €, DJ el finde), The Bar, Apple Maps.
--   · Noxe: Sandbeds (agosto 2026), Marriott (sigue abierto durante la reforma del hotel), RA y Xceed (+21, dress code).
--
-- DESPUÉS, en Admin › Herramientas: «Poner coordenadas a clubs sin ubicación» (gratis) y «Actualizar datos de Google
-- (clubs)» (de pago, como siempre): busca la ficha de Google de cada uno y trae fotos, valoración y reseñas.
-- =====================================================================================

-- Slug igual que createSlug() de la web (src/lib/slug.ts). Ya existe desde el 96; se repite por si acaso.
create or replace function public.noctua_make_slug(p text)
returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(
    translate(lower(coalesce(p, '')), 'áàäâãéèëêíìïîóòöôõúùüûñçł·''’', 'aaaaaeeeeiiiiooooouuuuncl   '),
    '[^a-z0-9]+', '-', 'g'))
$$;

-- Columnas que usa esta tanda (ya existen en la web; esto solo asegura que no falle nada).
alter table public.clubs add column if not exists instagram text;
alter table public.clubs add column if not exists twitter text;
alter table public.clubs add column if not exists website text;
alter table public.clubs add column if not exists phone text;
alter table public.clubs add column if not exists email text;
alter table public.clubs add column if not exists age_min integer;
alter table public.clubs add column if not exists price_list jsonb;
alter table public.clubs add column if not exists old_slugs text[] not null default '{}';
alter table public.clubs add column if not exists deleted_at timestamptz;

drop table if exists _tanda176;
create temp table _tanda176 (
  orden int,
  name text, slug text, alias text[], old_names text[], street text,
  address text, neighborhood text, venue_type text, music text, hours text, open_days text[],
  price text, age_min int, audience text, dress_code text, description text,
  instagram text, twitter text, website text, phone text, email text, price_list jsonb,
  tags text[], hidden boolean,
  -- se rellenan abajo
  match_id bigint, match_name text, via_old boolean, street_ok boolean, was_hidden boolean, was_trashed boolean,
  new_id bigint, new_slug text
);

insert into _tanda176 (orden, name, slug, alias, old_names, street, address, neighborhood, venue_type, music, hours, open_days,
                       price, age_min, audience, dress_code, description, instagram, twitter, website, phone, email,
                       price_list, tags, hidden)
values
  (1, 'VPARTY', 'vparty', array['V Party', 'VParty Karaoke', 'V-Party'], array[]::text[], null,
   null, 'Badalona', 'Karaoke', null, null, null,
   null, null, null, null,
   'Bar con karaoke en Badalona para noches de copas, canciones y baile, con sofás y luces de colores.',
   null, null, null, null, null, null,
   array['karaoke'], true),

  (2, 'Arde Lounge', 'arde-lounge', array['Arde Shisha Lounge & Cocktails', 'Arde Shisha Lounge', 'Arde Shisha', 'Arde'], array[]::text[], 'ubach',
   'Carrer del Rector Ubach, 48, 08021 Barcelona', 'Sant Gervasi', 'Coctelería', null,
   'D/L/M/X/J 18:00-01:30 | V/S 18:00-02:30', array['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
   '10-20 €', null, null, null,
   'Lounge de shishas y cócteles en la calle Rector Ubach, en la zona alta. Tiene más de 300 sabores de shisha, cócteles y comida para compartir (pizzas y hamburguesas), y una zona VIP privada para grupos que se reserva por WhatsApp. Abre todos los días desde las 18:00.',
   null, null, 'https://ardelounge.com', '+34 628 13 38 80', null,
   '[{"cat":"shisha","name":"Shisha (desde)","price":"18"},{"cat":"drinks","name":"Cóctel (desde)","price":"11"}]'::jsonb,
   array['shisha','cocktails','food','vip_tables','table_booking'], true),

  (3, 'Nu Bcn', 'nu-bcn', array['Nu Barcelona', 'Nubcn', 'NU BCN Restaurant', 'Nu Bcn Restaurant'],
   array['Nuba', 'Nuba Barcelona', 'Nuba Restaurant Lounge Club', 'Nuba Restaurant and Lounge', 'Nuba Restaurant & Lounge'], 'fleming',
   'Carrer del Doctor Fleming, 12-14, 08017 Barcelona', 'Sant Gervasi', 'Local', null,
   'J/D 20:00-02:00 | V/S 20:00-03:00', array['Jue','Vie','Sáb','Dom'],
   '30-80 €', 18, null, 'Smart casual',
   'Restaurante y lounge club de la zona alta, en una masía reformada de la calle Doctor Fleming (antes Nuba, del grupo Costa Este). Cocina mediterránea con toques asiáticos y sushi, terraza con jardín y, cuando avanza la noche, ambiente de club con DJ y actuaciones. Abre de jueves a domingo por la noche; también organiza eventos privados.',
   '@nu.barcelona', null, 'https://nu-bcn.com', '+34 932 41 17 20', 'info@nu-bcn.com', null,
   array['food','cocktails','terrace','dj','live_music','table_booking','private_events'], true),

  (4, 'Wonderbar', 'wonderbar', array['Wonder Bar', 'Wonderbar BCN', 'Wonderbar Barcelona'], array[]::text[], 'aribau',
   'Carrer d''Aribau, 252, 08006 Barcelona', 'Sant Gervasi', 'Bar musical', 'Urbana',
   'X/J 22:30-02:00 | V/S 23:00-03:00', array['Mié','Jue','Vie','Sáb'],
   '1-10 €', 18, null, null,
   'Bar de copas pequeño de la calle Aribau, con música urbana, cubalitros y ambiente de grupos y fiestas temáticas. Solo para mayores de 18. Abre de miércoles a sábado por la noche.',
   '@wonderbar.bcn', null, null, '+34 695 52 12 56', null, null,
   array[]::text[], true),

  (5, 'CopaCabana Aribau', 'copacabana-aribau', array['Copacabana Aribau', 'Copa Cabana Aribau', 'CopaCabana'],
   array['Aura Lounge', 'Aura Lounge Barcelona', 'Suite 191'], 'aribau',
   'Carrer d''Aribau, 191, 08021 Barcelona', 'Sant Gervasi', 'Local', 'Bachata · Salsa · Latina · Dancehall',
   'M 21:30-02:30 | V 21:30-03:00 | S 22:00-03:00 | D 19:00-01:30', array['Mar','Vie','Sáb','Dom'],
   '10-40 €', null, null, null,
   'Restaurante con sala de baile en la calle Aribau: cena con espectáculo, escenario para actuaciones en directo y una pista amplia. Las noches giran en torno a la música latina, con bachata los martes (La Liada Bachatera) y tardeo latino algunos domingos, y también acoge fiestas de dancehall y de reggaeton.',
   '@copacabana.aribau', null, 'https://copacabanaaribau.es', null, null, null,
   array['dance_floor','latin_music','live_music','dj','food','private_events'], true),

  (6, 'The End Bar', 'the-end-bar', array['The End', 'The End Music Bar', 'End Bar'], array[]::text[], 'santal',
   'Carrer de Santaló, 34, 08021 Barcelona', 'Sant Gervasi', 'Bar musical', 'Electrónica',
   'J 22:00-02:30 | V/S 20:00-03:00', array['Jue','Vie','Sáb'],
   '10-20 €', null, null, 'Smart casual',
   'Bar de copas de la calle Santaló que por la noche se convierte en discoteca: cócteles, sofás y pista con música electrónica, en un local moderno de luces azules. Público de la zona alta; mejor ir arreglado. También organiza cenas de grupo y fiestas privadas.',
   null, null, 'https://theendmusicbar.com', '+34 671 10 20 46', 'info@theendmusicbar.com', null,
   array['cocktails','dance_floor','private_events'], true),

  (7, 'Gatsby Barcelona', 'gatsby-barcelona', array['Gatsby', 'Gatsby Barcelona | Dinner Show', 'Gatsby Dinner Show', 'Gatsby Barcelona Dinner Show'], array[]::text[], 'tuset',
   'Carrer de Tuset, 19, 08006 Barcelona', 'Sant Gervasi', 'Local', 'House · Éxitos · Dance',
   'X-S 21:00-03:00', array['Mié','Jue','Vie','Sáb'],
   '+100 €', 18, null, 'Elegante',
   'Restaurante con espectáculo de la calle Tuset, del grupo Sutton, ambientado en los años 20. Durante la cena hay shows en directo de música, canto y baile, y después el local sigue como club con house y éxitos. Abre de miércoles a sábado de 21:00 a 03:00; se pide vestir elegante: camisa con cuello para ellos y nada de pantalón corto ni ropa deportiva.',
   null, '@gatsbybarcelona', 'https://gatsbybarcelona.com', '+34 937 00 44 53', null, null,
   array['food','cocktails','live_music','dance_floor','table_booking','private_events','birthdays'], true),

  (8, 'La Traviesa Tuset', 'la-traviesa-tuset', array['La Traviesa', 'La Traviesa BCN', 'Traviesa Tuset'], array[]::text[], 'tuset',
   'Carrer de Tuset, 28, 08006 Barcelona', 'Sant Gervasi', 'Bar musical', null,
   'X variable | J 23:00-02:30 | V/S 23:00-03:00', array['Mié','Jue','Vie','Sáb'],
   '10-20 €', null, null, null,
   'Bar de cócteles de autor en plena calle Tuset que empieza tranquilo y acaba en pista: de jueves a sábado pinchan DJs y la música va subiendo. Abre de miércoles a sábado, con reserva de mesa y zonas para celebraciones privadas.',
   '@latraviesabcn', null, 'https://latraviesabcn.com', '+34 655 18 56 55', 'marketing@latraviesabcn.com', null,
   array['cocktails','dj','dance_floor','table_booking','private_events'], true),

  (9, 'Duplex Tuset', 'duplex-tuset', array['Shake Me Duplex', 'Shake Me - Duplex', 'Shake Me Tuset', 'Duplex Tuset Barcelona'], array[]::text[], 'tuset',
   'Carrer de Tuset, 1, 08006 Barcelona', 'Sant Gervasi', 'Coctelería', 'Electro · House',
   'J 22:00-03:00 | V/S 18:00-03:00', array['Jue','Vie','Sáb'],
   '10-20 €', null, null, null,
   'Coctelería del principio de la calle Tuset, muy de previa antes de las discotecas de la zona: empieza como afterwork y por la noche pasa a ambiente de club con DJ. Tiene terraza.',
   null, null, null, '+34 617 69 28 82', null,
   '[{"cat":"drinks","name":"Copa de vino","price":"8"},{"cat":"drinks","name":"Cóctel","price":"10"}]'::jsonb,
   array['cocktails','dj','terrace'], true),

  (10, 'La Diferente Disco Bar', 'la-diferente-disco-bar', array['La Diferente', 'La diferente disco bar', 'Diferente Disco Bar'], array[]::text[], 'francol',
   'Carrer del Francolí, 68, 08006 Barcelona', 'Sant Gervasi', 'Bar musical', 'Vallenato · Crossover · Tropical',
   'J/D variable | V/S 21:30-03:00', array['Jue','Vie','Sáb','Dom'],
   null, null, null, null,
   'Disco-bar colombiano de la calle Francolí: vallenato, crossover y éxitos tropicales con DJ y, algunas noches, en directo. Abre de jueves a domingo y es sitio de grupos y cumpleaños.',
   '@ladiferentediscobar', null, null, null, null,
   '[{"cat":"drinks","name":"Pinta de cerveza","price":"3"},{"cat":"drinks","name":"Cóctel","price":"7"}]'::jsonb,
   array['latin_music','dj','live_music','dance_floor','birthdays'], true),

  (11, 'Hype Barcelona', 'hype-barcelona', array['Hype', 'Hype Club', 'Hype Club Barcelona', 'Hype BCN', 'Hype Club BCN'], array[]::text[], 'aribau',
   'Carrer d''Aribau, 242, 08006 Barcelona', 'Sant Gervasi', 'Discoteca', 'Reggaeton · Éxitos · House comercial',
   'J 23:45-05:00 | V 23:45-06:00', array['Jue','Vie'],
   '10-20 €', 18, 'joven', 'Smart casual',
   'Discoteca de la calle Aribau con reggaeton y éxitos, muy de universitarios. Los jueves, fiesta SomFestes, y los viernes, Hype Fridays, con copas a 6 € hasta la 01:30. Mayores de 18 con DNI físico; no se entra con chándal, ropa deportiva, gorra, riñonera ni pantalón corto.',
   '@hypeclubbcn', null, 'https://www.hypebcn.com', '+34 673 78 84 88', 'hypeclubbcn@gmail.com', null,
   array['dance_floor','dj','latin_music'], true),

  (12, 'Sala B', 'sala-b', array['Sala B Barcelona', 'Sala B Luz de Gas', 'Luz de Gas Sala B', 'Luz de Gas - Sala B', 'SalaB'], array[]::text[], 'muntaner',
   'Carrer de Muntaner, 246, 08021 Barcelona', 'Sant Gervasi', 'Discoteca', null,
   'J 23:59-05:00 | V/S 23:59-06:00', array['Jue','Vie','Sáb'],
   '10-20 €', 18, 'joven', null,
   'La sala pequeña de Luz de Gas, en la calle Muntaner, pensada para un público más joven que el de la sala grande. Fiestas de jueves a sábado desde medianoche (hasta las 5 los jueves y hasta las 6 el fin de semana) y, algunos sábados, tardeo.',
   null, null, 'https://luzdegas.com/es/lugar/sala-b/', '+34 932 09 77 11', null, null,
   array['dance_floor','dj'], true),

  (13, 'Topxi Music', 'topxi-music', array['Topxi', 'Bar Topxi', 'Sala Topxi', 'Topxi Sala de Fiesta'], array[]::text[], 'val',
   'Carrer de València, 358, 08009 Barcelona', 'Eixample', 'Discoteca', null,
   'L-V 01:00-05:00 | S/D 01:00-06:00', array['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
   null, null, null, null,
   'Sala de fiesta del Eixample, en la calle València, para acabar la noche: abre todos los días de 1:00 a 5:00 (hasta las 6 las noches del fin de semana), con pista de baile y copas. Un clásico de las madrugadas con aire canalla.',
   null, null, 'https://www.topximusic.com', '+34 932 07 01 20', null, null,
   array['dance_floor'], true),

  (14, 'Atlantic Club', 'atlantic-club', array['Atlantic Club Barcelona', 'Atlàntic Club', 'Atlantic Barcelona', 'Atlantic'], array[]::text[], 'tibidabo',
   'Avinguda del Tibidabo, 56, 08035 Barcelona', 'Sant Gervasi', 'Discoteca', 'House · Tech house',
   'V/S variable', array['Vie','Sáb'],
   '10-40 €', 18, null, null,
   'Discoteca en una torre modernista de 1907 (obra de Joan Rubió i Bellvé) al pie del Tibidabo, con terraza y vistas sobre la ciudad. Los fines de semana hay fiestas de promotoras, sobre todo de house, de medianoche a las 6, y el local se alquila para eventos privados, cumpleaños y graduaciones.',
   null, null, 'https://www.atlanticbarcelona.com', null, null, null,
   array['dance_floor','dj','terrace','private_events','venue_rental','birthdays'], true),

  (15, 'Mobster''s', 'mobsters', array['Mobsters', 'Mobster''s Barcelona', 'Mobsters Barcelona', 'Mobsters Tuset'], array[]::text[], 'moi',
   'Carrer de Moià, 1, 08006 Barcelona', 'Sant Gervasi', 'Bar musical', 'Éxitos',
   'X/J 22:00-02:30 | V/S 22:00-03:00', array['Mié','Jue','Vie','Sáb'],
   '10-20 €', null, null, null,
   'Lounge bar de la calle Moià, al lado de Tuset, de estética gánster de los años 20 con neones rosas. Para la primera copa de la noche: cócteles y, los fines de semana, DJ con éxitos y pista de baile.',
   null, null, null, '+34 937 97 75 14', 'mobsterstuset@gmail.com',
   '[{"cat":"drinks","name":"Cerveza","price":"5"},{"cat":"drinks","name":"Copa de vino","price":"6"},{"cat":"drinks","name":"Cóctel","price":"12"}]'::jsonb,
   array['cocktails','dj','dance_floor'], true),

  (16, 'Noxe', 'noxe', array['NOXE W Barcelona', 'Noxe Barcelona', 'Noxe W', 'W Barcelona - Noxe'],
   array['Eclipse', 'Eclipse Bar', 'Eclipse Barcelona', 'Eclipse W Barcelona', 'Eclipse Bar W Barcelona'], 'rosa',
   'Plaça de la Rosa dels Vents, 1, planta 26 (Hotel W Barcelona), 08039 Barcelona', 'Barceloneta', 'Discoteca', 'House · Hits · R&B',
   'D/L/M/X/J 18:00-02:00 | V/S 18:00-03:00', array['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],
   '+100 €', 21, null, 'Elegante',
   'Sky bar, restaurante japonés y club en la planta 26 del Hotel W, donde estaba Eclipse, con vistas al mar y a toda la ciudad. Cena japonesa, coctelería de autor y sesiones de DJ de house, hits y R&B casi cada noche. Solo mayores de 21, con dress code elegante (sin deportivas, chanclas, ropa deportiva ni gorras) y sin guardarropa para maletas ni mochilas.',
   null, null, null, '+34 932 95 28 00', null, null,
   array['cocktails','food','dj','dance_floor','vip_tables','table_booking'], true);

-- 1) ¿Ya está en la web? Se busca en Barcelona por slug, por nombre limpio y por sus otros nombres (y por los antiguos).
update _tanda176 t
set match_id = m.id, match_name = m.name, via_old = m.via_old, street_ok = m.street_ok,
    was_hidden = m.hidden, was_trashed = m.deleted_at is not null
from (
  select distinct on (t2.orden) t2.orden, c.id, c.name, c.hidden, c.deleted_at,
         (public.noctua_norm_venue_name(c.name) in (select public.noctua_norm_venue_name(o) from unnest(t2.old_names) o)
          and public.noctua_norm_venue_name(c.name) <> public.noctua_norm_venue_name(t2.name)
          and public.noctua_norm_venue_name(c.name) not in (select public.noctua_norm_venue_name(a) from unnest(t2.alias) a)
          and coalesce(c.slug, '') <> t2.slug) as via_old,
         (t2.street is null or nullif(btrim(coalesce(c.address, '')), '') is null
          or translate(lower(c.address), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc') like '%' || t2.street || '%') as street_ok
  from _tanda176 t2
  join public.clubs c
    on coalesce(nullif(btrim(c.city), ''), 'Barcelona') ilike 'barcelona'
   and (c.slug = t2.slug
        or c.slug = public.noctua_make_slug(t2.name)
        or public.noctua_norm_venue_name(c.name) = public.noctua_norm_venue_name(t2.name)
        or public.noctua_norm_venue_name(c.name) in (select public.noctua_norm_venue_name(a) from unnest(t2.alias) a)
        or public.noctua_norm_venue_name(c.name) in (select public.noctua_norm_venue_name(o) from unnest(t2.old_names) o))
  order by t2.orden,
           -- primero el de la misma calle, luego el que no está en la papelera, luego el visible, luego el más antiguo
           (t2.street is null or nullif(btrim(coalesce(c.address, '')), '') is null
            or translate(lower(c.address), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc') like '%' || t2.street || '%') desc,
           (c.deleted_at is null) desc, (not c.hidden) desc, c.id
) m
where m.orden = t.orden;

-- 2) Los que ya estaban (en la misma calle o sin dirección): se rellena solo lo vacío y se dejan visibles.
update public.clubs c set
  name         = case when t.via_old then t.name else c.name end,
  slug         = case when t.via_old and not exists (select 1 from public.clubs x where x.slug = t.slug and x.id <> c.id)
                      then t.slug else c.slug end,
  old_slugs    = case when t.via_old and c.slug is not null and c.slug <> t.slug
                           and not exists (select 1 from public.clubs x where x.slug = t.slug and x.id <> c.id)
                           and not (c.slug = any(coalesce(c.old_slugs, '{}'::text[])))
                      then coalesce(c.old_slugs, '{}'::text[]) || c.slug else c.old_slugs end,
  address      = coalesce(nullif(btrim(c.address), ''), t.address),
  neighborhood = coalesce(nullif(btrim(c.neighborhood), ''), t.neighborhood),
  venue_type   = case when t.via_old or c.venue_type is null then t.venue_type else c.venue_type end,
  music        = coalesce(nullif(btrim(c.music), ''), t.music),
  hours        = coalesce(nullif(btrim(c.hours), ''), t.hours),
  open_days    = case when c.open_days is null or cardinality(c.open_days) = 0 then t.open_days else c.open_days end,
  price        = coalesce(nullif(btrim(c.price), ''), t.price),
  age_min      = coalesce(c.age_min, t.age_min),
  audience     = coalesce(nullif(btrim(c.audience), ''), t.audience),
  dress_code   = coalesce(nullif(btrim(c.dress_code), ''), t.dress_code),
  description  = coalesce(nullif(btrim(c.description), ''), t.description),
  instagram    = coalesce(nullif(btrim(c.instagram), ''), t.instagram),
  twitter      = coalesce(nullif(btrim(c.twitter), ''), t.twitter),
  website      = coalesce(nullif(btrim(c.website), ''), t.website),
  phone        = coalesce(nullif(btrim(c.phone), ''), t.phone),
  email        = coalesce(nullif(btrim(c.email), ''), t.email),
  price_list   = coalesce(c.price_list, t.price_list),
  dance_floor    = coalesce(c.dance_floor, false)    or 'dance_floor'    = any(t.tags),
  dj             = coalesce(c.dj, false)             or 'dj'             = any(t.tags),
  live_music     = coalesce(c.live_music, false)     or 'live_music'     = any(t.tags),
  latin_music    = coalesce(c.latin_music, false)    or 'latin_music'    = any(t.tags),
  karaoke        = coalesce(c.karaoke, false)        or 'karaoke'        = any(t.tags),
  cocktails      = coalesce(c.cocktails, false)      or 'cocktails'      = any(t.tags),
  food           = coalesce(c.food, false)           or 'food'           = any(t.tags),
  shisha         = coalesce(c.shisha, false)         or 'shisha'         = any(t.tags),
  terrace        = coalesce(c.terrace, false)        or 'terrace'        = any(t.tags),
  vip_tables     = coalesce(c.vip_tables, false)     or 'vip_tables'     = any(t.tags),
  table_booking  = coalesce(c.table_booking, false)  or 'table_booking'  = any(t.tags),
  birthdays      = coalesce(c.birthdays, false)      or 'birthdays'      = any(t.tags),
  private_events = coalesce(c.private_events, false) or 'private_events' = any(t.tags),
  venue_rental   = coalesce(c.venue_rental, false)   or 'venue_rental'   = any(t.tags),
  deleted_at   = null,
  -- Ocultos de momento (pedido del 18/12): si ya estaba en la web, se queda como estaba (visible u oculto).
  hidden       = case when t.hidden then c.hidden else false end
from _tanda176 t
where t.match_id = c.id and t.street_ok;

-- 3) Los que no estaban: se añaden. Si el slug estuviera cogido por otro local, se le pone «-bcn» detrás.
with nuevos as (
  insert into public.clubs (name, slug, address, neighborhood, city, venue_type, music, hours, open_days, price, age_min, audience,
                            dress_code, description, instagram, twitter, website, phone, email, price_list, hidden,
                            dance_floor, dj, live_music, latin_music, karaoke, cocktails, food, shisha, terrace, vip_tables,
                            table_booking, birthdays, private_events, venue_rental)
  select t.name,
         case when exists (select 1 from public.clubs x where x.slug = t.slug) then t.slug || '-bcn' else t.slug end,
         t.address, t.neighborhood, 'Barcelona', t.venue_type, t.music, t.hours, t.open_days, t.price, t.age_min, t.audience,
         t.dress_code, t.description, t.instagram, t.twitter, t.website, t.phone, t.email, t.price_list, t.hidden,
         'dance_floor' = any(t.tags), 'dj' = any(t.tags), 'live_music' = any(t.tags), 'latin_music' = any(t.tags),
         'karaoke' = any(t.tags), 'cocktails' = any(t.tags), 'food' = any(t.tags), 'shisha' = any(t.tags),
         'terrace' = any(t.tags), 'vip_tables' = any(t.tags), 'table_booking' = any(t.tags), 'birthdays' = any(t.tags),
         'private_events' = any(t.tags), 'venue_rental' = any(t.tags)
  from _tanda176 t
  where t.match_id is null
  order by t.orden
  returning id, name, slug
)
update _tanda176 t set new_id = n.id, new_slug = n.slug
from nuevos n
where n.name = t.name;

-- 4) Resultado: una fila por local.
select t.orden as n,
       t.name as local,
       case
         when t.new_id is not null then 'AÑADIDO'
         when not t.street_ok then 'REVISAR'
         when t.via_old then 'RENOMBRADO'
         else 'YA ESTABA'
       end as resultado,
       case
         when t.new_id is not null then case when t.hidden then 'oculto' else 'visible' end
         when not t.street_ok then 'hay un «' || t.match_name || '» en otra calle: no se ha tocado nada'
         when t.via_old then 'era «' || t.match_name || '»: nombre nuevo y datos vacíos rellenados'
                             || case when t.was_trashed then ' (sacado de la papelera)' else '' end
         else 'completado lo vacío' || case when t.was_trashed then ', sacado de la papelera'
                                            when t.was_hidden and not t.hidden then ', ya visible' else '' end
       end as detalle,
       coalesce(t.new_id, t.match_id) as id,
       c.slug as direccion_web,
       c.hours as horario
from _tanda176 t
left join public.clubs c on c.id = coalesce(t.new_id, t.match_id)
order by t.orden;
