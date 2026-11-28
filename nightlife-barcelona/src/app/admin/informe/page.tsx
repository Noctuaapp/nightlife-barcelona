"use client"

import { ownSourceLabel } from "../../../lib/sourceLabel"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Check, Copy, Printer, QrCode, Search } from "lucide-react"
import { supabase } from "../../../lib/supabase"
import { ADMIN_EMAIL } from "../../../lib/admin"
import { fetchAllPages } from "../../../lib/fetchAll"
import NocOwl from "../../../components/mascot/NocOwl"

// Informe para el local (27/11/2026). Una hoja con los números de la ficha de un club en Noctua, pensada para
// enseñársela al local en una visita, mandarla por WhatsApp (captura o PDF) o imprimirla al proponerle ser
// local fundador. Es el «lo que Noctua te trae» del plan de relación con locales.
//   · Datos: owner_item_stats() (supabase/50 y 137). El admin lo ve todo; la comparación con el periodo anterior
//     solo sale en la hoja si se marca (por defecto no: con pocas visitas, un «-40 %» asusta más que ayuda).
//   · Lo que solo es para Jordi (avisos de «no me dejan entrar», visitas brutas) va fuera de la hoja y no se imprime.
//   · Sin el SQL 137 funciona igual, pero las llamadas a un taxi desde la ficha se suman a «llamar» y no hay comparación
//     de acciones: se avisa arriba.
//   · Al imprimir (o «Guardar como PDF») solo sale la hoja, en blanco: ver .lr-sheet en globals.css.

type Stats = {
  days: number
  views: number
  visitors: number
  views_prev?: number
  visitors_prev?: number
  actions_prev?: number
  clicks: Record<string, number>
  daily: { day: string; views: number }[]
  sources: { label: string; n: number }[]
  devices: { label: string; n: number }[]
  hours: { h: number; n: number }[]
  favorites: number
  attendances: number
  checkins: number
  entry_denials?: number
}

type ClubLite = { id: number; name: string; slug: string | null; neighborhood: string | null; city: string | null; created_at: string | null }

// Lo que la persona hizo hacia el local, en el orden en que más le importa a un local.
const ACTIONS: { key: string; label: string; also?: string }[] = [
  { key: "directions_click", label: "Pidieron cómo llegar" },
  { key: "phone_click", label: "Llamaron al local" },
  { key: "tickets_click", label: "Fueron a por entradas" },
  { key: "website_click", label: "Abrieron vuestra web" },
  { key: "instagram_click", label: "Abrieron vuestro Instagram" },
  { key: "tiktok_click", label: "Abrieron vuestro TikTok" },
  { key: "ride_click", label: "Pidieron un taxi o VTC para ir", also: "taxi_call" },
  { key: "share_click", label: "Compartieron la ficha" },
  { key: "favorite_click", label: "Guardaron el local en favoritos" },
]

const SOURCE_LABELS: Record<string, string> = {
  search: "Google y buscadores",
  instagram: "Instagram",
  tiktok: "TikTok",
  social: "Otras redes",
  messaging: "WhatsApp y Telegram",
  invite: "Invitaciones de amigos",
  pwa: "App de Noctua",
  direct: "Directo o desde Noctua",
}

const PERIODS = [7, 30, 90]
const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

// Franjas en vez de 24 horas: se leen de un vistazo y cuentan lo que le importa a un local de noche.
const SLOTS: { label: string; hours: number[] }[] = [
  { label: "Mañana (6–14 h)", hours: [6, 7, 8, 9, 10, 11, 12, 13] },
  { label: "Tarde (14–20 h)", hours: [14, 15, 16, 17, 18, 19] },
  { label: "Noche (20–2 h)", hours: [20, 21, 22, 23, 0, 1] },
  { label: "Madrugada (2–6 h)", hours: [2, 3, 4, 5] },
]

const fmt = (n: number) => n.toLocaleString("es-ES")
const pctOf = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)

function madridDate(d: Date) {
  const parts = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "numeric", year: "numeric" }).formatToParts(d)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0)
  return { day: get("day"), month: get("month"), year: get("year") }
}

function periodLabel(days: number) {
  const to = madridDate(new Date())
  const from = madridDate(new Date(Date.now() - days * 86400000))
  const left = `${from.day} ${MONTHS[from.month - 1]}${from.year !== to.year ? ` ${from.year}` : ""}`
  return `${left} – ${to.day} ${MONTHS[to.month - 1]} ${to.year}`
}

