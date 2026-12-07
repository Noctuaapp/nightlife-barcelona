"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import AdminShell from "../../../components/admin/AdminShell"
import { Panel, SectionTitle, INPUT, BTN_PRIMARY, BTN_GHOST_SM } from "../../../components/admin/ui"
import { supabase } from "../../../lib/supabase"
import { isAdminEmail } from "../../../lib/admin"
import { selectAllPages } from "../../../lib/fetchAll"
import { toast } from "../../../components/ui/Toast"
import { PLAN_FEATURES, isPlanFeature, type PlanFeature } from "../../../lib/planFeatures"

// Planes de los locales (29/11/2026, supabase/152_planes_de_locales.sql). «Ver en qué categoría de afiliación a Noctua está
// cada club o evento, y en qué suscripción están cuando tengamos varios.» Los planes los defines tú (nombre, precio al mes,
// para qué es y un color); luego asignas uno a cada club o evento, con desde, hasta, precio pactado y hasta cuándo está pagado.
// Solo lo ves tú: no cambia nada en la web pública.
//
// 07/12/2026 (supabase/165): cada plan lleva sus casillas (qué partes de «Mi club» incluye), un tope de fotos y puede ser
// el plan por defecto («Gratis»): el de los locales sin plan o con el plan terminado o sin pagar. Lo que el plan no
// incluye, el dueño lo ve con candado en «Mi club» y la base de datos no le deja usarlo.

type Plan = {
  id: number
  name: string
  price_month: number | null
  description: string | null
  color: string
  sort_order: number
  features: PlanFeature[]
  max_photos: number | null
  is_default: boolean
}
type Sub = {
  id: number
  club_id: number | null
  event_id: number | null
  plan_id: number
  starts_on: string
  ends_on: string | null
  price_month: number | null
  paid_until: string | null
  note: string | null
}
type Venue = { key: string; kind: "club" | "event"; id: number; name: string; area: string | null }

