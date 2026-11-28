-- =====================================================================================
-- Noctua · Etiqueta «DJ» · 28/11/2026
-- Ejecutar entero en Supabase › SQL Editor ANTES del push. Se puede repetir sin problema. No borra nada.
--
-- 1. Columna clubs.dj (sí/no), como «Música en directo» o «Música latina». Se marca en Admin › Clubs, en Mi club y desde la
--    propia ficha; sale en la ficha (Ambiente) y como filtro «DJ» en /clubs.
-- 2. «Música en directo» queda para cuando hay músicos tocando de verdad. Cuando lo que hay es un DJ, va «DJ».
-- 3. No se marca en ningún local automáticamente: se pone a mano. La segunda tabla de abajo lista los locales que hoy
--    tienen «Música en directo», para que revises cuáles son en realidad DJ.
-- =====================================================================================

alter table public.clubs add column if not exists dj boolean not null default false;

-- Comprobación: cuántos locales visibles llevan cada etiqueta.
select count(*) filter (where dj) as con_dj, count(*) filter (where live_music) as con_musica_en_directo, count(*) as visibles
from public.clubs where hidden = false;

-- Para revisar: locales con «Música en directo». Los que en realidad tienen un DJ, cámbialos en Admin › Clubs.
select id, name, venue_type, neighborhood, music from public.clubs
where live_music and hidden = false
order by venue_type, name;
