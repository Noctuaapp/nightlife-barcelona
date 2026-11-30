-- 153 · Perfil nuevo: número de socio y avisos que se pueden apagar (30/11/2026)
--
-- 1) Número de socio (sale en la pulsera del perfil: «Socio 0247»). Cada cuenta tiene uno fijo, por orden de registro:
--    las que ya existen se numeran ahora por la fecha en que se crearon; las nuevas cogen el siguiente. No cambia nunca
--    (si alguien borra su cuenta, su número no se reutiliza) y nadie puede cambiarse el suyo desde la web.
-- 2) Avisos de los locales que sigues (SQL 150): cada persona puede apagar los de horario, los de promos o los de sesiones
--    desde Perfil › Cuenta. Se guarda en profiles.follow_alerts, p. ej. {"promo": false}. Lo que no está apagado, llega.

-- 1) Número de socio -----------------------------------------------------------------------
alter table public.profiles add column if not exists member_no integer;

create sequence if not exists public.noctua_member_no_seq;

-- Numerar las cuentas que aún no tienen número, por orden de registro (después de las que ya lo tuvieran).
with base as (select coalesce(max(member_no), 0) as m from public.profiles),
ordered as (
  select p.id, row_number() over (order by u.created_at, p.id) as rn
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.member_no is null
)
update public.profiles p
set member_no = (select m from base) + o.rn
from ordered o
where p.id = o.id;

select setval('public.noctua_member_no_seq', greatest(coalesce((select max(member_no) from public.profiles), 0), 1), (select max(member_no) from public.profiles) is not null);

create unique index if not exists profiles_member_no_key on public.profiles (member_no) where member_no is not null;

-- Las cuentas nuevas cogen el siguiente número; el número no se puede cambiar desde la web.
create or replace function public.noctua_member_no_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.member_no is null or current_user in ('anon', 'authenticated') then
      new.member_no := nextval('public.noctua_member_no_seq');
    end if;
  elsif new.member_no is distinct from old.member_no and current_user in ('anon', 'authenticated') then
    new.member_no := old.member_no;
  end if;
  return new;
end $$;

drop trigger if exists noctua_member_no on public.profiles;
create trigger noctua_member_no
  before insert or update on public.profiles
  for each row execute function public.noctua_member_no_trg();

-- 2) Avisos que se pueden apagar ----------------------------------------------------------------
alter table public.profiles add column if not exists follow_alerts jsonb not null default '{}'::jsonb;

-- Igual que en el SQL 150, más una condición: no avisar a quien ha apagado ese tipo de aviso.
-- hours, closed y reopened van juntos («Horarios y cierres»); promo y session, cada uno por su lado.
create or replace function public.noctua_follow_notify(p_club bigint, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare
  c record;
  v_title text;
  v_body text;
  v_group text;
begin
  if coalesce(current_setting('noctua.silent', true), '') = 'on' then return; end if;

  select id, name, slug, hidden, owner_user_id into c from public.clubs where id = p_club;
  if c.id is null or coalesce(c.hidden, false) then return; end if;

  v_group := case when p_kind in ('hours', 'closed', 'reopened') then 'hours' else p_kind end;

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
  left join public.profiles pr on pr.id = f.user_id
  where f.item_type = 'club'
    and f.item_id = c.id
    and f.user_id is not null
    and f.user_id is distinct from auth.uid()
    and f.user_id is distinct from c.owner_user_id
    and coalesce((pr.follow_alerts ->> v_group)::boolean, true)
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

-- Comprobación: cuántas cuentas tienen número y cuál es el último.
select count(member_no) as cuentas_con_numero, max(member_no) as ultimo_numero from public.profiles;
