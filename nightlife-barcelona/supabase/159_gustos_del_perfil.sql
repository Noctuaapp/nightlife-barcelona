-- 159 · Tus gustos en el perfil (04/12/2026)
--
-- En Perfil › Cuenta › «Tus gustos» cada persona marca la música que le gusta, por qué barrios sale y lo que suele gastar en
-- entrar. Con eso, el carrusel «Esta noche» de la portada y Sorpréndeme le enseñan antes lo que encaja (sin quitar nada).
-- Se guarda en profiles.tastes, p. ej. {"music": ["reggaeton", "latina"], "zones": ["Gràcia"], "budget": "15"}.
-- Cada uno solo puede cambiar los suyos (las reglas de siempre de profiles).

alter table public.profiles add column if not exists tastes jsonb not null default '{}'::jsonb;

alter table public.profiles drop constraint if exists profiles_tastes_check;
alter table public.profiles add constraint profiles_tastes_check
  check (jsonb_typeof(tastes) = 'object' and length(tastes::text) <= 2000);

select 'Gustos del perfil listos' as resultado;
