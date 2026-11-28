-- =====================================================================================
-- Noctua · Historias de 24 horas de los locales · 28/11/2026
-- Ejecutar entero en Supabase › SQL Editor. Se puede repetir sin problema.
--
-- El local sube desde /mi-club una foto de la noche («pista llena», «DJ invitado») con una frase opcional. Se ve 24 horas
-- en su ficha, en la fila «Ahora en los locales» de la portada y como un anillo de color en su punto del mapa.
--
--   · public.club_stories: las historias. Todo el mundo ve las que no han caducado; el admin y el dueño vinculado ven
--     también las suyas caducadas, y son los únicos que pueden subir y borrar. Máximo 10 activas por local.
--   · Almacenamiento: el bucket público «club-stories». Cada local sube en la carpeta con su número (944/....webp).
--     Solo fotos (webp, jpeg o png) de hasta 1 MB; la web las comprime antes de subirlas.
-- =====================================================================================

create table if not exists public.club_stories (
  id bigint generated always as identity primary key,
  club_id bigint not null references public.clubs(id) on delete cascade,
  image_url text not null check (char_length(image_url) between 10 and 500),
  caption text check (caption is null or char_length(caption) <= 90),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index if not exists club_stories_live_idx on public.club_stories (club_id, expires_at desc);
create index if not exists club_stories_expires_idx on public.club_stories (expires_at desc);

alter table public.club_stories enable row level security;

drop policy if exists "Historias activas para todos" on public.club_stories;
create policy "Historias activas para todos" on public.club_stories for select
  using (expires_at > now() or public.is_noctua_admin() or public.noctua_owns_club(club_id));

drop policy if exists "Historias: sube admin o dueño" on public.club_stories;
create policy "Historias: sube admin o dueño" on public.club_stories for insert
  with check (public.is_noctua_admin() or public.noctua_owns_club(club_id));

drop policy if exists "Historias: borra admin o dueño" on public.club_stories;
create policy "Historias: borra admin o dueño" on public.club_stories for delete
  using (public.is_noctua_admin() or public.noctua_owns_club(club_id));

revoke all on public.club_stories from anon, authenticated;
grant select on public.club_stories to anon, authenticated;
grant insert (club_id, image_url, caption) on public.club_stories to authenticated;
grant delete on public.club_stories to authenticated;

-- Las fechas las pone siempre la base de datos (nadie puede subir una historia que dure más de 24 h)
-- y no se pueden tener más de 10 historias activas a la vez.
create or replace function public.club_stories_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now();
  new.expires_at := now() + interval '24 hours';
  new.created_by := auth.uid();
  if (select count(*) from public.club_stories where club_id = new.club_id and expires_at > now()) >= 10 then
    raise exception 'too_many_stories';
  end if;
  return new;
end $$;

drop trigger if exists club_stories_before_insert on public.club_stories;
create trigger club_stories_before_insert before insert on public.club_stories
  for each row execute function public.club_stories_before_insert();

-- Almacenamiento de las fotos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-stories', 'club-stories', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

-- La carpeta de cada foto es el número del local; si no es un número, no vale.
create or replace function public.story_folder_club(p_name text)
returns bigint language sql immutable set search_path = public as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9]{1,12}$' then split_part(p_name, '/', 1)::bigint end
$$;

drop policy if exists "Historias: subir foto admin o dueño" on storage.objects;
create policy "Historias: subir foto admin o dueño" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'club-stories'
    and public.story_folder_club(name) is not null
    and (public.is_noctua_admin() or public.noctua_owns_club(public.story_folder_club(name)))
  );

-- Supabase pide también permiso de lectura para poder borrar una foto.
drop policy if exists "Historias: ver fotos admin o dueño" on storage.objects;
create policy "Historias: ver fotos admin o dueño" on storage.objects for select to authenticated
  using (
    bucket_id = 'club-stories'
    and public.story_folder_club(name) is not null
    and (public.is_noctua_admin() or public.noctua_owns_club(public.story_folder_club(name)))
  );

drop policy if exists "Historias: borrar foto admin o dueño" on storage.objects;
create policy "Historias: borrar foto admin o dueño" on storage.objects for delete to authenticated
  using (
    bucket_id = 'club-stories'
    and public.story_folder_club(name) is not null
    and (public.is_noctua_admin() or public.noctua_owns_club(public.story_folder_club(name)))
  );
