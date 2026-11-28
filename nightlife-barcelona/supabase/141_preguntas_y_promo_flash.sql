-- =====================================================================================
-- Noctua · Preguntas del local y promo flash de esta noche · 28/11/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
--   · clubs.owner_faq: hasta 6 preguntas con su respuesta que escribe el propio local en /mi-club (¿hay que reservar?,
--     ¿celebráis cumpleaños?...). Salen en «Preguntas frecuentes» de su ficha. Formato: [{"q": "...", "a": "..."}].
--   · clubs.flash_promo + clubs.flash_promo_night: una promo que el local publica solo para una noche («2x1 hasta las
--     00:00»). Se ve en su ficha únicamente si flash_promo_night es la noche en curso (la noche cambia a las 6:00).
--
-- Las cambian el admin y el dueño vinculado, con las mismas reglas de siempre de la tabla clubs (RLS).
-- =====================================================================================

alter table public.clubs add column if not exists owner_faq jsonb;
alter table public.clubs add column if not exists flash_promo text;
alter table public.clubs add column if not exists flash_promo_night date;

alter table public.clubs drop constraint if exists clubs_owner_faq_check;
alter table public.clubs add constraint clubs_owner_faq_check
  check (owner_faq is null or (jsonb_typeof(owner_faq) = 'array' and jsonb_array_length(owner_faq) <= 6 and length(owner_faq::text) <= 6000));

alter table public.clubs drop constraint if exists clubs_flash_promo_check;
alter table public.clubs add constraint clubs_flash_promo_check
  check (flash_promo is null or char_length(flash_promo) between 3 and 80);

-- Por si la tabla usa permisos por columna: que se puedan leer y guardar las nuevas.
grant select (owner_faq, flash_promo, flash_promo_night) on public.clubs to anon, authenticated;
grant update (owner_faq, flash_promo, flash_promo_night) on public.clubs to authenticated;
