-- =====================================================================================
-- Noctua · Tipo de local «Local» · 14/12/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- El admin y «Mi club» ofrecen el tipo «Local» (la web lo enseña como «Local de ocio»), pero la base de datos no lo
-- aceptaba: al cambiar una ficha de «Discoteca» a «Local» salía el error «violates check constraint clubs_venue_type_check».
-- Se rehace la regla con los 6 tipos de siempre más «Local».
-- =====================================================================================

alter table public.clubs drop constraint if exists clubs_venue_type_check;
alter table public.clubs add constraint clubs_venue_type_check check (
  venue_type is null
  or venue_type in ('Bar de billar', 'Bar musical', 'Coctelería', 'Discoteca', 'Karaoke', 'Pub', 'Local')
);

-- Comprobación: debe salir «true».
select pg_get_constraintdef(oid) like '%''Local''%' as local_aceptado
from pg_constraint
where conrelid = 'public.clubs'::regclass and conname = 'clubs_venue_type_check';