function trendText(now: number, prev: number | undefined, days: number) {
  if (prev === undefined || prev === null) return null
  const before = days === 7 ? "semana anterior" : days === 30 ? "mes anterior" : "3 meses anteriores"
  if (prev === 0) return now > 0 ? `nuevo vs. ${before}` : null
  const change = Math.round(((now - prev) / prev) * 100)
  if (change === 0) return `igual que ${days === 90 ? "los" : "el"} ${before}`
  return `${change > 0 ? "+" : ""}${change} % vs. ${before}`
}

function Bar({ label, n, max }: { label: string; n: number; max: number }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
      <span className="text-[13px] text-[#2b2838]">{label}</span>
      <span className="text-[13px] font-bold tabular-nums text-[#14121c]">{fmt(n)}</span>
      <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-[#ece9f5]">
        <span className="block h-full rounded-full bg-[#6a46f5]" style={{ width: `${max > 0 ? Math.max(4, (n / max) * 100) : 0}%` }} />
      </span>
    </li>
  )
}

function Kpi({ value, label, note }: { value: number; label: string; note?: string | null }) {
  return (
    <div className="rounded-[14px] bg-[#f4f1ff] px-3 py-3.5 sm:px-4 sm:py-4">
      <p className="text-[24px] font-black leading-none tabular-nums text-[#4529a8] sm:text-[30px]">{fmt(value)}</p>
      <p className="mt-1.5 text-[11.5px] font-semibold leading-snug text-[#2b2838] sm:text-[12px]">{label}</p>
      {note && <p className="mt-1 text-[11px] text-[#6b6878]">{note}</p>}
    </div>
  )
}

