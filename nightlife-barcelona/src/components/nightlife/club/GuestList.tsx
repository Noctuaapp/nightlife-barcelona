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

// Lista Noctua en la ficha de un local (28/11/2026, supabase/139_lista_noctua.sql).
//
// · Si el local tiene la lista activa, sale debajo del código Noctua: título, condiciones y hasta qué hora te puedes apuntar.
// · Para apuntarse hace falta cuenta (como el código Noctua: es otro motivo para registrarse). Se pone un nombre para la
//   puerta y cuántos sois; el local ve ese nombre en /lista/<local> y marca quién entra.
// · El admin y el dueño ven además el editor de la lista (solo en español, como el del código) y el enlace a la puerta.

type Tonight = {
  title: string
  details: string | null
  days: number[]
  closes_at: string
  max_party: number
  night: string
  is_day: boolean
  open: boolean
  full: boolean
  next_night: string | null
  mine: { name: string; party: number; status: "pending" | "in" | "no" } | null
}

type Settings = {
  active: boolean
  title: string
  details: string | null
  days: number[]
  closes_at: string
  max_party: number
  max_per_night: number | null
}

function fmtNight(day: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`))
  } catch {
    return day
  }
}

export default function GuestList({ clubId, slug, variant = "default" }: { clubId: number; slug?: string | null; variant?: "default" | "cine" }) {
  const { t, locale } = useLanguage()
  const canEdit = useCanEdit()
  // El dueño solo abre o cambia la lista si su plan la incluye (07/12/2026, supabase/165); si no, candado.
  const planAllows = useClubPlan().can("guest_list")
  const pathname = usePagePath() || "/"
  const [info, setInfo] = useState<Tonight | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  const [name, setName] = useState("")
  const [party, setParty] = useState(2)
  const [busy, setBusy] = useState(false)
  const [changing, setChanging] = useState(false)
  const [editing, setEditing] = useState(false)

  const tx = (key: string, fallback: string) => {
    const v = t(key)
    return v && v !== key ? v : fallback
  }

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("guest_list_tonight", { p_club: clubId })
    const v = (data as Tonight | null) || null
    setInfo(v)
    if (v?.mine) {
      setName(v.mine.name)
      setParty(v.mine.party)
    }
    setLoaded(true)
  }, [clubId])

  useEffect(() => {
    load()
    const prefill = (uid: string | undefined) => {
      if (!uid) return
      supabase
        .from("profiles")
        .select("username")
        .eq("id", uid)
        .maybeSingle()
        .then(({ data }) => {
          const u = (data as { username?: string | null } | null)?.username
          if (u) setName((cur) => cur || u)
        })
    }
    supabase.auth.getSession().then(({ data }) => {
      setSignedIn(!!data.session)
      prefill(data.session?.user?.id)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setSignedIn(!!session)
      if (session) load()
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const join = async () => {
    if (!info) return
    const n = name.trim()
    if (n.length < 2) {
      toast(tx("guestList.name", "Tu nombre para la puerta"), 2500)
      return
    }
    setBusy(true)
    const { error } = await supabase.rpc("join_guest_list", { p_club: clubId, p_name: n, p_party: party })
    setBusy(false)
    if (error) {
      const m = error.message || ""
      toast(
        m.includes("full")
          ? tx("guestList.full", "La lista de esta noche está completa.")
          : m.includes("too_many")
            ? tx("guestList.tooMany", "Ya estás en 3 listas esta noche.")
            : m.includes("closed")
              ? tx("guestList.closed", "La lista de esta noche ya está cerrada.")
              : tx("guestList.error", "No se pudo apuntar. Inténtalo otra vez."),
        3500,
      )
      load()
      return
    }
    setChanging(false)
    load()
  }

  const leave = async () => {
    setBusy(true)
    await supabase.rpc("leave_guest_list", { p_club: clubId })
    setBusy(false)
    setChanging(false)
    load()
  }

  if (!loaded) return null
  if (!info && !canEdit) return null

  const next = `?next=${encodeURIComponent(pathname)}`
  const mine = info?.mine || null
  const sizes = Array.from({ length: Math.max(1, info?.max_party || 1) }, (_, i) => i + 1)

  // Ficha «cine» (11/12/2026): tarjeta violeta dentro de la sección «Esta noche» (data-cine-item: la sección sale si hay lista).
  const cine = variant === "cine"
  return (
    <section
      {...(cine ? { "data-cine-item": "" } : {})}
      className={cine ? "" : "mx-auto mt-3 max-w-6xl px-4 sm:px-6"}
      aria-labelledby="guest-list-title"
    >
      {info && (
        <div className={cine ? "cine-lila p-4 lg:p-5" : "rounded-card bg-surface p-4 ring-1 ring-white/10 sm:p-5"}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              {!cine && (
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.07] text-brand-soft">
                  <Icon name="users" className="h-5 w-5" />
                </span>
              )}
              <div className="min-w-0">
                <p className={`text-xs font-bold ${cine ? "text-[#c9bcff]" : "text-brand-soft"}`}>{tx("guestList.label", "Lista Noctua")}</p>
                <h2 id="guest-list-title" className={`mt-0.5 font-bold leading-snug text-ink ${cine ? "text-[15px] lg:text-[17px]" : "text-lg"}`}>
                  {info.title}
                </h2>
                {info.details && <p className="mt-1 text-sm leading-snug text-zinc-300">{info.details}</p>}
                {info.open && !mine && (
                  <p className="mt-1 text-xs font-semibold text-zinc-300">{tx("guestList.until", "Apúntate hasta las {time}").replace("{time}", info.closes_at)}</p>
                )}
                {!info.open && !mine && (
                  <p className="mt-1 text-xs text-zinc-400">
                    {info.is_day && (info.full ? tx("guestList.full", "La lista de esta noche está completa.") : tx("guestList.closed", "La lista de esta noche ya está cerrada."))}
                    {info.is_day && info.next_night ? " " : ""}
                    {info.next_night && tx("guestList.nextNight", "Próxima lista: {day}").replace("{day}", fmtNight(info.next_night, locale))}
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0 sm:w-72">
              {/* Ya apuntado */}
              {mine && !changing && (
                <div className="rounded-xl bg-night p-3 ring-1 ring-open/40">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-open">
                    <Icon name="check" className="h-4 w-4" />
                    {mine.status === "in" ? tx("guestList.entered", "Ya estás dentro. ¡Disfruta!") : tx("guestList.joined", "Estás en la lista de esta noche")}
                  </p>
                  <p className="mt-1.5 text-sm text-zinc-200">{tx("guestList.joinedHint", "En la puerta di: {name}").replace("{name}", mine.name)}</p>
                  <p className="text-xs text-zinc-400">{tx("guestList.partyCount", "Personas: {n}").replace("{n}", String(mine.party))}</p>
                  {mine.status === "pending" && (
                    <div className="mt-2.5 flex gap-2">
                      {info.open && (
                        <button type="button" onClick={() => setChanging(true)} className="flex-1 rounded-full bg-white/[0.07] px-3 py-2 text-xs font-bold text-white ring-1 ring-white/15 transition hover:bg-white/[0.12]">
                          {tx("guestList.change", "Cambiar")}
                        </button>
                      )}
                      <button type="button" onClick={leave} disabled={busy} className="flex-1 rounded-full px-3 py-2 text-xs font-bold text-zinc-300 ring-1 ring-white/10 transition hover:bg-white/[0.06] disabled:opacity-60">
                        {tx("guestList.leave", "Salir de la lista")}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Sin cuenta */}
              {!mine && info.open && signedIn === false && (
                <div className="flex flex-col gap-2">
                  <Link href={`/signup${next}`} className={cine ? "cine-violet-btn inline-flex min-h-[46px] items-center justify-center px-4 py-2.5 text-center text-sm" : "btn-pill btn-primary inline-flex items-center justify-center px-4 py-3 text-center text-sm"}>
                    {tx("guestList.signup", "Crea tu cuenta gratis para apuntarte")}
                  </Link>
                  <Link href={`/login${next}`} className="text-center text-xs font-semibold text-zinc-300 underline-offset-4 hover:underline">
                    {tx("guestList.login", "Ya tengo cuenta")}
                  </Link>
                </div>
              )}

              {/* Apuntarse o cambiar los datos */}
              {signedIn && info.open && (!mine || changing) && (
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-semibold text-zinc-300">
                    {tx("guestList.name", "Tu nombre para la puerta")}
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value.slice(0, 60))}
                      autoComplete="name"
                      className="mt-1 w-full rounded-xl border border-white/10 bg-night px-3 py-2.5 text-sm text-white outline-none focus:border-brand/60"
                    />
                  </label>
                  <div>
                    <p className="text-xs font-semibold text-zinc-300">{tx("guestList.party", "Personas")}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {sizes.map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setParty(n)}
                          aria-pressed={party === n}
                          className={`h-9 min-w-9 rounded-full px-3 text-sm font-bold ring-1 transition ${party === n ? "bg-brand text-white ring-brand" : "bg-night text-zinc-200 ring-white/15 hover:ring-white/30"}`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button type="button" onClick={join} disabled={busy} className={`${cine ? "cine-violet-btn min-h-[46px]" : "btn-pill btn-primary"} mt-1 inline-flex w-full items-center justify-center px-4 py-3 text-sm disabled:opacity-60`}>
                    {tx("guestList.join", "Apuntarme a la lista")}
                  </button>
                  <p className="text-center text-[11px] leading-snug text-zinc-400">{tx("guestList.privacy", "El local verá este nombre y cuántos sois.")}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {canEdit && (
        <div className={info ? "mt-2" : ""}>
          {editing ? (
            <ListEditor clubId={clubId} onDone={() => { setEditing(false); load() }} />
          ) : (
            <div className="flex flex-wrap gap-2">
              {planAllows ? (
                <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-purple-400/50 bg-purple-500/[0.06] px-3.5 py-2 text-xs font-bold text-purple-200 transition hover:bg-purple-500/[0.12]">
                  <Icon name="users" className="h-3.5 w-3.5" /> {info ? "Editar Lista Noctua" : "Abrir Lista Noctua (lista de invitados)"}
                </button>
              ) : (
                <PlanLockNote feature="guest_list" compact />
              )}
              {slug && (
                <Link href={`/lista/${slug}`} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-white/25 bg-white/[0.04] px-3.5 py-2 text-xs font-bold text-zinc-200 transition hover:bg-white/[0.08]">
                  Lista de la puerta
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

// Editor de la lista para el admin y el dueño (solo en español: herramienta interna).
const DAY_BUTTONS: { dow: number; label: string }[] = [
  { dow: 1, label: "L" },
  { dow: 2, label: "M" },
  { dow: 3, label: "X" },
  { dow: 4, label: "J" },
  { dow: 5, label: "V" },
  { dow: 6, label: "S" },
  { dow: 0, label: "D" },
]

export function ListEditor({ clubId, onDone }: { clubId: number; onDone: () => void }) {
  const [exists, setExists] = useState(false)
  const [form, setForm] = useState<Settings>({ active: true, title: "", details: "", days: [5, 6], closes_at: "01:00", max_party: 4, max_per_night: null })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    supabase
      .from("guest_list_settings")
      .select("active, title, details, days, closes_at, max_party, max_per_night")
      .eq("club_id", clubId)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        const d = data as Partial<Settings>
        setExists(true)
        setForm((f) => ({
          ...f,
          active: d.active ?? true,
          title: d.title || "",
          details: d.details || "",
          days: Array.isArray(d.days) && d.days.length ? d.days : [5, 6],
          closes_at: String(d.closes_at || "01:00").slice(0, 5),
          max_party: d.max_party || 4,
          max_per_night: d.max_per_night ?? null,
        }))
      })
  }, [clubId])

  const toggleDay = (dow: number) =>
    setForm((f) => ({ ...f, days: f.days.includes(dow) ? f.days.filter((d) => d !== dow) : [...f.days, dow].sort() }))

  const save = async () => {
    if (form.title.trim().length < 3) return toast("Pon un título (p. ej. «Entrada gratis antes de la 1:30»)", 3500)
    if (form.days.length === 0) return toast("Elige al menos un día", 3000)
    if (!/^\d{2}:\d{2}$/.test(form.closes_at)) return toast("La hora de cierre tiene que ser tipo 01:30", 3000)
    setSaving(true)
    const values = {
      active: form.active,
      title: form.title.trim(),
      details: (form.details || "").trim() || null,
      days: form.days,
      closes_at: form.closes_at,
      max_party: form.max_party,
      max_per_night: form.max_per_night && form.max_per_night > 0 ? form.max_per_night : null,
    }
    const { error } = exists
      ? await supabase.from("guest_list_settings").update({ ...values, updated_at: new Date().toISOString() }).eq("club_id", clubId)
      : await supabase.from("guest_list_settings").insert({ club_id: clubId, ...values })
    setSaving(false)
    if (error) return toast("No se pudo guardar: " + error.message, 4500)
    toast("Lista Noctua guardada", 2500)
    onDone()
  }

  const field = "mt-1 w-full rounded-xl border border-white/10 bg-night px-3 py-2.5 text-sm text-white outline-none focus:border-brand/60"

  return (
    <div className="rounded-card bg-surface p-4 ring-1 ring-purple-400/40 sm:p-5">
      <p className="text-sm font-bold text-ink">Lista Noctua</p>
      <p className="mt-1 text-xs leading-relaxed text-zinc-400">
        La gente de Noctua se apunta desde la ficha con su nombre y cuántos son. En la puerta, abre «Lista de la puerta» y marca quién entra.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-zinc-300 sm:col-span-2">
          Qué ofrece la lista
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value.slice(0, 80) })} placeholder="Entrada gratis antes de la 1:30" className={field} />
        </label>
        <label className="text-xs font-semibold text-zinc-300 sm:col-span-2">
          Condiciones (opcional)
          <input value={form.details || ""} onChange={(e) => setForm({ ...form, details: e.target.value.slice(0, 300) })} placeholder="Mayores de 18. Reservado el derecho de admisión." className={field} />
        </label>
        <div className="sm:col-span-2">
          <p className="text-xs font-semibold text-zinc-300">Noches con lista</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {DAY_BUTTONS.map((d) => (
              <button
                key={d.dow}
                type="button"
                onClick={() => toggleDay(d.dow)}
                aria-pressed={form.days.includes(d.dow)}
                className={`h-9 w-9 rounded-full text-sm font-bold ring-1 transition ${form.days.includes(d.dow) ? "bg-brand text-white ring-brand" : "bg-night text-zinc-300 ring-white/15"}`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <label className="text-xs font-semibold text-zinc-300">
          Se cierra a las
          <input type="time" value={form.closes_at} onChange={(e) => setForm({ ...form, closes_at: e.target.value })} className={field} />
        </label>
        <label className="text-xs font-semibold text-zinc-300">
          Máximo por grupo
          <input type="number" min={1} max={10} value={form.max_party} onChange={(e) => setForm({ ...form, max_party: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} className={field} />
        </label>
        <label className="text-xs font-semibold text-zinc-300">
          Máximo de personas por noche (vacío = sin límite)
          <input type="number" min={1} max={2000} value={form.max_per_night ?? ""} onChange={(e) => setForm({ ...form, max_per_night: e.target.value ? Math.min(2000, Math.max(1, Number(e.target.value))) : null })} className={field} />
        </label>
        <label className="flex items-center gap-2 self-end text-sm font-semibold text-zinc-200">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="h-4 w-4 accent-[#7c5cff]" />
          Lista activa
        </label>
      </div>
      <p className="mt-3 text-[11px] text-zinc-500">Una hora antes de las 12:00 cuenta como madrugada: 01:30 es la 1:30 de esa misma noche.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={save} disabled={saving} className="btn-pill btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
          Guardar
        </button>
        <button type="button" onClick={onDone} className="rounded-full px-4 py-2.5 text-sm font-semibold text-zinc-300 ring-1 ring-white/10">
          Cancelar
        </button>
      </div>
    </div>
  )
}
