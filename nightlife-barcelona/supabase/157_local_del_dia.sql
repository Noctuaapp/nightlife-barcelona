-- 157 · Local del día (04/12/2026)
--
-- Un local que ha pagado por salir un día concreto. Ese día, al entrar en la portada, sale una tarjeta suave abajo con
-- «Local del día» y la etiqueta «Patrocinado» (es publicidad: tiene que poder reconocerse, LSSI art. 20). Sale una sola
-- vez por día y dispositivo, y se cierra con la X.
--
--   · public.local_del_dia: un local por día y ciudad, con una frase opcional («2x1 hasta la 1:00»). La pone el admin
--     en Admin › Local del día. El público solo puede leer el del día en curso (el día cambia a las 6:00, como la noche).
--   · public.local_del_dia_stats: cuántas veces se ha enseñado y cuántas se ha tocado. Solo lo ve el admin.
--   · local_del_dia_hit(): la web suma una vista o un toque. No guarda nada de quién.

create table if not exists public.local_del_dia (
  day date not null,
  city text not null default 'barcelona' check (city in ('barcelona', 'madrid')),
  club_id bigint not null references public.clubs(id) on delete cascade,
  tagline text check (tagline is null or char_length(tagline) <= 90),
  created_at timestamptz not null default now(),
  primary key (day, city)
);

alter table public.local_del_dia enable row level security;

drop policy if exists "Local del día: el de hoy para todos" on public.local_del_dia;
create policy "Local del día: el de hoy para todos" on public.local_del_dia for select
  using (day = ((now() at time zone 'Europe/Madrid') - interval '6 hours')::date or public.is_noctua_admin());

drop policy if exists "Local del día: solo admin crea" on public.local_del_dia;
create policy "Local del día: solo admin crea" on public.local_del_dia for insert to authenticated
  with check (public.is_noctua_admin());

drop policy if exists "Local del día: solo admin cambia" on public.local_del_dia;
create policy "Local del día: solo admin cambia" on public.local_del_dia for update to authenticated
  using (public.is_noctua_admin()) with check (public.is_noctua_admin());

drop policy if exists "Local del día: solo admin borra" on public.local_del_dia;
create policy "Local del día: solo admin borra" on public.local_del_dia for delete to authenticated
  using (public.is_noctua_admin());

grant select on public.local_del_dia to anon, authenticated;
grant insert, update, delete on public.local_del_dia to authenticated;

create table if not exists public.local_del_dia_stats (
  day date not null,
  city text not null,
  views integer not null default 0,
  clicks integer not null default 0,
  primary key (day, city)
);

alter table public.local_del_dia_stats enable row level security;

drop policy if exists "Local del día: cifras solo admin" on public.local_del_dia_stats;
create policy "Local del día: cifras solo admin" on public.local_del_dia_stats for select to authenticated
  using (public.is_noctua_admin());

revoke all on public.local_del_dia_stats from anon;
grant select on public.local_del_dia_stats to authenticated;

create or replace function public.local_del_dia_hit(p_city text, p_kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := ((now() at time zone 'Europe/Madrid') - interval '6 hours')::date;
begin
  if p_kind not in ('view', 'click') then
    return;
  end if;
  -- Solo si hoy hay local del día en esa ciudad.
  if not exists (select 1 from public.local_del_dia where day = v_day and city = p_city) then
    return;
  end if;
  insert into public.local_del_dia_stats as s (day, city, views, clicks)
  values (v_day, p_city, (p_kind = 'view')::int, (p_kind = 'click')::int)
  on conflict (day, city) do update
    set views = s.views + (p_kind = 'view')::int,
        clicks = s.clicks + (p_kind = 'click')::int;
end $$;

revoke all on function public.local_del_dia_hit(text, text) from public;
grant execute on function public.local_del_dia_hit(text, text) to anon, authenticated;

select 'Local del día listo' as resultado;
