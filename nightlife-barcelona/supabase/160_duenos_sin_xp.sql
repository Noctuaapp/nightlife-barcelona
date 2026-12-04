-- 160 · Los dueños de un local no ganan XP (04/12/2026)
--
-- «Si un usuario tiene vinculado su local no debería tener pulsera ni ganancia de XP.» Quien tiene un club vinculado
-- (clubs.owner_user_id) ya no suma XP por nada: ni check-ins, ni rachas, ni retos, ni invitaciones. En su perfil, en vez de
-- la pulsera, lleva la acreditación de su local. El XP que ya tuviera se queda guardado tal cual (si algún día deja de
-- tener local, sigue desde ahí).
--
-- Dos frenos, por si una de las vías de XP no pasa por la otra:
--   · xp_events: no se apunta ninguna ganancia nueva de un dueño.
--   · profiles.xp: si algo intenta subirle el XP a un dueño, se queda como estaba.

create or replace function public.noctua_owner_no_xp_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.clubs where owner_user_id = new.user_id) then
    return null; -- no se guarda
  end if;
  return new;
end $$;

drop trigger if exists noctua_owner_no_xp_event on public.xp_events;
create trigger noctua_owner_no_xp_event
  before insert on public.xp_events
  for each row execute function public.noctua_owner_no_xp_event();

create or replace function public.noctua_owner_keep_xp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.xp, 0) > coalesce(old.xp, 0)
     and exists (select 1 from public.clubs where owner_user_id = new.id) then
    new.xp := old.xp;
  end if;
  return new;
end $$;

drop trigger if exists noctua_owner_keep_xp on public.profiles;
create trigger noctua_owner_keep_xp
  before update of xp on public.profiles
  for each row execute function public.noctua_owner_keep_xp();

select 'Los dueños de un local ya no ganan XP' as resultado;
