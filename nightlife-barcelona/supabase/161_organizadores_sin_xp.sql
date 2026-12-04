-- 161 · Los organizadores de eventos tampoco ganan XP (04/12/2026)
--
-- Igual que los dueños de un local (160): quien tiene un evento vinculado (events.owner_user_id) no suma XP por nada y en su
-- perfil lleva la acreditación de organizador en vez de la pulsera. El XP que ya tuviera se queda como estaba.
-- Cambia las dos mismas reglas del 160 para que miren también los eventos.

create or replace function public.noctua_owner_no_xp_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.clubs where owner_user_id = new.user_id)
     or exists (select 1 from public.events where owner_user_id = new.user_id) then
    return null; -- no se guarda
  end if;
  return new;
end $$;

create or replace function public.noctua_owner_keep_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.xp, 0) > coalesce(old.xp, 0)
     and (exists (select 1 from public.clubs where owner_user_id = new.id)
          or exists (select 1 from public.events where owner_user_id = new.id)) then
    new.xp := old.xp;
  end if;
  return new;
end $$;

-- Por si el 160 no se ha ejecutado: las reglas, puestas.
drop trigger if exists noctua_owner_no_xp_event on public.xp_events;
create trigger noctua_owner_no_xp_event
  before insert on public.xp_events
  for each row execute function public.noctua_owner_no_xp_event();

drop trigger if exists noctua_owner_keep_xp on public.profiles;
create trigger noctua_owner_keep_xp
  before update of xp on public.profiles
  for each row execute function public.noctua_owner_keep_xp();

select 'Dueños y organizadores ya no ganan XP' as resultado;
