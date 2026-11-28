-- =====================================================================================
-- Noctua · «DJ» y «Música en directo» revisados · 29/11/2026
-- Ejecutar entero en Supabase › SQL Editor DESPUÉS del 146. Se puede repetir sin problema.
--
-- Revisados los 58 locales que tenían «Música en directo» (la lista del SQL 146), con su estilo, su descripción y lo que se
-- sabe de cada sitio:
--   1) Clubs donde lo que hay es DJ, no músicos: se les pone «DJ» y se les quita «Música en directo».
--   2) Salas con conciertos Y sesiones de DJ después: se les pone «DJ» y se les deja «Música en directo».
--   3) El resto (bares de jazz, flamenco, pubs con grupos…) se quedan como estaban.
-- Cada línea comprueba el número y el nombre del local. Si no estás de acuerdo con alguno, borra su línea antes de ejecutar.
-- La tabla del final lista los que tienen «Música en directo» sin que su ficha hable de música en directo, para que los
-- mires tú (no se tocan).
-- =====================================================================================

-- 1) DJ, no música en directo.
update public.clubs set dj = true, live_music = false where id = 31  and name ilike 'Safari Disco Club%';
update public.clubs set dj = true, live_music = false where id = 38  and name ilike 'Club Sauvage%';
update public.clubs set dj = true, live_music = false where id = 63  and name ilike 'Slow Barcelona%';
update public.clubs set dj = true, live_music = false where id = 211 and name ilike 'Space Cowboy%';
update public.clubs set dj = true, live_music = false where id = 279 and name ilike 'La Federica%';
update public.clubs set dj = true, live_music = false where id = 280 and name ilike 'Doble%';
update public.clubs set dj = true, live_music = false where id = 520 and name ilike 'G SPOT%';

-- 2) Conciertos y DJ: se añade «DJ» y se deja «Música en directo».
update public.clubs set dj = true where id = 4   and name ilike 'Almo2bar%';
update public.clubs set dj = true where id = 10  and name ilike 'Razzmatazz%';
update public.clubs set dj = true where id = 11  and name ilike 'Sala Apolo%';
update public.clubs set dj = true where id = 19  and name ilike 'Luz de Gas%';
update public.clubs set dj = true where id = 21  and name ilike 'Jamboree%';
update public.clubs set dj = true where id = 22  and name ilike 'Marula%';
update public.clubs set dj = true where id = 29  and name ilike 'Sala Upload%';
update public.clubs set dj = true where id = 37  and name ilike 'Wolf%';
update public.clubs set dj = true where id = 248 and name ilike 'Sala River%';
update public.clubs set dj = true where id = 281 and name ilike 'Sala Salamandra%';
update public.clubs set dj = true where id = 310 and name ilike 'Sala Bikini%';
update public.clubs set dj = true where id = 314 and name ilike 'Antilla%';
update public.clubs set dj = true where id = 361 and name ilike 'Plataforma%';
update public.clubs set dj = true where id = 379 and name ilike 'The Old Irish Pub%';
update public.clubs set dj = true where id = 408 and name ilike 'Sala Vol%';
update public.clubs set dj = true where id = 654 and name ilike 'Sala Casanovas%';
update public.clubs set dj = true where id = 945 and name ilike 'Sala Dresden%';

-- Para que los mires tú: tienen «Música en directo», pero su ficha no dice nada de música en directo. Si alguno no tiene
-- músicos tocando, quítale la etiqueta en Admin › Clubs (y ponle «DJ» si es lo que hay).
select id, name, venue_type, neighborhood, music from public.clubs
where live_music and hidden = false and id in (41, 49, 234, 292, 301, 305, 347, 348, 374, 378, 389, 492, 516, 661, 679, 682)
order by name;
