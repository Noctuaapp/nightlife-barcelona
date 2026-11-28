-- =====================================================================================
-- Noctua · Revisión de la marca «Ambiente LGTBI+» (lgtbi_friendly) · 28/11/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- Desde hoy los locales con esta marca solo salen en Sorpréndeme y en Planifica tu noche si se pide el filtro LGTBI+.
-- Por eso la marca tiene que querer decir «local de ambiente LGTBI+», no «acepta a todo el mundo». Revisadas las fichas
-- publicadas el 28/11/2026:
--
-- 1) Locales de ambiente LGTBI+ que NO tenían la marca (su propia descripción lo dice). Se les pone.
-- 2) Locales con la marca cuya ficha describe un bar o una sala normal (sin nada LGTBI+). Se les quita: así vuelven a salir
--    en Sorpréndeme y en los planes para todo el mundo. Si alguno sí es de ambiente LGTBI+, borra su línea antes de ejecutar.
--
-- Cada línea comprueba el número y el nombre del local, para no tocar otro por error.
-- =====================================================================================

-- 1) Se les pone la marca.
update public.clubs set lgtbi_friendly = true where id = 30 and name ilike 'Arena Xperience%';      -- «referente de la escena LGTBIQ+»
update public.clubs set lgtbi_friendly = true where id = 31 and name ilike 'Safari Disco Club%';    -- «ocio nocturno LGTBIQ+»
update public.clubs set lgtbi_friendly = true where id = 58 and name ilike 'Punto BCN%';            -- «clásico bar gay del Gaixample»
update public.clubs set lgtbi_friendly = true where id = 346 and name ilike 'The Black Room%';      -- «club de ambiente LGTBI+»
update public.clubs set lgtbi_friendly = true where id = 673 and name ilike 'Candy Darling%';       -- «bar y club queer»
update public.clubs set lgtbi_friendly = true where id = 681 and name ilike 'The Moon Tropical%';   -- «bar gay»

-- 2) Se les quita la marca.
update public.clubs set lgtbi_friendly = false where id = 248 and name ilike 'Sala River%';               -- sala de conciertos (L'Hospitalet)
update public.clubs set lgtbi_friendly = false where id = 243 and name ilike 'Coctelería Mary Pickford%'; -- coctelería clásica (L'Hospitalet)
update public.clubs set lgtbi_friendly = false where id = 578 and name ilike 'Milenio Music Bar%';        -- bar con billar y dardos (Sant Feliu)
update public.clubs set lgtbi_friendly = false where id = 240 and name ilike 'Kf% Ol%';                   -- local de copas (L'Hospitalet)
update public.clubs set lgtbi_friendly = false where id = 654 and name ilike 'Sala Casanovas%';           -- sala de fiestas (Santa Coloma)
update public.clubs set lgtbi_friendly = false where id = 249 and name ilike 'Karaoke Rooms%';            -- karaoke (L'Hospitalet)

-- Cómo queda: todos los locales publicados con la marca.
select id, name, neighborhood from public.clubs where lgtbi_friendly = true and hidden = false order by name;