const COLORS = ["#a08bff", "#f5c542", "#2dd4bf", "#f472b6", "#fb923c", "#60a5fa", "#94a3b8"]
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date()) // AAAA-MM-DD en Madrid
const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })
const euros = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 2 })} €`
const addMonth = (d: string) => {
  const x = new Date(`${d}T12:00:00Z`)
  return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), 12)).toISOString().slice(0, 10)
}
const venueLabel = (v: Venue) => `${v.kind === "club" ? "Local" : "Evento"} · ${v.name}${v.area ? ` · ${v.area}` : ""}`

export default function AdminPlansPage() {
  const [checking, setChecking] = useState(true)
  const [missing, setMissing] = useState(false)
  const [plans, setPlans] = useState<Plan[]>([])
  const [subs, setSubs] = useState<Sub[]>([])
  const [venues, setVenues] = useState<Venue[]>([])

  // Formulario de plan
  const [planEdit, setPlanEdit] = useState<number | null>(null)
  const [pName, setPName] = useState("")
  const [pPrice, setPPrice] = useState("")
  const [pDesc, setPDesc] = useState("")
  const [pColor, setPColor] = useState(COLORS[0])
  const [pFeatures, setPFeatures] = useState<PlanFeature[]>([])
  const [pMax, setPMax] = useState("")
  const [pDefault, setPDefault] = useState(false)
  // Falta supabase/165 (casillas, tope de fotos y plan por defecto): se puede seguir usando la página como antes.
  const [needs165, setNeeds165] = useState(false)

  // Formulario de local con plan
  const [subEdit, setSubEdit] = useState<number | null>(null)
  const [vText, setVText] = useState("")
  const [sPlan, setSPlan] = useState<number | "">("")
  const [sStart, setSStart] = useState(today())
  const [sEnd, setSEnd] = useState("")
  const [sPrice, setSPrice] = useState("")
  const [sPaid, setSPaid] = useState("")
  const [sNote, setSNote] = useState("")
  const [filter, setFilter] = useState<number | "all">("all")

  const load = useCallback(async () => {
    const [full, s] = await Promise.all([
      supabase.from("noctua_plans").select("id, name, price_month, description, color, sort_order, features, max_photos, is_default").order("sort_order").order("id"),
      supabase.from("venue_subscriptions").select("id, club_id, event_id, plan_id, starts_on, ends_on, price_month, paid_until, note"),
    ])
    // Sin supabase/165 aún: las columnas nuevas no existen y se piden solo las de siempre.
    const p: { data: unknown[] | null; error: unknown } = full.error
      ? await supabase.from("noctua_plans").select("id, name, price_month, description, color, sort_order").order("sort_order").order("id")
      : full
    if (p.error || s.error) {
      setMissing(true)
      return
    }
    setMissing(false)
    setNeeds165(!!full.error)
    setPlans(
      ((p.data || []) as Record<string, unknown>[]).map((r) => ({
        ...(r as unknown as Plan),
        features: Array.isArray(r.features) ? r.features.filter(isPlanFeature) : [],
        max_photos: typeof r.max_photos === "number" ? r.max_photos : null,
        is_default: r.is_default === true,
      }))
    )
    setSubs((s.data || []) as Sub[])
  }, [])

  useEffect(() => {
    const init = async () => {
      const { data } = await supabase.auth.getSession()
      if (!isAdminEmail(data.session?.user.email)) {
        window.location.href = "/"
        return
      }
      setChecking(false)
      const [clubs, events] = await Promise.all([
        selectAllPages((from, to) => supabase.from("clubs").select("id, name, neighborhood").order("name").order("id").range(from, to)),
        selectAllPages((from, to) => supabase.from("events").select("id, title").order("title").order("id").range(from, to)),
      ])
      const list: Venue[] = [
        ...((clubs.data || []) as unknown as { id: number; name: string; neighborhood: string | null }[]).map((c) => ({ key: `club-${c.id}`, kind: "club" as const, id: c.id, name: c.name, area: c.neighborhood })),
        ...((events.data || []) as unknown as { id: number; title: string }[]).map((e) => ({ key: `event-${e.id}`, kind: "event" as const, id: e.id, name: e.title, area: null })),
      ]
      setVenues(list)
      load()
    }
    init()
  }, [load])

  const venueByKey = useMemo(() => new Map(venues.map((v) => [v.key, v])), [venues])
  const byLabel = useMemo(() => new Map(venues.map((v) => [venueLabel(v).toLowerCase(), v])), [venues])
  const planById = useMemo(() => new Map(plans.map((p) => [p.id, p])), [plans])
  const subVenue = (s: Sub) => venueByKey.get(s.club_id ? `club-${s.club_id}` : `event-${s.event_id}`)
  const priceOf = (s: Sub) => s.price_month ?? planById.get(s.plan_id)?.price_month ?? 0
  const activeNow = (s: Sub) => s.starts_on <= today() && (!s.ends_on || s.ends_on >= today())

  const status = (s: Sub): { text: string; tone: "ok" | "warn" | "off" | "free" } => {
    if (s.ends_on && s.ends_on < today()) return { text: `Terminó el ${fmtDay(s.ends_on)}`, tone: "off" }
    if (s.starts_on > today()) return { text: `Empieza el ${fmtDay(s.starts_on)}`, tone: "off" }
    if (!priceOf(s)) return { text: "Gratis", tone: "free" }
    if (s.paid_until && s.paid_until >= today()) return { text: `Pagado hasta el ${fmtDay(s.paid_until)}`, tone: "ok" }
    const meanwhile = defaultPlan && defaultPlan.id !== s.plan_id ? ` · mientras, tiene «${defaultPlan.name}»` : ""
    return { text: (s.paid_until ? `Pendiente desde el ${fmtDay(s.paid_until)}` : "Pendiente de pago") + meanwhile, tone: "warn" }
  }

  const defaultPlan = plans.find((p) => p.is_default) || null

  const monthly = subs.filter(activeNow).reduce((a, s) => a + Number(priceOf(s) || 0), 0)
  const pending = subs.filter((s) => status(s).tone === "warn").length

  // ── Planes ──
  const resetPlan = () => {
    setPlanEdit(null)
    setPName("")
    setPPrice("")
    setPDesc("")
    setPColor(COLORS[plans.length % COLORS.length])
    setPFeatures([])
    setPMax("")
    setPDefault(false)
  }
  const savePlan = async () => {
    const name = pName.trim()
    if (!name) return toast("Ponle un nombre al plan", 4000)
    const price = pPrice.trim() === "" ? null : Number(pPrice.replace(",", "."))
    if (price !== null && (Number.isNaN(price) || price < 0)) return toast("El precio no es un número válido", 4000)
    const max = pMax.trim() === "" ? null : Number(pMax)
    if (max !== null && (!Number.isInteger(max) || max < 0 || max > 200)) return toast("El tope de fotos tiene que ser un número entre 0 y 200", 4000)
    const base = { name, price_month: price, description: pDesc.trim() || null, color: pColor }
    const row = needs165 ? base : { ...base, features: PLAN_FEATURES.map((f) => f.key).filter((k) => pFeatures.includes(k)), max_photos: max, is_default: pDefault }
    // Solo un plan puede ser el de por defecto: se le quita al que lo era antes.
    if (!needs165 && pDefault) {
      const prev = plans.find((p) => p.is_default && p.id !== planEdit)
      if (prev) {
        const { error: e0 } = await supabase.from("noctua_plans").update({ is_default: false }).eq("id", prev.id)
        if (e0) return toast("No se pudo guardar: " + e0.message, 5000)
      }
    }
    const { error } = planEdit
      ? await supabase.from("noctua_plans").update(row).eq("id", planEdit)
      : await supabase.from("noctua_plans").insert({ ...row, sort_order: plans.length })
    if (error) return toast(error.message.includes("unique") || error.code === "23505" ? "Ya hay un plan con ese nombre" : "No se pudo guardar: " + error.message, 5000)
    toast(planEdit ? "Plan cambiado" : "Plan creado")
    resetPlan()
    load()
  }
  const editPlan = (p: Plan) => {
    setPlanEdit(p.id)
    setPName(p.name)
    setPPrice(p.price_month === null ? "" : String(p.price_month))
    setPDesc(p.description || "")
    setPColor(p.color)
    setPFeatures(p.features)
    setPMax(p.max_photos === null ? "" : String(p.max_photos))
    setPDefault(p.is_default)
  }
  const deletePlan = async (p: Plan) => {
    if (subs.some((s) => s.plan_id === p.id)) return toast("Este plan lo tiene algún local: cámbiale antes el plan", 5000)
    if (!window.confirm(`¿Borrar el plan «${p.name}»?`)) return
    const { error } = await supabase.from("noctua_plans").delete().eq("id", p.id)
    if (error) return toast("No se pudo borrar: " + error.message, 5000)
    load()
  }

  // ── Locales con plan ──
  const resetSub = () => {
    setSubEdit(null)
    setVText("")
    setSPlan("")
    setSStart(today())
    setSEnd("")
    setSPrice("")
    setSPaid("")
    setSNote("")
  }
  const saveSub = async () => {
    const v = byLabel.get(vText.trim().toLowerCase())
    if (!v) return toast("Elige un local o evento de la lista", 4000)
    if (sPlan === "") return toast("Elige el plan", 4000)
    if (sEnd && sEnd < sStart) return toast("La fecha de fin es anterior a la de inicio", 4000)
    const price = sPrice.trim() === "" ? null : Number(sPrice.replace(",", "."))
    if (price !== null && (Number.isNaN(price) || price < 0)) return toast("El precio no es un número válido", 4000)
    const row = {
      club_id: v.kind === "club" ? v.id : null,
      event_id: v.kind === "event" ? v.id : null,
      plan_id: sPlan,
      starts_on: sStart,
      ends_on: sEnd || null,
      price_month: price,
      paid_until: sPaid || null,
      note: sNote.trim() || null,
    }
    const existing = subs.find((s) => (v.kind === "club" ? s.club_id === v.id : s.event_id === v.id))
    const id = subEdit ?? existing?.id ?? null
    const { error } = id ? await supabase.from("venue_subscriptions").update(row).eq("id", id) : await supabase.from("venue_subscriptions").insert(row)
    if (error) return toast("No se pudo guardar: " + error.message, 5000)
    toast(`${v.name}: plan «${planById.get(Number(sPlan))?.name}» guardado`)
    resetSub()
    load()
  }
  const editSub = (s: Sub) => {
    const v = subVenue(s)
    setSubEdit(s.id)
    setVText(v ? venueLabel(v) : "")
    setSPlan(s.plan_id)
    setSStart(s.starts_on)
    setSEnd(s.ends_on || "")
    setSPrice(s.price_month === null ? "" : String(s.price_month))
    setSPaid(s.paid_until || "")
    setSNote(s.note || "")
    window.scrollTo({ top: 0, behavior: "smooth" })
  }
  const payMonth = async (s: Sub) => {
    // Un mes más pagado: desde lo que ya estaba pagado o, si no hay nada o ya pasó, desde hoy.
    const base = s.paid_until && s.paid_until >= today() ? s.paid_until : today()
    const next = addMonth(base)
    const { error } = await supabase.from("venue_subscriptions").update({ paid_until: next }).eq("id", s.id)
    if (error) return toast("No se pudo guardar: " + error.message, 5000)
    toast(`Pagado hasta el ${fmtDay(next)}`)
    load()
  }
  const removeSub = async (s: Sub) => {
    const v = subVenue(s)
    if (!window.confirm(`¿Quitarle el plan a ${v?.name || "este local"}?`)) return
    const { error } = await supabase.from("venue_subscriptions").delete().eq("id", s.id)
    if (error) return toast("No se pudo quitar: " + error.message, 5000)
    load()
  }

  if (checking) {
    return (
      <AdminShell title="Planes de los locales">
        <p className="text-sm text-zinc-400">Comprobando acceso…</p>
      </AdminShell>
    )
  }

  const shown = subs
    .filter((s) => filter === "all" || s.plan_id === filter)
    .sort((a, b) => (subVenue(a)?.name || "").localeCompare(subVenue(b)?.name || "", "es"))
  const tone = { ok: "text-open", warn: "text-warn", off: "text-zinc-500", free: "text-zinc-300" }

  return (
    <AdminShell
      title="Planes de los locales"
      subtitle="Qué plan de Noctua tiene cada club o evento, desde cuándo, cuánto paga y si está al día. Los planes los defines tú. Solo lo ves tú."
    >
      {missing && <p className="mb-6 rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">Falta ejecutar supabase/152_planes_de_locales.sql en Supabase.</p>}
      {!missing && needs165 && (
        <p className="mb-6 rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">
          Falta ejecutar supabase/165_planes_deciden_mi_club.sql en Supabase para elegir qué incluye cada plan.
        </p>
      )}
      {!missing && !needs165 && plans.length > 0 && !defaultPlan && (
        <p className="mb-6 rounded-xl border border-white/15 bg-white/[0.04] p-4 text-sm text-zinc-300">
          Ningún plan es el de por defecto: los locales sin plan (o con el plan terminado o sin pagar) pueden usar todo «Mi club». Marca uno como
          «plan por defecto» abajo, en «Tus planes».
        </p>
      )}

      {/* Resumen por plan */}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setFilter("all")} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${filter === "all" ? "border-white bg-white text-night" : "border-white/15 text-zinc-200"}`}>
          Todos · {subs.length}
        </button>
        {plans.map((p) => {
          const n = subs.filter((s) => s.plan_id === p.id).length
          const on = filter === p.id
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setFilter(on ? "all" : p.id)}
              className="flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold"
              style={{ borderColor: on ? p.color : "rgba(255,255,255,0.15)", background: on ? `${p.color}26` : undefined, color: on ? "#fff" : "#e4e4e7" }}
            >
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
              {p.name} · {n}
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-sm text-zinc-400">
        Los planes activos suman <strong className="text-ink">{euros(monthly)}</strong> al mes
        {pending > 0 && (
          <>
            {" "}· <strong className="text-warn">{pending} pendiente{pending === 1 ? "" : "s"} de pago</strong>
          </>
        )}
        .
      </p>

      {/* Asignar plan */}
      <Panel pad="p-5" className="mt-6">
        <SectionTitle>{subEdit ? "Cambiar el plan de un local" : "Poner un plan a un local o evento"}</SectionTitle>
        <datalist id="plan-venues">
          {venues.map((v) => (
            <option key={v.key} value={venueLabel(v)} />
          ))}
        </datalist>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Local o evento</span>
            <input list="plan-venues" value={vText} onChange={(e) => setVText(e.target.value)} placeholder="Escribe y elige de la lista" className={`${INPUT} w-full`} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Plan</span>
            <select value={sPlan} onChange={(e) => setSPlan(e.target.value ? Number(e.target.value) : "")} className={`${INPUT} w-full`}>
              <option value="">{plans.length ? "Elige el plan" : "Primero crea un plan abajo"}</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.price_month !== null ? ` · ${euros(p.price_month)}/mes` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Desde</span>
            <input type="date" value={sStart} onChange={(e) => e.target.value && setSStart(e.target.value)} className={`${INPUT} w-full`} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Hasta (vacío = sin fecha de fin)</span>
            <input type="date" value={sEnd} min={sStart} onChange={(e) => setSEnd(e.target.value)} className={`${INPUT} w-full`} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Precio pactado al mes (vacío = el del plan)</span>
            <input inputMode="decimal" value={sPrice} onChange={(e) => setSPrice(e.target.value)} placeholder="Ej.: 39" className={`${INPUT} w-full`} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Pagado hasta</span>
            <input type="date" value={sPaid} onChange={(e) => setSPaid(e.target.value)} className={`${INPUT} w-full`} />
          </label>
          <label className="block text-sm md:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Nota para ti (opcional)</span>
            <input value={sNote} onChange={(e) => setSNote(e.target.value.slice(0, 300))} placeholder="Ej.: paga por Bizum el día 1; habla con Marta" className={`${INPUT} w-full`} />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={saveSub} className={BTN_PRIMARY}>
            {subEdit ? "Guardar cambios" : "Guardar plan"}
          </button>
          {subEdit && (
            <button type="button" onClick={resetSub} className={BTN_GHOST_SM}>
              Cancelar
            </button>
          )}
        </div>
      </Panel>

      {/* Lista */}
      <SectionTitle className="mb-3 mt-10">
        {filter === "all" ? "Locales y eventos con plan" : `Con el plan «${planById.get(filter)?.name}»`} ({shown.length})
      </SectionTitle>
      {shown.length === 0 ? (
        <p className="text-sm text-zinc-400">{subs.length === 0 ? "Aún no has puesto ningún plan a ningún local." : "Ninguno con este plan."}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {shown.map((s) => {
            const v = subVenue(s)
            const p = planById.get(s.plan_id)
            const st = status(s)
            return (
              <li key={s.id} className="rounded-card border border-white/10 bg-surface p-4" style={{ borderLeft: `4px solid ${p?.color || "#555"}` }}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{v?.name || "Borrado"}</p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {v?.kind === "event" ? "Evento" : "Local"} · <span style={{ color: p?.color }}>{p?.name}</span> · {euros(Number(priceOf(s) || 0))}/mes
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Desde el {fmtDay(s.starts_on)}
                      {s.ends_on ? ` hasta el ${fmtDay(s.ends_on)}` : ""}
                    </p>
                    <p className={`mt-1 text-xs font-semibold ${tone[st.tone]}`}>{st.text}</p>
                    {s.note && <p className="mt-1 text-xs text-zinc-500">{s.note}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    {st.tone !== "free" && st.tone !== "off" && (
                      <button type="button" onClick={() => payMonth(s)} className="rounded-lg border border-open/40 px-3 py-1.5 text-xs font-bold text-open hover:bg-open/10">
                        +1 mes pagado
                      </button>
                    )}
                    <button type="button" onClick={() => editSub(s)} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/5">
                      Cambiar
                    </button>
                    <button type="button" onClick={() => removeSub(s)} className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/10">
                      Quitar
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {/* Planes */}
      <SectionTitle className="mb-3 mt-10">Tus planes</SectionTitle>
      <Panel pad="p-5">
        {plans.length === 0 && <p className="mb-4 text-sm text-zinc-400">Aún no hay planes. Crea los que quieras, por ejemplo «Fundador» (gratis), «Básico» y «Pro».</p>}
        {plans.length > 0 && (
          <ul className="mb-5 divide-y divide-white/[0.06]">
            {plans.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-bold text-ink">
                    <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ background: p.color }} />
                    {p.name}
                    <span className="font-semibold text-zinc-400">{p.price_month === null ? "· sin precio" : p.price_month === 0 ? "· gratis" : `· ${euros(p.price_month)}/mes`}</span>
                  </p>
                  {p.description && <p className="mt-1 text-xs text-zinc-400">{p.description}</p>}
                  {!needs165 && (
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                      {p.is_default && <span className="mr-1.5 rounded-full bg-white/10 px-2 py-0.5 font-semibold text-ink">Por defecto</span>}
                      {p.features.length === 0
                        ? "Solo la ficha básica"
                        : PLAN_FEATURES.filter((f) => p.features.includes(f.key))
                            .map((f) => f.label)
                            .join(", ")}
                      {" · "}
                      {p.max_photos === null ? "fotos sin límite" : `hasta ${p.max_photos} fotos`}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button type="button" onClick={() => editPlan(p)} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/5">
                    Cambiar
                  </button>
                  <button type="button" onClick={() => deletePlan(p)} className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/10">
                    Borrar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mb-3 text-xs font-semibold text-zinc-400">{planEdit ? "Cambiar el plan" : "Crear un plan"}</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_140px]">
          <input value={pName} onChange={(e) => setPName(e.target.value.slice(0, 40))} placeholder="Nombre (ej.: Pro)" className={INPUT} />
          <input inputMode="decimal" value={pPrice} onChange={(e) => setPPrice(e.target.value)} placeholder="€ al mes" className={INPUT} />
          <input value={pDesc} onChange={(e) => setPDesc(e.target.value.slice(0, 300))} placeholder="Qué incluye (opcional)" className={`${INPUT} md:col-span-2`} />
        </div>
        {!needs165 && (
          <fieldset className="mt-4">
            <legend className="text-xs font-semibold text-zinc-400">Qué puede usar el local en «Mi club» con este plan</legend>
            <p className="mt-1 text-xs text-zinc-500">La ficha básica (horario, música, precio, portada, redes…), los avisos, la pegatina y los mensajes van siempre incluidos.</p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PLAN_FEATURES.map((f) => {
                const on = pFeatures.includes(f.key)
                return (
                  <label key={f.key} className="flex cursor-pointer items-center gap-2.5 rounded-ctl border border-white/10 px-3 py-2.5 text-sm text-zinc-200 hover:bg-white/[0.03]">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => setPFeatures((prev) => (on ? prev.filter((k) => k !== f.key) : [...prev, f.key]))}
                      className="h-4 w-4 accent-brand"
                    />
                    {f.label}
                  </label>
                )
              })}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[220px_1fr] md:items-center">
              <input
                inputMode="numeric"
                value={pMax}
                onChange={(e) => setPMax(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
                placeholder="Fotos de la galería"
                aria-label="Tope de fotos de la galería"
                className={INPUT}
              />
              <p className="text-xs text-zinc-500">Cuántas fotos puede tener la galería, aparte de la portada. Vacío = sin límite.</p>
            </div>
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm text-zinc-200">
              <input type="checkbox" checked={pDefault} onChange={(e) => setPDefault(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand" />
              <span>
                Plan por defecto
                <span className="block text-xs text-zinc-500">Lo tienen los locales sin plan y los que tienen el plan terminado o sin pagar. Solo puede haber uno.</span>
              </span>
            </label>
          </fieldset>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-400">Color:</span>
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              aria-pressed={pColor === c}
              onClick={() => setPColor(c)}
              className={`h-7 w-7 rounded-full ${pColor === c ? "ring-2 ring-white ring-offset-2 ring-offset-night" : ""}`}
              style={{ background: c }}
            />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={savePlan} className={BTN_PRIMARY}>
            {planEdit ? "Guardar cambios" : "Crear plan"}
          </button>
          {planEdit && (
            <button type="button" onClick={resetPlan} className={BTN_GHOST_SM}>
              Cancelar
            </button>
          )}
        </div>
      </Panel>
    </AdminShell>
  )
}
