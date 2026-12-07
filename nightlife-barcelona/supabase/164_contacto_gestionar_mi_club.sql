-- 164 · Formulario de contacto: «Gestionar mi club o evento» y «Sugerir un esencial» daban error (07/12/2026).
--
-- La tabla contact_messages solo aceptaba 5 tipos de mensaje (user_support, report_issue, suggest_venue,
-- club_partnership, festival_partnership). Los dos tipos que se añadieron después a la web —owner_access
-- («Gestionar mi club o evento», el botón principal de /para-locales) y suggest_essential— chocaban con esa
-- regla y el mensaje no se guardaba: la persona veía «No se pudo enviar». Comprobado el 07/12/2026 con una
-- prueba que no guardó nada: los 5 tipos antiguos entran; esos dos, no.
--
-- Esto solo amplía la lista de tipos permitidos. No toca ningún mensaje ni ninguna otra regla.

alter table public.contact_messages drop constraint if exists contact_messages_type_check;

alter table public.contact_messages add constraint contact_messages_type_check check (
  type = any (array[
    'user_support',
    'report_issue',
    'suggest_venue',
    'suggest_essential',
    'club_partnership',
    'festival_partnership',
    'owner_access'
  ]::text[])
);

-- Comprobación: debe salir la regla nueva con los 7 tipos.
select conname, pg_get_constraintdef(oid) as regla
from pg_constraint
where conrelid = 'public.contact_messages'::regclass and conname = 'contact_messages_type_check';
