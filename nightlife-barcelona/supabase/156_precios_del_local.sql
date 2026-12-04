-- 156 · Precios del local: copas, botellas, shishas y servicios (04/12/2026)
--
-- El dueño los escribe en «Mi club» › Precios y salen en su ficha, en «Información». También los puede poner el admin.
-- Formato: [{"cat": "drinks" | "bottles" | "shisha" | "services", "name": "Copa", "price": "10"}], hasta 40.
-- Lo cambian el admin y el dueño vinculado, con las mismas reglas de siempre de la tabla clubs.

alter table public.clubs add column if not exists price_list jsonb;

alter table public.clubs drop constraint if exists clubs_price_list_check;
alter table public.clubs add constraint clubs_price_list_check
  check (price_list is null or (jsonb_typeof(price_list) = 'array' and jsonb_array_length(price_list) <= 40 and length(price_list::text) <= 8000));

-- Por si la tabla usa permisos por columna: que se pueda leer y guardar.
grant select (price_list) on public.clubs to anon, authenticated;
grant update (price_list) on public.clubs to authenticated;

select 'Precios de los locales listos' as resultado;
