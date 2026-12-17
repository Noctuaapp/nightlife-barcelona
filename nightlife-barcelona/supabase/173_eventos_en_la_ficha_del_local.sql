-- 173 · Eventos en la ficha del local (17/12/2026)
--
-- Un evento se puede vincular a un local de Noctua desde Admin › Eventos («Ficha del local en Noctua») o desde
-- Admin › Herramientas › «Eventos sin ficha de local». Con el evento vinculado:
--   · sale en «Próximas noches» de la ficha del local;
--   · la ficha del evento enlaza a la del local.
-- La columna events.club_id ya existía. Esto solo:
--   1. quita los vínculos rotos (eventos que apuntan a un local que ya no existe), que no llevaban a ninguna parte;
--   2. hace que, si se borra un local, sus eventos se queden sin vincular en vez de apuntar a la nada;
--   3. añade un índice para que la ficha del local encuentre sus eventos al momento.
-- Se puede ejecutar más de una vez.

update public.events e
set club_id = null
where e.club_id is not null
  and not exists (select 1 from public.clubs c where c.id = e.club_id);

do $$
begin
  -- Solo si events.club_id aún no tiene ninguna clave ajena (con el nombre que sea).
  if not exists (
    select 1 from pg_constraint k
    join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
    where k.conrelid = 'public.events'::regclass and k.contype = 'f' and a.attname = 'club_id'
  ) then
    alter table public.events
      add constraint events_club_id_fkey foreign key (club_id) references public.clubs(id) on delete set null;
  end if;
end $$;

create index if not exists events_club_id_idx on public.events (club_id) where club_id is not null;
