-- =====================================================================================
-- Noctua · Correo de contacto de cada local · 11/12/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- Una columna más junto a la web, Instagram, TikTok, X (supabase/145) y el teléfono (supabase/131). Se rellena desde la
-- ficha (el admin y el dueño vinculado ven los campos de «Redes») o desde /mi-club. Con un correo escrito, la ficha
-- enseña el botón «Correo», que abre el programa de correo de quien lo pulsa.
-- Solo se guarda si tiene forma de correo (algo@algo.algo, sin espacios, hasta 200 caracteres).
-- =====================================================================================

alter table public.clubs add column if not exists email text;

alter table public.clubs drop constraint if exists clubs_email_ok;
alter table public.clubs add constraint clubs_email_ok check (
  email is null or (char_length(email) <= 200 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);

-- La ficha pide todas las columnas: sin este permiso de lectura, la ficha dejaría de cargar para quien no ha iniciado sesión.
grant select (email) on public.clubs to anon, authenticated;
-- Editar: las reglas de la tabla ya dejan cambiar la ficha solo al admin y al dueño vinculado.
grant update (email) on public.clubs to authenticated;

select 'Los locales ya pueden tener correo de contacto' as resultado;
