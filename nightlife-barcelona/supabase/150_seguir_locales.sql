-- 150 · «Seguir» locales: aviso en la campana cuando cambia algo importante (29/11/2026)
--
-- Los favoritos de locales pasan a llamarse «Seguir» en la web (es la misma tabla, favorites con item_type = 'club': nadie pierde
-- nada). Desde ahora, cuando un local que sigues cambia algo importante, te llega un aviso a la campana:
--   · horario: hours, open_days o los avisos de cierre / horario especial (schedule_notices)
--   · cierra temporalmente / vuelve a abrir (temporarily_closed)
--   · promo nueva: la promo de la ficha (discount_info), la promo flash o una promo del Código Noctua (club_promos)
--   · sesiones semanales: una nueva, una cambiada o una quitada (club_sessions)
--
-- Reglas para no dar la lata:
--   · Solo locales visibles (hidden = false) y solo si el valor cambia de verdad.
--   · Como mucho un aviso por persona, local y tipo de cambio cada 12 horas (si el dueño edita cinco veces seguidas, llega uno).
--   · Quien hace el cambio (el dueño o tú) no se avisa a sí mismo.
--   · Si algo falla al avisar, el cambio del local se guarda igual.
--   · Para un SQL masivo que no deba avisar a nadie, pon antes en la misma ejecución:  set local noctua.silent = 'on';
--     (dentro de un begin; … commit;)
--
-- El texto se guarda en castellano (title/body) y la web lo enseña traducido con change_kind y club_name; link lleva a la ficha.

alter table public.notifications add column if not exists link text;
alter table public.notifications add column if not exists club_id bigint references public.clubs(id) on delete cascade;
alter table public.notifications add column if not exists change_kind text;
alter table public.notifications add column if not exists club_name text;

create index if not exists notifications_follow_recent
  on public.notifications (club_id, change_kind, created_at desc)
  where type = 'follow_update';

-- Avisa a quien sigue el local p_club de un cambio de tipo p_kind (hours | closed | reopened | promo | session).
create or replace function public.noctua_follow_notify(p_club bigint, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare
  c record;
  v_title text;
  v_body text;
begin
  if coalesce(current_setting('noctua.silent', true), '') = 'on' then return; end if;

  select id, name, slug, hidden, owner_user_id into c from public.clubs where id = p_club;
  if c.id is null or coalesce(c.hidden, false) then return; end if;

  v_title := case p_kind
    when 'hours'    then 'Ha cambiado el horario de ' || c.name
    when 'closed'   then c.name || ' cierra temporalmente'
    when 'reopened' then c.name || ' vuelve a abrir'
    when 'promo'    then c.name || ' tiene una promo nueva'
    when 'session'  then c.name || ' ha cambiado sus sesiones'
    else 'Novedades en ' || c.name
  end;
  v_body := 'Míralo en su ficha.';

  insert into public.notifications (user_id, title, body, type, link, club_id, change_kind, club_name)
  select distinct f.user_id, left(v_title, 200), v_body, 'follow_update',
         case when c.slug is not null then '/clubs/' || c.slug end, c.id, p_kind, left(c.name, 120)
  from public.favorites f
  where f.item_type = 'club'
    and f.item_id = c.id
    and f.user_id is not null
    and f.user_id is distinct from auth.uid()
    and f.user_id is distinct from c.owner_user_id
    and not exists (
      select 1 from public.notifications n
      where n.type = 'follow_update'
        and n.club_id = c.id
        and n.change_kind = p_kind
        and n.user_id = f.user_id
        and n.created_at > now() - interval '12 hours'
    );
exception when others then
  return;
end $$;

revoke all on function public.noctua_follow_notify(bigint, text) from public, anon, authenticated;

-- Cambios en la ficha del local.
create or replace function public.noctua_follow_clubs_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.hours is distinct from old.hours
     or new.open_days is distinct from old.open_days
     or new.schedule_notices is distinct from old.schedule_notices then
    perform public.noctua_follow_notify(new.id, 'hours');
  end if;

  if coalesce(new.temporarily_closed, false) and not coalesce(old.temporarily_closed, false) then
    perform public.noctua_follow_notify(new.id, 'closed');
  elsif coalesce(old.temporarily_closed, false) and not coalesce(new.temporarily_closed, false) then
    perform public.noctua_follow_notify(new.id, 'reopened');
  end if;

  -- Promo: solo cuando hay una nueva (quitarla no avisa).
  if (nullif(btrim(coalesce(new.discount_info, '')), '') is not null and new.discount_info is distinct from old.discount_info)
     or (nullif(btrim(coalesce(new.flash_promo, '')), '') is not null and new.flash_promo is distinct from old.flash_promo) then
    perform public.noctua_follow_notify(new.id, 'promo');
  end if;

  return null;
exception when others then
  return null;
end $$;

drop trigger if exists noctua_follow_clubs on public.clubs;
create trigger noctua_follow_clubs
  after update on public.clubs
  for each row execute function public.noctua_follow_clubs_trg();

-- Sesiones semanales: nueva, cambiada (sin contar orden ni foto) o quitada.
create or replace function public.noctua_follow_sessions_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.noctua_follow_notify(new.club_id, 'session');
  elsif tg_op = 'DELETE' then
    perform public.noctua_follow_notify(old.club_id, 'session');
  elsif (to_jsonb(new) - 'sort_order' - 'image' - 'updated_at') is distinct from (to_jsonb(old) - 'sort_order' - 'image' - 'updated_at') then
    perform public.noctua_follow_notify(new.club_id, 'session');
  end if;
  return null;
exception when others then
  return null;
end $$;

drop trigger if exists noctua_follow_sessions on public.club_sessions;
create trigger noctua_follow_sessions
  after insert or update or delete on public.club_sessions
  for each row execute function public.noctua_follow_sessions_trg();

-- Promos del Código Noctua: una nueva activa, o una que se vuelve a activar.
create or replace function public.noctua_follow_promos_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.active, false) and (tg_op = 'INSERT' or not coalesce(old.active, false)) then
    perform public.noctua_follow_notify(new.club_id, 'promo');
  end if;
  return null;
exception when others then
  return null;
end $$;

drop trigger if exists noctua_follow_promos on public.club_promos;
create trigger noctua_follow_promos
  after insert or update on public.club_promos
  for each row execute function public.noctua_follow_promos_trg();

-- Comprobación: los tres triggers creados y cuánta gente sigue algún local ahora mismo.
select tgname as trigger_creado from pg_trigger where tgname in ('noctua_follow_clubs', 'noctua_follow_sessions', 'noctua_follow_promos') order by 1;
select count(distinct user_id) as personas_que_siguen_algun_local, count(*) as locales_seguidos
from public.favorites where item_type = 'club';
