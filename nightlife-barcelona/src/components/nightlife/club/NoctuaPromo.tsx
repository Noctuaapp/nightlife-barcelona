"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { usePagePath } from "../../../lib/pagePath"
import Icon from "../../ui/Icon"
import { supabase } from "../../../lib/supabase"
import { useLanguage } from "../../../context/LanguageContext"
import { useCanEdit } from "../../admin/EditAccess"
import { useClubPlan } from "../../../lib/clubPlan"
import { PlanLockNote } from "../../owner/PlanLock"
import { toast } from "../../ui/Toast"

// Código Noctua (28/11/2026): la promo que un local da solo a la gente de Noctua (supabase/138_codigo_noctua.sql).
//   · Sin cuenta: se ve qué es la promo y un botón para crear la cuenta gratis y verla (así el código trae registros).
//   · Con cuenta: «Ver código» lo enseña en grande para mostrarlo en la barra, y «Marcar como usado» lo pulsa el personal del
//     local en el móvil de la persona. Cada vista y cada canje cuentan para el informe del local (Admin › Informe para locales).
//   · El admin y el dueño del local la crean y la editan aquí mismo, en la ficha.
// Si el local no tiene promo y quien mira no puede editar, no se pinta nada.

type Promo = { id: number; title: string; details: string | null; ends_on: string | null }
type EditablePromo = Promo & { code: string; active: boolean }

const CODE_RE = /^[A-Z0-9-]{3,20}$/

