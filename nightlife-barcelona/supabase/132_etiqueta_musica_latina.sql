-- =====================================================================================
-- Noctua · Etiqueta «Música latina» · 26/11/2026
-- Ejecutar entero en Supabase › SQL Editor ANTES del push. Se puede repetir sin problema. No borra nada.
--
-- 1. Columna clubs.latin_music (sí/no), como «Música en directo» o «Ambiente hot». Se marca en Admin › Clubs y en Mi club,
--    sale en la ficha y como filtro «Música latina» en /clubs.
-- 2. No se marca en ningún local automáticamente: se pone a mano (ver también el SQL 133).
-- =====================================================================================

alter table public.clubs add column if not exists latin_music boolean not null default false;

-- Comprobación: cuántos locales visibles llevan la etiqueta y algunos de ejemplo.
select count(*) filter (where latin_music) as con_musica_latina, count(*) as visibles
from public.clubs where hidden = false;

select name, music from public.clubs where latin_music and hidden = false order by name limit 30;
