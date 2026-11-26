-- =====================================================================================
-- Noctua · Quitar la etiqueta «Música latina» puesta automáticamente · 26/11/2026
-- Ejecutar en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- El SQL 132 la marcó solo en los locales cuyo campo «Música» mencionaba reggaetón, salsa, latino…, y salieron demasiados.
-- Se quita de todos: se pondrá a mano desde Admin › Clubs (o el dueño desde Mi club).
-- Ojo: si ya la has marcado a mano en algún local antes de ejecutar esto, también se quita.
-- =====================================================================================

update public.clubs set latin_music = false where latin_music;

-- Comprobación: debe salir 0.
select count(*) as con_musica_latina from public.clubs where latin_music;
