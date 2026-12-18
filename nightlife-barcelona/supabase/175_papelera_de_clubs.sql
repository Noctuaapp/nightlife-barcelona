-- 175 · Papelera de clubs (18/12/2026)
--
-- Antes, «Eliminar» borraba el club para siempre. Ahora, desde Admin › Clubs, eliminar (uno o la lista entera de golpe) lo
-- manda a la papelera: se marca con la fecha en deleted_at y queda oculto. Desde el filtro «Papelera» se puede restaurar (vuelve
-- tal cual estaba, oculto) o eliminar para siempre.
--   1. deleted_at: cuándo se mandó a la papelera (vacío = no está en la papelera).
--   2. Un club en la papelera está siempre oculto: aunque algo (p. ej. «Mostrar todos») intente publicarlo, sigue oculto hasta
--      que se restaure.
-- Se puede ejecutar más de una vez.

alter table public.clubs add column if not exists deleted_at timestamptz;

create index if not exists clubs_deleted_at_idx on public.clubs (deleted_at) where deleted_at is not null;

create or replace function public.clubs_keep_deleted_hidden()
returns trigger
language plpgsql
as $$
begin
  if new.deleted_at is not null then
    new.hidden := true;
  end if;
  return new;
end;
$$;

drop trigger if exists clubs_keep_deleted_hidden on public.clubs;
create trigger clubs_keep_deleted_hidden
  before insert or update on public.clubs
  for each row execute function public.clubs_keep_deleted_hidden();