function fmtTime(iso: string, locale: string) {
  try {
    return new Intl.DateTimeFormat(locale, { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(iso))
  } catch {
    return ""
  }
}

function fmtDay(day: string, locale: string) {
  try {
    return new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${day}T12:00:00Z`))
  } catch {
    return day
  }
}

export default function NoctuaPromo({ clubId, slug, variant = "default" }: { clubId: number; slug?: string | null; variant?: "default" | "cine" }) {
  const { t, locale } = useLanguage()
  const canEdit = useCanEdit()
  // El dueño solo crea o cambia su código si su plan lo incluye (07/12/2026, supabase/165); si no, candado.
  const planAllows = useClubPlan().can("promo_code")
  const pathname = usePagePath() || "/"
  const [promo, setPromo] = useState<Promo | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [redeemedAt, setRedeemedAt] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)

  const tx = (key: string, fallback: string) => {
    const v = t(key)
    return v && v !== key ? v : fallback
  }

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("club_promos")
      .select("id, title, details, ends_on")
      .eq("club_id", clubId)
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(1)
    const today = new Date().toISOString().slice(0, 10)
    const live = (data || []).find((p: Promo) => !p.ends_on || p.ends_on >= today) || null
    setPromo(live)
    setLoaded(true)
  }, [clubId])

  useEffect(() => {
    load()
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session))
    return () => sub.subscription.unsubscribe()
  }, [load])

  const reveal = async () => {
    if (!promo) return
    setBusy(true)
    const { data, error } = await supabase.rpc("reveal_promo", { p_promo: promo.id })
    setBusy(false)
    if (error || !data) {
      toast(tx("promo.error", "No se pudo cargar el código"), 3500)
      return
    }
    setCode(data.code as string)
    setRedeemedAt((data.redeemed_at as string | null) ?? null)
  }

  const redeem = async () => {
    if (!promo) return
    setBusy(true)
    const { data, error } = await supabase.rpc("redeem_promo", { p_promo: promo.id })
    setBusy(false)
    if (error || !data) {
      toast(tx("promo.error", "No se pudo cargar el código"), 3500)
      return
    }
    setRedeemedAt((data.redeemed_at as string | null) ?? new Date().toISOString())
  }

  if (!loaded) return null
  if (!promo && !canEdit) return null

  const next = `?next=${encodeURIComponent(pathname)}`
  const cine = variant === "cine"

  // Ficha «cine» (11/12/2026): tarjeta dorada. El código sale tapado («•••• ••») hasta que la persona lo desbloquea con su cuenta.
  const cineCard = promo && (
    <div className="cine-gold">
      <div className="relative flex min-h-[212px] flex-col p-5 lg:min-h-[230px] lg:p-[22px]">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[13px] font-extrabold text-[#ffcf8f]">
            <Icon name="ticket" className="h-5 w-5" />
            {tx("promo.label", "Código Noctua")}
          </p>
          <p className="text-[11px] font-bold text-[#c9a77a] lg:text-xs">{tx("cine.onlyAccount", "Solo con tu cuenta")}</p>
        </div>
        <h2 id="noctua-promo-title" className="font-display mt-auto pt-6 text-[26px] font-bold leading-[1.05] text-[#fff3e2] lg:text-[30px]">
          {promo.title}
        </h2>
        {(promo.details || promo.ends_on) && (
          <p className="mt-1.5 text-[13px] leading-snug text-[#d9bf9a]">
            {[promo.details, promo.ends_on ? tx("promo.until", "Hasta el {date}").replace("{date}", fmtDay(promo.ends_on, locale)) : null].filter(Boolean).join(" · ")}
          </p>
        )}
        {signedIn && code ? (
          <div className="mt-4">
            <p className="font-display rounded-xl border-2 border-dashed border-[#ffcf8f]/60 bg-black/30 py-3 text-center text-2xl tracking-[0.18em] text-[#fff3e2]">{code}</p>
            {redeemedAt ? (
              <p className="mt-2 flex items-center justify-center gap-1.5 text-sm font-semibold text-open">
                <Icon name="check" className="h-4 w-4" />
                {tx("promo.redeemed", "Canjeado a las {time}").replace("{time}", fmtTime(redeemedAt, locale))}
              </p>
            ) : (
              <>
                <p className="mt-2 text-center text-xs text-[#d9bf9a]">{tx("promo.show", "Enséñalo en la barra antes de pedir")}</p>
                <button type="button" onClick={redeem} disabled={busy} className="cine-ghost mt-2 w-full px-4 py-2.5 text-xs font-bold disabled:opacity-60">
                  {tx("promo.redeem", "Marcar como usado (lo pulsa el local)")}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-between gap-3">
            <p aria-hidden="true" className="font-display text-base font-semibold tracking-[0.08em] text-[#c9a77a]">•••• ••</p>
            {signedIn === false ? (
              <Link href={`/signup${next}`} className="cine-raise inline-flex min-h-11 items-center px-[18px] text-center text-sm">
                {tx("promo.reveal", "Ver código")}
              </Link>
            ) : (
              <button type="button" onClick={reveal} disabled={busy || signedIn === null} className="cine-raise inline-flex min-h-11 items-center px-[18px] text-sm disabled:opacity-60">
                {tx("promo.reveal", "Ver código")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )

  return (
    <section className={cine ? "" : "mx-auto mt-3 max-w-6xl px-4 sm:px-6"} aria-labelledby="noctua-promo-title">
      {cine && cineCard}
      {!cine && promo && (
        <div className="relative overflow-hidden rounded-card bg-surface p-4 ring-1 ring-brand/40 sm:p-5">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand/20 blur-2xl" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/20 text-brand-soft">
                <Icon name="ticket" className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-brand-soft">{tx("promo.label", "Código Noctua")}</p>
                <h2 id="noctua-promo-title" className="mt-0.5 text-lg font-bold leading-snug text-ink">
                  {promo.title}
                </h2>
                {promo.details && <p className="mt-1 text-sm leading-snug text-zinc-300">{promo.details}</p>}
                {promo.ends_on && (
                  <p className="mt-1 text-xs text-zinc-400">{tx("promo.until", "Hasta el {date}").replace("{date}", fmtDay(promo.ends_on, locale))}</p>
                )}
              </div>
            </div>

            <div className="shrink-0 sm:w-72">
              {signedIn === false && (
                <div className="flex flex-col gap-2">
                  <Link href={`/signup${next}`} className="btn-pill btn-primary inline-flex items-center justify-center px-4 py-3 text-center text-sm">
                    {tx("promo.signup", "Crea tu cuenta gratis para ver el código")}
                  </Link>
                  <Link href={`/login${next}`} className="text-center text-xs font-semibold text-zinc-300 underline-offset-4 hover:underline">
                    {tx("promo.login", "Ya tengo cuenta")}
                  </Link>
                </div>
              )}
              {signedIn && !code && (
                <button type="button" onClick={reveal} disabled={busy} className="btn-pill btn-primary inline-flex w-full items-center justify-center px-4 py-3 text-sm disabled:opacity-60">
                  {tx("promo.reveal", "Ver código")}
                </button>
              )}
              {signedIn && code && (
                <div>
                  <p className="rounded-xl border-2 border-dashed border-brand/60 bg-night py-3 text-center font-display text-2xl tracking-[0.18em] text-white">{code}</p>
                  {redeemedAt ? (
                    <p className="mt-2 flex items-center justify-center gap-1.5 text-sm font-semibold text-open">
                      <Icon name="check" className="h-4 w-4" />
                      {tx("promo.redeemed", "Canjeado a las {time}").replace("{time}", fmtTime(redeemedAt, locale))}
                    </p>
                  ) : (
                    <>
                      <p className="mt-2 text-center text-xs text-zinc-300">{tx("promo.show", "Enséñalo en la barra antes de pedir")}</p>
                      <button type="button" onClick={redeem} disabled={busy} className="mt-2 w-full rounded-full bg-white/[0.07] px-4 py-2.5 text-xs font-bold text-white ring-1 ring-white/15 transition hover:bg-white/[0.12] disabled:opacity-60">
                        {tx("promo.redeem", "Marcar como usado (lo pulsa el local)")}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {canEdit && (
        <div className={promo ? "mt-2" : ""}>
          {editing ? (
            <PromoEditor clubId={clubId} onDone={() => { setEditing(false); setCode(null); load() }} />
          ) : (
            <div className="flex flex-wrap gap-2">
              {planAllows ? (
                <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-purple-400/50 bg-purple-500/[0.06] px-3.5 py-2 text-xs font-bold text-purple-200 transition hover:bg-purple-500/[0.12]">
                  <Icon name="ticket" className="h-3.5 w-3.5" /> {promo ? "Editar código Noctua" : "Añadir código Noctua (promo para la gente de Noctua)"}
                </button>
              ) : (
                <PlanLockNote feature="promo_code" compact />
              )}
              {/* Pegatina con QR para la puerta y la barra, e insignia para su web (28/11/2026). */}
              {slug && (
                <Link href={`/pegatina/${slug}`} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-white/25 bg-white/[0.04] px-3.5 py-2 text-xs font-bold text-zinc-200 transition hover:bg-white/[0.08]">
                  Pegatina con QR para el local
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

// Editor para el admin y el dueño del local (solo en español: es una herramienta interna).
export function PromoEditor({ clubId, onDone }: { clubId: number; onDone: () => void }) {
  const [rows, setRows] = useState<EditablePromo[] | null>(null)
  const [form, setForm] = useState({ id: 0, title: "", details: "", code: "NOCTUA", ends_on: "", active: true })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    supabase.rpc("promo_codes_for_club", { p_club: clubId }).then(({ data, error }) => {
      if (error) {
        toast("No se pudieron cargar las promos: " + error.message, 4000)
        setRows([])
        return
      }
      const list = (data || []) as EditablePromo[]
      setRows(list)
      const current = list.find((p) => p.active) || list[0]
      if (current) setForm({ id: current.id, title: current.title, details: current.details || "", code: current.code, ends_on: current.ends_on || "", active: current.active })
    })
  }, [clubId])

  const save = async () => {
    const code = form.code.trim().toUpperCase()
    if (form.title.trim().length < 3) return toast("Pon un título (p. ej. «Chupito gratis con tu entrada»)", 3500)
    if (!CODE_RE.test(code)) return toast("El código: de 3 a 20 letras, números o guiones, sin espacios (p. ej. NOCTUA)", 4000)
    setSaving(true)
    const values = { title: form.title.trim(), details: form.details.trim() || null, code, ends_on: form.ends_on || null, active: form.active }
    const { error } = form.id
      ? await supabase.from("club_promos").update({ ...values, updated_at: new Date().toISOString() }).eq("id", form.id)
      : await supabase.from("club_promos").insert({ club_id: clubId, ...values })
    setSaving(false)
    if (error) return toast("No se pudo guardar: " + error.message, 4500)
    toast("Código Noctua guardado", 2500)
    onDone()
  }

  const input = "w-full rounded-ctl border border-white/10 bg-night px-3 py-2.5 text-sm text-ink outline-none focus:border-brand/60"

  return (
    <div className="rounded-card border border-dashed border-purple-400/40 bg-purple-500/[0.05] p-4">
      <p className="text-xs font-semibold text-purple-200">
        Código Noctua: la promo que este local da solo a la gente de Noctua. Para verlo hay que tener cuenta; el personal lo marca como usado en el móvil del cliente.
      </p>
      {rows === null ? (
        <p className="mt-3 text-sm text-zinc-400">Cargando…</p>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-zinc-300 sm:col-span-2">
            Qué se lleva la persona
            <input value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Chupito gratis con tu entrada" className={`${input} mt-1`} />
          </label>
          <label className="block text-xs font-semibold text-zinc-300 sm:col-span-2">
            Condiciones (opcional)
            <input value={form.details} maxLength={300} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="Viernes y sábado antes de la 1:00. Uno por persona." className={`${input} mt-1`} />
          </label>
          <label className="block text-xs font-semibold text-zinc-300">
            Código
            <input value={form.code} maxLength={20} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/\s+/g, "") })} className={`${input} mt-1 font-mono tracking-widest`} />
          </label>
          <label className="block text-xs font-semibold text-zinc-300">
            Hasta (opcional)
            <input type="date" value={form.ends_on} onChange={(e) => setForm({ ...form, ends_on: e.target.value })} style={{ colorScheme: "dark" }} className={`${input} mt-1`} />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-ink sm:col-span-2">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="accent-[#7c5cff]" />
            Activa (se ve en la ficha)
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" onClick={save} disabled={saving} className="btn-pill btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
              {saving ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" onClick={onDone} className="rounded-full px-4 py-2.5 text-sm font-semibold text-zinc-300 hover:text-white">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
