-- =====================================================================================
-- Noctua · Teléfono de los clubs, direcciones antiguas al renombrar, 2 horarios y Horrorland 2027 · 26/11/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema. No borra nada.
--
-- 1. Teléfono del local (clubs.phone): se edita en Admin › Clubs y en Mi club, y la ficha enseña el botón «Llamar».
-- 2. Direcciones antiguas (clubs.old_slugs): al cambiar el nombre (y con él la dirección web) de un club, su dirección
--    vieja se guarda y la web la redirige a la nueva. Antes daba 404 y se perdía lo que Google ya tenía: le pasó a
--    /clubs/charlie-privee (ahora /clubs/tres-rombos), que se recupera aquí.
-- 3. Dos horarios que la web no sabía leer: Razzmatazz y New Hemisferium.
-- 4. Horrorland 2027 en Eventos (fechas aproximadas, por confirmar).
-- 5. Comprobación de El Sabor Cubano (para sus reseñas de Google).
-- =====================================================================================

-- 1) Teléfono ------------------------------------------------------------------------
alter table public.clubs add column if not exists phone text;

-- 2) Direcciones antiguas ------------------------------------------------------------
alter table public.clubs add column if not exists old_slugs text[] not null default '{}';
create index if not exists clubs_old_slugs_idx on public.clubs using gin (old_slugs);

-- Cuando cambia el slug, el viejo se apunta en old_slugs. Solo lo cambia el admin (o el editor SQL): para un dueño,
-- old_slugs no se puede tocar (si pudiera, podría «quedarse» con la dirección de otro local).
-- El nombre empieza por «zz_» para que se ejecute después de los demás triggers de clubs.
create or replace function public.clubs_remember_old_slug()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_noctua_admin() then
    new.old_slugs := old.old_slugs;
    return new;
  end if;
  if old.slug is not null and btrim(old.slug) <> '' and new.slug is distinct from old.slug then
    new.old_slugs := array(
      select distinct s from unnest(coalesce(new.old_slugs, '{}') || old.slug) as s
      where s is distinct from new.slug
    );
  end if;
  return new;
end $$;

drop trigger if exists zz_clubs_remember_old_slug on public.clubs;
create trigger zz_clubs_remember_old_slug
before update on public.clubs
for each row execute function public.clubs_remember_old_slug();

-- Charlie Privée → Tres Rombos: su dirección vieja vuelve a funcionar (si ningún otro local visible la usa).
update public.clubs set old_slugs = array(select distinct s from unnest(old_slugs || 'charlie-privee'::text) as s)
where slug = 'tres-rombos'
  and not ('charlie-privee' = any(old_slugs))
  and not exists (select 1 from public.clubs c where c.slug = 'charlie-privee' and c.hidden = false);

-- 3) Horarios ------------------------------------------------------------------------
-- Razzmatazz: «Jueves-Sábado» con los días escritos enteros no se entendía (no salía «abierto ahora»). Mismo horario.
update public.clubs set hours = 'J-S 00:00-06:00'
where name = 'Razzmatazz' and hours = 'Jueves-Sábado 00:00-06:00';

-- New Hemisferium: los tramos «18:00-22:00» sin día detrás de una coma se leían como «todos los días» (salía abierto
-- el domingo, que cierra). Mismo horario, con el día en cada tramo.
update public.clubs set hours = 'L 18:00-22:00 | M-J 09:00-15:00 | M-J 18:00-22:00 | V 09:00-15:00 | V 18:00-02:30 | S 12:00-15:00 | S 19:00-02:30'
where name = 'New Hemisferium Cocktails&Drinks'
  and hours = 'L 18:00-22:00 | M-J 09:00-15:00, 18:00-22:00 | V 09:00-15:00, 18:00-02:30 | S 12:00-15:00, 19:00-02:30';

-- 4) Horrorland 2027 -----------------------------------------------------------------
-- Scream park de Halloween en Illa Fantasia (Vilassar de Dalt). Suele abrir de mediados de octubre a mediados de
-- noviembre; las fechas de 2027 aún no son oficiales, así que van aproximadas y la descripción lo dice.
insert into public.events (title, date, date_end, price, description, website, ticket_url, club_name, address, latitude, longitude, hidden, featured, sold_out, vip_tables, recurring)
select 'Horrorland 2027', '2027-10-15'::date, '2027-11-14'::date, 'Aún sin precio de 2027',
       'Parque del terror de Halloween en Illa Fantasia, a unos 30 minutos de Barcelona: casas encantadas, una «extreme house», zonas con actores, espectáculos y zona de comida. Abre por las tardes y noches durante unas semanas entre octubre y noviembre. Fechas de 2027 aproximadas: por confirmar cuando la organización las publique.',
       null, null, 'Illa Fantasia, Vilassar de Dalt', 'Finca Mas Brassó, s/n, 08339 Vilassar de Dalt, Barcelona',
       41.50425, 2.36400, false, false, false, false, true
where not exists (select 1 from public.events e where e.title ilike 'Horrorland%2027%');

-- 5) Comprobaciones ------------------------------------------------------------------
-- a) Las dos columnas nuevas y el trigger (3 filas).
select 'columna' as que, column_name as nombre from information_schema.columns
where table_schema = 'public' and table_name = 'clubs' and column_name in ('phone', 'old_slugs')
union all
select 'trigger', tgname::text from pg_trigger where tgname = 'zz_clubs_remember_old_slug';

-- b) El Sabor Cubano: si google_place_id está vacío, el proceso diario de Google aún no lo ha encontrado; si tiene
--    place_id pero google_reviews_at está vacío, sus reseñas llegan en la próxima pasada.
select id, name, slug, hidden, city, google_place_id, google_review_count, google_reviews_at, manual_photos
from public.clubs where name ilike '%sabor cubano%';
