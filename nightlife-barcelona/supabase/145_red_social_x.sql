-- =====================================================================================
-- Noctua · X (antes Twitter) como red social de cada local · 28/11/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- Una columna más junto a Instagram y TikTok (supabase/40_redes_sociales.sql). Se rellena desde la ficha (el admin y el
-- dueño vinculado ven los campos de «Redes») o desde /mi-club: vale «@usuario» o el enlace entero. Con algo escrito, la
-- ficha enseña el botón «X» junto a Instagram y TikTok, y cada clic se anota como x_click.
-- =====================================================================================

alter table public.clubs add column if not exists twitter text;

alter table public.clubs drop constraint if exists clubs_twitter_len;
alter table public.clubs add constraint clubs_twitter_len check (twitter is null or char_length(twitter) <= 200);

-- La ficha pide todas las columnas: sin este permiso de lectura, la ficha dejaría de cargar para quien no ha iniciado sesión.
grant select (twitter) on public.clubs to anon, authenticated;
-- Editar: las reglas de la tabla ya dejan cambiar la ficha solo al admin y al dueño vinculado.
grant update (twitter) on public.clubs to authenticated;
