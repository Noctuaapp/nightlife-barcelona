-- 154 · «Me gusta» en las historias de los locales (04/12/2026)
--
-- Quien tiene cuenta puede darle al corazón en una historia (y quitarlo). Cada persona, un «me gusta» por historia.
-- El dueño vinculado del local ve cuántos tiene cada historia suya en «Mi club»; el admin, todos. Nadie más ve quién ha
-- dado «me gusta». Cuando la historia caduca y se borra, sus «me gusta» se borran con ella.

create table if not exists public.club_story_likes (
  story_id bigint not null references public.club_stories(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

alter table public.club_story_likes enable row level security;

-- Cada uno ve los suyos; el dueño del local, los de sus historias; el admin, todos.
drop policy if exists "Me gusta: ver" on public.club_story_likes;
create policy "Me gusta: ver" on public.club_story_likes for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_noctua_admin()
    or exists (select 1 from public.club_stories s where s.id = story_id and public.noctua_owns_club(s.club_id))
  );

-- Dar «me gusta» solo en nombre propio y solo a historias que no han caducado.
drop policy if exists "Me gusta: dar" on public.club_story_likes;
create policy "Me gusta: dar" on public.club_story_likes for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.club_stories s where s.id = story_id and s.expires_at > now())
  );

drop policy if exists "Me gusta: quitar" on public.club_story_likes;
create policy "Me gusta: quitar" on public.club_story_likes for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.club_story_likes from anon;
grant select, insert, delete on public.club_story_likes to authenticated;

select 'Me gusta de las historias listo' as resultado;