export default function LocalReportPage() {
  const [checkingAdmin, setCheckingAdmin] = useState(true)
  const [clubs, setClubs] = useState<ClubLite[]>([])
  const [clubId, setClubId] = useState<number | null>(null)
  const [days, setDays] = useState(30)
  const [compare, setCompare] = useState(false)
  const [q, setQ] = useState("")
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState(false)
  // Código Noctua (supabase/138): personas que vieron el código y canjes en el periodo. null = sin SQL 138 o sin promo.
  const [promo, setPromo] = useState<{ has_promo: boolean; viewers: number; redeems: number } | null>(null)
  // Lista Noctua (supabase/139): grupos apuntados, personas y cuántas entraron. null = sin SQL 139 o sin lista.
  const [guests, setGuests] = useState<{ has_list: boolean; signups: number; people: number; entered: number } | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user.email !== ADMIN_EMAIL) {
        window.location.href = "/login"
        return
      }
      setCheckingAdmin(false)
    })
    // ?club=123&dias=30 (enlace desde Datos de negocio). Se lee a mano para no necesitar Suspense.
    const params = new URLSearchParams(window.location.search)
    const c = Number(params.get("club"))
    if (Number.isFinite(c) && c > 0) setClubId(c)
    const d = Number(params.get("dias"))
    if (PERIODS.includes(d)) setDays(d)
  }, [])

  useEffect(() => {
    if (checkingAdmin) return
    fetchAllPages<ClubLite>((lo, hi) => supabase.from("clubs").select("id, name, slug, neighborhood, city, created_at").order("name").range(lo, hi)).then(setClubs)
  }, [checkingAdmin])

  useEffect(() => {
    if (checkingAdmin || !clubId) return
    let current = true
    setLoading(true)
    setError("")
    supabase.rpc("owner_item_stats", { p_type: "club", p_id: clubId, p_days: days }).then(({ data, error }) => {
      if (!current) return
      setLoading(false)
      if (error || !data) {
        setStats(null)
        setError(error?.message || "Sin datos")
        return
      }
      setStats(data as Stats)
    })
    supabase.rpc("promo_stats", { p_club: clubId, p_days: days }).then(({ data, error }) => {
      if (!current) return
      setPromo(error || !data ? null : (data as { has_promo: boolean; viewers: number; redeems: number }))
    })
    supabase.rpc("guest_list_stats", { p_club: clubId, p_days: days }).then(({ data, error }) => {
      if (!current) return
      setGuests(error || !data ? null : (data as { has_list: boolean; signups: number; people: number; entered: number }))
    })
    // Que el enlace de la barra de direcciones sirva para volver a este mismo informe.
    const url = new URL(window.location.href)
    url.searchParams.set("club", String(clubId))
    url.searchParams.set("dias", String(days))
    window.history.replaceState(null, "", url.toString())
    return () => { current = false }
  }, [checkingAdmin, clubId, days])

  const club = useMemo(() => clubs.find((c) => c.id === clubId) || null, [clubs, clubId])

  const matches = useMemo(() => {
    const term = q.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    if (!term) return []
    return clubs
      .filter((c) => c.name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(term))
      .slice(0, 8)
  }, [clubs, q])

  const report = useMemo(() => {
    if (!stats) return null
    const clicks = stats.clicks || {}
    const has137 = "actions_prev" in stats
    const rows = ACTIONS.map((a) => ({ label: a.label, n: (clicks[a.key] || 0) + (a.also ? clicks[a.also] || 0 : 0) })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n)
    // Guardar en favoritos se cuenta como acción del periodo; el total de favoritos va aparte (es acumulado).
    const actions = rows.reduce((s, r) => s + r.n, 0)
    const maxAction = Math.max(0, ...rows.map((r) => r.n))

    const hourMap = new Map(stats.hours.map((h) => [h.h, h.n]))
    const slots = SLOTS.map((s) => ({ label: s.label, n: s.hours.reduce((t, h) => t + (hourMap.get(h) || 0), 0) }))
    const maxSlot = Math.max(0, ...slots.map((s) => s.n))

    const byWeekday = new Array(7).fill(0) as number[]
    for (const d of stats.daily) {
      const wd = new Date(`${d.day}T12:00:00Z`).getUTCDay()
      byWeekday[wd] += d.views
    }
    const topDays = byWeekday
      .map((n, i) => ({ n, i }))
      .filter((d) => d.n > 0)
      .sort((a, b) => b.n - a.n)
      .slice(0, 2)
      .map((d) => WEEKDAYS[d.i])

    const totalSources = stats.sources.reduce((s, r) => s + r.n, 0)
    const sources = stats.sources.slice(0, 4).map((s) => ({ label: SOURCE_LABELS[s.label] || ownSourceLabel(s.label) || s.label, pct: pctOf(s.n, totalSources) }))
    const totalDevices = stats.devices.reduce((s, r) => s + r.n, 0)
    const mobile = stats.devices.find((d) => d.label === "mobile")?.n || 0
    const mobileOutOf10 = totalDevices > 0 ? Math.round((mobile / totalDevices) * 10) : null

    return { rows, actions, maxAction, slots, maxSlot, topDays, sources, mobileOutOf10, has137 }
  }, [stats])

  const name = club?.name || "vuestro local"
  // Desde cuándo está el local en Noctua (28/11/2026): si entró dentro del periodo, los datos empiezan ese día.
  const sinceLabel = club?.created_at ? new Date(club.created_at).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }) : null
  const sinceInPeriod = !!(club?.created_at && stats && Date.now() - new Date(club.created_at).getTime() < stats.days * 86400000)

  const summaryText = () => {
    if (!stats || !report) return ""
    const facts = [
      sinceLabel ? `• En Noctua desde el ${sinceLabel}` : null,
      `• ${fmt(stats.visitors)} personas vieron vuestra ficha`,
      ...report.rows.map((r) => `• ${r.label}: ${fmt(r.n)}`),
      stats.favorites > 0 ? `• ${fmt(stats.favorites)} personas os tienen en favoritos` : null,
      report.topDays.length ? `• Días con más visitas: ${report.topDays.join(" y ")}` : null,
      promo?.has_promo ? `• Código Noctua: ${fmt(promo.viewers)} personas lo vieron y se canjeó ${fmt(promo.redeems)} ${promo.redeems === 1 ? "vez" : "veces"}` : null,
      guests?.has_list ? `• Lista Noctua: se apuntaron ${fmt(guests.people)} personas y entraron ${fmt(guests.entered)}` : null,
    ].filter(Boolean)
    return [`Informe de ${name} en Noctua (${periodLabel(stats.days)})`, "", ...facts, "", "Datos anónimos de noctuaapp.com"].join("\n")
  }

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText())
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      /* sin permiso de portapapeles: no pasa nada */
    }
  }

  if (checkingAdmin)
    return (
      <main className="flex min-h-screen items-center justify-center bg-night text-ink">
        <p className="text-sm text-muted">Cargando...</p>
      </main>
    )

  const visitorsTrend = compare && stats ? trendText(stats.visitors, stats.visitors_prev, stats.days) : null
  const actionsTrend = compare && stats && report?.has137 ? trendText(report.actions, stats.actions_prev, stats.days) : null

  return (
    <main className="lr-page min-h-screen bg-night px-4 pb-24 pt-6 text-ink sm:px-6">
      <div className="mx-auto max-w-[760px]">
        {/* Barra de trabajo: no sale al imprimir. */}
        <div className="lr-noprint mb-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Link href="/admin/datos" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
                <ArrowLeft size={14} /> Datos de negocio
              </Link>
              <h1 className="mt-1 text-xl font-black">Informe para el local</h1>
              <p className="text-xs text-muted">Para enseñarlo en una visita, mandarlo por WhatsApp o guardarlo en PDF.</p>
            </div>
            {stats && (
              <div className="flex gap-2">
                <button type="button" onClick={copySummary} className="ui-btn ui-btn-sm ui-btn-secondary">
                  {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copiado" : "Copiar texto"}
                </button>
                {/* Pegatina con QR del local, para llevarla impresa a la visita (28/11/2026). */}
                {club?.slug && (
                  <Link href={`/pegatina/${club.slug}`} className="ui-btn ui-btn-sm ui-btn-secondary">
                    <QrCode size={14} /> Pegatina QR
                  </Link>
                )}
                <button type="button" onClick={() => window.print()} className="ui-btn ui-btn-sm ui-btn-primary">
                  <Printer size={14} /> Imprimir o PDF
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={club ? `Cambiar de local (ahora: ${club.name})` : "Busca el local..."}
              className="ui-input ui-input-flat w-full !pl-9"
              aria-label="Buscar local"
            />
            {matches.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-ctl border border-white/10 bg-surface shadow-xl">
                {matches.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => { setClubId(c.id); setQ("") }}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-white/5"
                    >
                      <span className="font-semibold">{c.name}</span>
                      <span className="text-xs text-muted">{[c.neighborhood, c.city === "madrid" ? "Madrid" : null].filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-full border border-white/10 bg-surface p-1" role="group" aria-label="Periodo">
              {PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDays(p)}
                  aria-pressed={days === p}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${days === p ? "bg-brand text-white" : "text-muted hover:text-ink"}`}
                >
                  {p} días
                </button>
              ))}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-muted">
              <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} className="accent-[#7c5cff]" />
              Comparar con el periodo anterior
            </label>
          </div>

          {stats && (
            <p className="rounded-ctl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-muted">
              Solo para ti: {fmt(stats.views)} visitas a la ficha
              {stats.views_prev !== undefined ? ` (antes ${fmt(stats.views_prev)})` : ""}
              {stats.entry_denials ? ` · ${fmt(stats.entry_denials)} ${stats.entry_denials === 1 ? "aviso" : "avisos"} de «no me dejan entrar»` : ""}
              {report && !report.has137 ? " · Falta el SQL 137: las llamadas a taxi se suman a «llamar» y no hay comparación de acciones." : ""}
            </p>
          )}
          {error && <p className="text-sm text-red-300">No se pudo cargar el informe ({error}).</p>}
        </div>

        {!clubId && (
          <p className="lr-noprint rounded-card border border-white/10 bg-surface px-5 py-8 text-center text-sm text-muted">
            Busca un local arriba para ver su informe.
          </p>
        )}

        {clubId && loading && !stats && <p className="lr-noprint text-sm text-muted">Cargando informe...</p>}

        {stats && report && (
          <article className="lr-sheet rounded-[18px] bg-white px-6 py-7 text-[#14121c] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.8)] sm:px-9 sm:py-9">
            <header className="flex items-start justify-between gap-4 border-b border-[#ece9f5] pb-5">
              <div className="flex items-center gap-2.5">
                <NocOwl size={38} seasonal={false} />
                <div>
                  <p className="text-[15px] font-black leading-none tracking-tight">Noctua</p>
                  <p className="mt-1 text-[11px] text-[#6b6878]">noctuaapp.com</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold text-[#6b6878]">Informe del local</p>
                <p className="text-[12px] font-bold text-[#2b2838]">{periodLabel(stats.days)}</p>
              </div>
            </header>

            <h2 className="mt-6 text-[26px] font-black leading-tight tracking-tight">{name}</h2>
            {sinceLabel && (
              <p className="mt-1 text-[12px] font-semibold text-[#6b6878]">
                En Noctua desde el {sinceLabel}
                {sinceInPeriod ? " · los datos empiezan ese día" : ""}
              </p>
            )}
            <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-[#2b2838]">
              En los últimos {stats.days} días, <strong>{fmt(stats.visitors)} personas</strong> vieron vuestra ficha en Noctua
              {report.actions > 0 ? <> y hubo <strong>{fmt(report.actions)} acciones</strong> hacia el local: llamar, pedir cómo llegar, abrir vuestra web o redes.</> : "."}
            </p>

            <div className={`mt-6 grid gap-2 sm:gap-3 ${stats.favorites > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
              <Kpi value={stats.visitors} label="personas vieron la ficha" note={visitorsTrend} />
              <Kpi value={report.actions} label="acciones hacia el local" note={actionsTrend} />
              {stats.favorites > 0 && <Kpi value={stats.favorites} label="os tienen en favoritos" />}
            </div>

            {promo?.has_promo && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border-2 border-dashed border-[#c9bdfc] px-4 py-3">
                <p className="text-[13px] font-black text-[#4529a8]">Código Noctua</p>
                <p className="text-[13px] text-[#2b2838]">
                  <strong>{fmt(promo.viewers)}</strong> {promo.viewers === 1 ? "persona lo vio" : "personas lo vieron"} · <strong>{fmt(promo.redeems)}</strong> {promo.redeems === 1 ? "canje" : "canjes"} en el local
                </p>
              </div>
            )}

            {guests?.has_list && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border-2 border-dashed border-[#c9bdfc] px-4 py-3">
                <p className="text-[13px] font-black text-[#4529a8]">Lista Noctua</p>
                <p className="text-[13px] text-[#2b2838]">
                  <strong>{fmt(guests.people)}</strong> {guests.people === 1 ? "persona apuntada" : "personas apuntadas"} · <strong>{fmt(guests.entered)}</strong> {guests.entered === 1 ? "entró" : "entraron"} al local
                </p>
              </div>
            )}

            <div className="mt-8 grid gap-8 sm:grid-cols-2">
              <section>
                <h3 className="text-[13px] font-black">Qué hicieron en vuestra ficha</h3>
                {report.rows.length > 0 ? (
                  <ul className="mt-3 space-y-3">
                    {report.rows.map((r) => <Bar key={r.label} label={r.label} n={r.n} max={report.maxAction} />)}
                  </ul>
                ) : (
                  <p className="mt-3 text-[13px] text-[#6b6878]">Todavía no hay acciones en este periodo.</p>
                )}
              </section>

              <section>
                <h3 className="text-[13px] font-black">Cuándo miran la ficha</h3>
                {report.maxSlot > 0 ? (
                  <ul className="mt-3 space-y-3">
                    {report.slots.map((s) => <Bar key={s.label} label={s.label} n={s.n} max={report.maxSlot} />)}
                  </ul>
                ) : (
                  <p className="mt-3 text-[13px] text-[#6b6878]">Sin visitas en este periodo.</p>
                )}
                {report.topDays.length > 0 && (
                  <p className="mt-3 text-[12px] text-[#2b2838]">Días con más visitas: <strong>{report.topDays.join(" y ")}</strong>.</p>
                )}
              </section>
            </div>

            {(report.sources.length > 0 || report.mobileOutOf10 !== null || stats.attendances > 0 || stats.checkins > 0) && (
              <section className="mt-8 border-t border-[#ece9f5] pt-6">
                <h3 className="text-[13px] font-black">De dónde llegan</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {report.sources.map((s) => (
                    <span key={s.label} className="rounded-full bg-[#f4f1ff] px-3 py-1.5 text-[12px] text-[#2b2838]">
                      {s.label} <strong className="text-[#4529a8]">{s.pct} %</strong>
                    </span>
                  ))}
                </div>
                <ul className="mt-4 space-y-1 text-[12px] text-[#2b2838]">
                  {report.mobileOutOf10 !== null && <li>{report.mobileOutOf10} de cada 10 personas os miran desde el móvil.</li>}
                  {stats.attendances > 0 && <li>{fmt(stats.attendances)} {stats.attendances === 1 ? "persona marcó" : "personas marcaron"} «Asistiré» para alguna noche.</li>}
                  {stats.checkins > 0 && <li>{fmt(stats.checkins)} {stats.checkins === 1 ? "persona hizo" : "personas hicieron"} check-in en el local con Noctua.</li>}
                </ul>
              </section>
            )}

            <footer className="mt-8 flex flex-wrap items-end justify-between gap-3 border-t border-[#ece9f5] pt-5 text-[11px] text-[#6b6878]">
              <p className="max-w-[46ch]">Datos anónimos y agregados de Noctua: solo números, nunca quién ha sido.</p>
              <p className="font-semibold text-[#2b2838]">locales@noctuaapp.com</p>
            </footer>
          </article>
        )}
      </div>
    </main>
  )
}
