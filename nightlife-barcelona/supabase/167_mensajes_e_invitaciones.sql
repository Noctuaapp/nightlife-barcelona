-- =====================================================================================
-- Noctua · Mensajes de contacto e invitaciones · 11/12/2026
-- Ejecutar entero en Supabase › SQL Editor (después del 166). Se puede repetir sin problema.
--
-- Arregla tres cosas que salieron revisando todo Noctua:
--
--   1) «Mis mensajes» del perfil salía SIEMPRE vacío. La página de Contacto dice «verás la respuesta
--      en tu perfil», pero nadie (salvo tú) tenía permiso para leer sus propios mensajes. Ahora cada
--      cuenta puede leer los suyos (y solo los suyos).
--
--   2) Desde fuera de la web se podía enviar un mensaje de contacto con una «respuesta de Noctua»
--      inventada, marcado como cerrado o con una fecha antigua (con eso se saltaba el tope de 5
--      mensajes al día y te podían llenar la bandeja). Ahora, al escribir, esos campos los pone
--      siempre el servidor; y quien escribió solo puede fijar o soltar su mensaje (el chincheta).
--      Tú, como admin, sigues pudiendo cambiarlo todo igual que antes.
--
--   3) Invitar amigos prometía premio «cuando tu amigo haga su primer check-in», pero el check-in ya
--      no existe en las fichas: nadie podía cobrar nunca. Ahora el premio llega cuando el amigo
--      invitado guarda su primer local o evento en favoritos (+25 XP para él, +50 para quien invitó,
--      hasta 20 amigos con premio, igual que antes). Quien ya hizo check-in en su día, también cuenta.
-- =====================================================================================

-- 1) Cada cuenta lee sus propios mensajes de contacto.
drop policy if exists "Users read own contact messages" on public.contact_messages;
create policy "Users read own contact messages" on public.contact_messages
  for select to authenticated
  using (user_id = auth.uid());

-- 2) Campos que solo pone Noctua.
create or replace function public.contact_messages_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Tu cuenta de admin (y lo que corre en el servidor) no pasa por aquí.
  if current_user not in ('anon', 'authenticated') or coalesce(public.is_noctua_admin(), false) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.email := coalesce(nullif(auth.jwt() ->> 'email', ''), new.email);
    new.status := 'new';
    new.admin_reply := null;
    new.replied_at := null;
    new.is_spam := false;
    new.pinned := false;
    new.created_at := now();
    return new;
  end if;

  -- UPDATE de quien escribió: solo puede cambiar la chincheta.
  new.id := old.id;
  new.user_id := old.user_id;
  new.name := old.name;
  new.email := old.email;
  new.type := old.type;
  new.subject := old.subject;
  new.message := old.message;
  new.status := old.status;
  new.created_at := old.created_at;
  new.admin_reply := old.admin_reply;
  new.replied_at := old.replied_at;
  new.is_spam := old.is_spam;
  return new;
end $$;

drop trigger if exists contact_messages_guard_trg on public.contact_messages;
create trigger contact_messages_guard_trg
  before insert or update on public.contact_messages
  for each row execute function public.contact_messages_guard();

-- 3) Premio de invitación: con el primer favorito (o un check-in antiguo).
create or replace function public.settle_my_referral()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  r record;
  capped boolean;
begin
  if uid is null then return false; end if;

  select * into r from public.referrals where referred_id = uid and not rewarded;
  if not found then return false; end if;

  if not exists (select 1 from public.favorites where user_id = uid)
     and not exists (select 1 from public.club_checkins where user_id = uid) then
    return false;
  end if;

  update public.referrals set rewarded = true, rewarded_at = now() where id = r.id;

  insert into public.xp_events (user_id, action_type, item_type, item_id, xp_amount)
  values (uid, 'referral_welcome', 'referral', r.id, 25)
  on conflict do nothing;
  if found then
    update public.profiles set xp = xp + 25 where id = uid;
  end if;

  select (count(*) > 20) into capped from public.referrals where referrer_id = r.referrer_id and rewarded;
  if not capped then
    insert into public.xp_events (user_id, action_type, item_type, item_id, xp_amount)
    values (r.referrer_id, 'referral_invite', 'referral', r.id, 50)
    on conflict do nothing;
    if found then
      update public.profiles set xp = xp + 50 where id = r.referrer_id;
    end if;
  end if;

  return true;
end $$;

revoke all on function public.settle_my_referral() from public, anon;
grant execute on function public.settle_my_referral() to authenticated;

-- Al guardar un favorito se liquida el premio solo (sin depender de ninguna pantalla).
-- Si algo fallase aquí, el favorito se guarda igual.
create or replace function public.favorites_settle_referral()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is not null and new.user_id = auth.uid() then
    perform public.settle_my_referral();
  end if;
  return null;
exception when others then
  return null;
end $$;

revoke all on function public.favorites_settle_referral() from public, anon, authenticated;

drop trigger if exists favorites_settle_referral_trg on public.favorites;
create trigger favorites_settle_referral_trg
  after insert on public.favorites
  for each row execute function public.favorites_settle_referral();

-- Comprobación: deben salir 3 filas (el permiso de lectura y los dos disparadores).
select 'permiso' as que, policyname as nombre from pg_policies
  where schemaname = 'public' and tablename = 'contact_messages' and policyname = 'Users read own contact messages'
union all
select 'disparador', tgname from pg_trigger
  where tgname in ('contact_messages_guard_trg', 'favorites_settle_referral_trg');
