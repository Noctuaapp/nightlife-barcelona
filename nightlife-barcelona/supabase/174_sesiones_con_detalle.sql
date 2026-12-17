-- 174 · Sesiones semanales con más detalle (17/12/2026)
--
-- Las sesiones que se repiten cada semana (club_sessions: «Viernes · RazzClub») solo tenían nombre, día, música, precio, dress
-- code y foto. Ahora pueden llevar también:
--   · description: una descripción breve de la noche;
--   · start_time / end_time: el horario de esa sesión (texto, «23:30», «06:00»);
--   · lineup: las salas o sesiones de esa noche con sus DJs y su música, como lista:
--       [{"room": "Sala Razz", "djs": "DJ X, DJ Y", "music": "Techno"}, …]
--   · ticket_url: el enlace para comprar las entradas de esa sesión (si no tiene, la ficha usa el de entradas del local).
-- En la ficha del local, al tocar la sesión se despliega todo esto debajo, dentro de «Próximas noches».
-- Todo es opcional: las sesiones de antes siguen igual. Se puede ejecutar más de una vez.

alter table public.club_sessions add column if not exists description text;
alter table public.club_sessions add column if not exists start_time text;
alter table public.club_sessions add column if not exists end_time text;
alter table public.club_sessions add column if not exists lineup jsonb;
alter table public.club_sessions add column if not exists ticket_url text;

-- Que lineup sea siempre una lista (o vacío), para que la ficha no tenga que adivinar.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'club_sessions_lineup_is_array' and conrelid = 'public.club_sessions'::regclass) then
    alter table public.club_sessions
      add constraint club_sessions_lineup_is_array check (lineup is null or jsonb_typeof(lineup) = 'array');
  end if;
end $$;
