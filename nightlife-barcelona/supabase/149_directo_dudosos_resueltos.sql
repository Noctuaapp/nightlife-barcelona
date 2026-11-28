-- 149 · «Música en directo» y «DJ»: los 16 locales dudosos del SQL 148 (29/11/2026)
--
-- Decidido con Jordi:
--   · Quitar «Música en directo»: Comedy Clubhouse (es comedia), Lo de Carmen (drag y karaoke), Sala Continental,
--     El Col·leccionista y Absenta. También Bobby's Free, Sensa, Pez Bruja y Trikini (Jordi no los conoce: mejor sin la etiqueta).
--   · Pasan a «DJ» (y sin directo): El Cangrejo, New Fizz y MiCandé.
--   · Se quedan con directo (no se tocan): Shenanigans, Shamrock, George Payne y Philharmonic (pubs con bandas).
--
-- Solo toca esos 16 locales (por id) y cada cambio comprueba además el nombre. No crea ni borra nada más.

-- 1) Sin «Música en directo».
update public.clubs
set live_music = false
where id in (41, 49, 234, 292, 301, 305, 347, 348, 374, 378, 389, 492, 516, 661, 679, 682)
  and (
       name ilike '%comedy%'
    or name ilike '%carmen%'
    or name ilike '%continental%'
    or name ilike '%leccionista%'
    or name ilike '%absenta%'
    or name ilike '%bobby%'
    or name ilike '%sensa%'
    or name ilike '%pez bruja%'
    or name ilike '%trikini%'
  );

-- 2) A «DJ», sin directo.
update public.clubs
set dj = true, live_music = false
where id in (41, 49, 234, 292, 301, 305, 347, 348, 374, 378, 389, 492, 516, 661, 679, 682)
  and (
       name ilike '%cangrejo%'
    or name ilike '%fizz%'
    or name ilike '%micand%'
  );

-- Comprobación: los 16, con cómo quedan. Solo deberían seguir con directo los 4 pubs (Shenanigans, Shamrock,
-- George Payne y Philharmonic); con DJ, El Cangrejo, New Fizz y MiCandé.
select id, name, live_music as directo, dj
from public.clubs
where id in (41, 49, 234, 292, 301, 305, 347, 348, 374, 378, 389, 492, 516, 661, 679, 682)
order by live_music desc, dj desc, name;
