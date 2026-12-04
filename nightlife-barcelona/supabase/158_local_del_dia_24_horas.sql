-- 158 · Local del día: 24 horas enteras desde que empieza (04/12/2026)
--
-- «Debe durar 24 h íntegras desde que lo pongo, no en un rango de horas.» Hasta ahora el local del día iba de 6:00 a 6:00:
-- si lo ponías para hoy a las 11:40, solo salía unas 18 horas. Ahora cada local del día sale 24 horas seguidas:
--
--   · Si lo pones para hoy, empieza en ese momento y acaba mañana a la misma hora.
--   · Si lo programas para otro día, empieza ese día a las 6:00. Si el de antes aún no ha cumplido sus 24 horas, empieza
--     justo cuando acaba (nunca salen dos a la vez y nadie pierde horas).
--   · Si cambias el local de un día que ya ha empezado, el nuevo empieza en ese momento con sus 24 horas.
--
-- Se calcula solo al guardar (no hay que hacer nada). Las cifras (vistas y toques) siguen apuntadas por día.

alter table public.local_del_dia add column if not exists assigned_at timestamptz not null default now();
alter table public.local_del_dia add column if not exists starts_at timestamptz;
alter table public.local_del_dia add column if not exists ends_at timestamptz;

create index if not exists local_del_dia_live_idx on public.local_del_dia (city, starts_at, ends_at);

-- Al poner un local nuevo en un día, o cambiar el local de un día, cuenta desde ahora.
create or replace function public.local_del_dia_before()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.assigned_at := now();
    new.starts_at := null;
    new.ends_at := null;
  elsif new.club_id is distinct from old.club_id then
    new.assigned_at := now();
    new.starts_at := null;
    new.ends_at := null;
  end if;
  return new;
end $$;

drop trigger if exists local_del_dia_before on public.local_del_dia;
create trigger local_del_dia_before
  before insert or update on public.local_del_dia
  for each row execute function public.local_del_dia_before();

-- Reparte las horas de una ciudad, día a día, desde anteayer en adelante.
create or replace function public.local_del_dia_recalc(p_city text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_start timestamptz;
  v_prev_end timestamptz := null;
  v_today date := ((now() at time zone 'Europe/Madrid') - interval '6 hours')::date;
begin
  for r in
    select day, city, assigned_at, starts_at
    from public.local_del_dia
    where city = p_city and day >= v_today - 2
    order by day
  loop
    if r.starts_at is not null and r.starts_at <= now() then
      -- Ya ha empezado: no se mueve.
      v_start := r.starts_at;
    else
      v_start := (r.day::timestamp + interval '6 hours') at time zone 'Europe/Madrid';
      if r.assigned_at > v_start then
        v_start := r.assigned_at;
      end if;
      if v_prev_end is not null and v_prev_end > v_start then
        v_start := v_prev_end;
      end if;
    end if;
    update public.local_del_dia
      set starts_at = v_start, ends_at = v_start + interval '24 hours'
      where day = r.day and city = r.city
        and (starts_at is distinct from v_start or ends_at is distinct from v_start + interval '24 hours');
    v_prev_end := v_start + interval '24 hours';
  end loop;
end $$;

revoke all on function public.local_del_dia_recalc(text) from public, anon, authenticated;

create or replace function public.local_del_dia_after()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- El propio recálculo cambia filas: que no se llame a sí mismo.
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  perform public.local_del_dia_recalc('barcelona');
  perform public.local_del_dia_recalc('madrid');
  return null;
end $$;

drop trigger if exists local_del_dia_after on public.local_del_dia;
create trigger local_del_dia_after
  after insert or update or delete on public.local_del_dia
  for each statement execute function public.local_del_dia_after();

-- Lo que ya estaba puesto: se calcula ahora.
select public.local_del_dia_recalc('barcelona');
select public.local_del_dia_recalc('madrid');

-- El público ve solo el que está saliendo ahora mismo.
drop policy if exists "Local del día: el de hoy para todos" on public.local_del_dia;
drop policy if exists "Local del día: el de ahora para todos" on public.local_del_dia;
create policy "Local del día: el de ahora para todos" on public.local_del_dia for select
  using ((starts_at <= now() and ends_at > now()) or public.is_noctua_admin());

-- Vistas y toques: al que está saliendo ahora (se apuntan en su día).
create or replace function public.local_del_dia_hit(p_city text, p_kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date;
begin
  if p_kind not in ('view', 'click') then
    return;
  end if;
  select day into v_day
  from public.local_del_dia
  where city = p_city and starts_at <= now() and ends_at > now()
  order by starts_at desc
  limit 1;
  if v_day is null then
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

select 'Local del día: 24 horas desde que empieza' as resultado;
