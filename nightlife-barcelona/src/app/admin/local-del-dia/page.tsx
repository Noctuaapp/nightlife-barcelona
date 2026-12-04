"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import AdminShell from "../../../components/admin/AdminShell"
import { Panel, INPUT, BTN_PRIMARY, BTN_GHOST_SM, StatusPill } from "../../../components/admin/ui"
import { useAdminCity } from "../../../components/admin/AdminCity"
import { supabase } from "../../../lib/supabase"
import { isAdminEmail } from "../../../lib/admin"
import { selectAllPages } from "../../../lib/fetchAll"
import { rowsOfCity } from "../../../lib/adminCity"
import { nightDate } from "../../../lib/picks"
import { toast } from "../../../components/ui/Toast"

// Local del día (04/12/2026, supabase/157_local_del_dia.sql). Un local por día que ha pagado por salir en la portada
// en una tarjeta suave, con «Patrocinado». Aquí se reparte el calendario: cada día libre o con su local y su frase.
// Los días pasados enseñan cuántas veces se vio la tarjeta y cuántas se tocó (solo lo ves tú; no se le dan al local).
// Cada día es una fila: al pasar el día deja de salir solo, no hay que quitarlo. Arriba, «Varios días a la vez»: eliges el
// local, tocas los días en el calendario (o «viernes», «sábados»…) y se pone en todos de golpe.
// 04/12/2026 (SQL 158): cada uno dura 24 horas seguidas. Si lo pones para hoy, desde ese momento; si es para otro día,
// desde las 6:00 de ese día o, si el de antes aún no ha acabado, desde que acaba. Lo calcula Supabase al guardar.

type Place = { city: string | null; latitude: number | null; longitude: number | null }
type ClubOption = { id: number; name: string; neighborhood: string | null } & Place
type Row = { day: string; city: string; club_id: number; tagline: string | null; starts_at?: string | null; ends_at?: string | null }
type Stat = { day: string; city: string; views: number; clicks: number }

const DAYS_AHEAD = 42
const DAYS_BACK = 14
const iso = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (day: string, n: number) => iso(new Date(new Date(`${day}T12:00:00Z`).getTime() + n * 86400000))
const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })
const optionLabel = (c: ClubOption) => (c.neighborhood ? `${c.name} · ${c.neighborhood}` : c.name)
// «vie 4, 11:44»
const fmtMoment = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { timeZone: "Europe/Madrid", weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
const windowText = (r: Row) => (r.starts_at && r.ends_at ? `de ${fmtMoment(r.starts_at)} a ${fmtMoment(r.ends_at)}` : null)
const isLive = (r: Row) => !!(r.starts_at && r.ends_at && new Date(r.starts_at).getTime() <= Date.now() && new Date(r.ends_at).getTime() > Date.now())

export default function AdminLocalDelDiaPage() {
  const [checking, setChecking] = useState(true)
  const [city] = useAdminCity()
  const [allClubs, setAllClubs] = useState<ClubOption[]>([])
  const clubs = useMemo(() => rowsOfCity(allClubs, city), [allClubs, city])
  const clubById = useMemo(() => new Map(allClubs.map((c) => [c.id, c])), [allClubs])
  const byLabel = useMemo(() => new Map(clubs.map((c) => [optionLabel(c).toLowerCase(), c])), [clubs])
  const [rows, setRows] = useState<Row[]>([])
  const [stats, setStats] = useState<Stat[]>([])
  const [missing, setMissing] = useState(false)
  const [showPast, setShowPast] = useState(false)

  // Formulario de un día
  const [editing, setEditing] = useState<string | null>(null)
  const [clubText, setClubText] = useState("")
  const [tagline, setTagline] = useState("")
  const [saving, setSaving] = useState(false)

  // Varios días a la vez
  const [multiClub, setMultiClub] = useState("")
  const [multiTagline, setMultiTagline] = useState("")
  const [picked, setPicked] = useState<Set<string>>(new Set())

  const today = nightDate()

  const load = useCallback(async () => {
    const from = addDays(today, -DAYS_BACK)
    const [r, s] = await Promise.all([
      supabase.from("local_del_dia").select("day, city, club_id, tagline, starts_at, ends_at").gte("day", from).order("day"),
      supabase.from("local_del_dia_stats").select("day, city, views, clicks").gte("day", from),
    ])
    if (r.error) {
      setMissing(true)
      return
    }
    setMissing(false)
    setRows((r.data || []) as Row[])
    setStats(s.error ? [] : ((s.data || []) as Stat[]))
  }, [today])

  useEffect(() => {
    const init = async () => {
      const { data } = await supabase.auth.getSession()
      if (!isAdminEmail(data.session?.user.email)) {
        window.location.href = "/"
        return
      }
      setChecking(false)
      const res = await selectAllPages((from, to) =>
        supabase.from("clubs").select("id, name, neighborhood, city, latitude, longitude").eq("hidden", false).order("name").order("id").range(from, to),
      )
      setAllClubs((res.data || []) as unknown as ClubOption[])
      load()
    }
    init()
  }, [load])

  const rowOf = (day: string) => rows.find((r) => r.day === day && r.city === city) || null
  const statOf = (day: string) => stats.find((s) => s.day === day && s.city === city) || null

  const startEdit = (day: string) => {
    const r = rowOf(day)
    const c = r ? clubById.get(r.club_id) : null
    setEditing(day)
    setClubText(c ? optionLabel(c) : "")
    setTagline(r?.tagline || "")
  }

  const save = async () => {
    if (!editing) return
    const club = byLabel.get(clubText.trim().toLowerCase())
    if (!club) return toast("Elige el local de la lista.", 4000)
    setSaving(true)
    const { error } = await supabase
      .from("local_del_dia")
      .upsert({ day: editing, city, club_id: club.id, tagline: tagline.trim() || null }, { onConflict: "day,city" })
    setSaving(false)
    if (error) return toast("No se pudo guardar: " + error.message, 6000)
    toast(`${club.name}: local del día el ${fmtDay(editing)}.`, 3000)
    setEditing(null)
    load()
  }

  const togglePick = (day: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(day)) next.delete(day)
      else next.add(day)
      return next
    })

  // Viernes = 5, sábado = 6 (getUTCDay sobre la fecha a mediodía).
  const pickWeekdays = (dows: number[] | null) =>
    setPicked(new Set(Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).filter((d) => dows === null || dows.includes(new Date(`${d}T12:00:00Z`).getUTCDay()))))

  const saveMany = async () => {
    const club = byLabel.get(multiClub.trim().toLowerCase())
    if (!club) return toast("Elige el local de la lista.", 4000)
    const days = [...picked].sort()
    if (days.length === 0) return toast("Toca los días en el calendario.", 4000)
    const taken = days.map((d) => ({ d, r: rowOf(d) })).filter((x) => x.r && x.r.club_id !== club.id)
    if (taken.length > 0) {
      const list = taken.map((x) => `${fmtDay(x.d)} (${clubById.get(x.r!.club_id)?.name || "otro local"})`).join("\n")
      if (!window.confirm(`Estos días ya tienen local y se cambiarán por ${club.name}:\n\n${list}\n\n¿Seguro?`)) return
    }
    setSaving(true)
    const { error } = await supabase
      .from("local_del_dia")
      .upsert(days.map((day) => ({ day, city, club_id: club.id, tagline: multiTagline.trim() || null })), { onConflict: "day,city" })
    setSaving(false)
    if (error) return toast("No se pudo guardar: " + error.message, 6000)
    toast(`${club.name}: local del día en ${days.length} ${days.length === 1 ? "día" : "días"}.`, 3500)
    setPicked(new Set())
    load()
  }

  const remove = async (day: string) => {
    const r = rowOf(day)
    if (!r) return
    if (!window.confirm(`¿Dejar libre el ${fmtDay(day)}?`)) return
    const { error } = await supabase.from("local_del_dia").delete().eq("day", day).eq("city", city)
    if (error) return toast("No se pudo quitar: " + error.message, 5000)
    load()
  }

  if (checking) {
    return (
      <AdminShell title="Local del día">
        <p className="text-sm text-zinc-400">Comprobando acceso…</p>
      </AdminShell>
    )
  }

  const upcoming = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i))
  // Calendario de «Varios días»: empieza el lunes de esta semana; los días ya pasados quedan en blanco.
  const lead = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
  const calendar: (string | null)[] = [...Array.from({ length: lead }, () => null), ...upcoming]
  const past = Array.from({ length: DAYS_BACK }, (_, i) => addDays(today, -(i + 1)))
  const monthKey = today.slice(0, 7)
  const monthDays = upcoming.filter((d) => d.startsWith(monthKey))
  const soldThisMonth = monthDays.filter((d) => rowOf(d)).length
  const liveRow = rows.find((r) => r.city === city && isLive(r)) || null
  const liveStat = liveRow ? statOf(liveRow.day) : null

  const dayRow = (day: string, isPast: boolean) => {
    const r = rowOf(day)
    const c = r ? clubById.get(r.club_id) : null
    const st = statOf(day)
    const isToday = day === today
    const weekend = [5, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())
    if (editing === day) {
      return (
        <li key={day} className="rounded-2xl border border-brand/40 bg-brand/[0.06] p-4">
          <p className="text-sm font-bold text-ink">{fmtDay(day)}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <input list="ldd-clubs" value={clubText} onChange={(e) => setClubText(e.target.value)} placeholder="Local" aria-label="Local" className={INPUT} autoFocus />
            <input value={tagline} onChange={(e) => setTagline(e.target.value.slice(0, 90))} placeholder="Frase (opcional): 2x1 hasta la 1:00" aria-label="Frase" className={INPUT} />
            <div className="flex gap-2">
              <button type="button" onClick={save} disabled={saving} className={BTN_PRIMARY}>
                Guardar
              </button>
              <button type="button" onClick={() => setEditing(null)} className={BTN_GHOST_SM}>
                Cancelar
              </button>
            </div>
          </div>
        </li>
      )
    }
    return (
      <li key={day} className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${isToday ? "border-[#f5c542]/40 bg-[#f5c542]/[0.06]" : "border-white/10 bg-white/[0.02]"}`}>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-semibold capitalize ${weekend ? "text-ink" : "text-zinc-300"}`}>
            {fmtDay(day)}
            {isToday && <span className="ml-2 text-xs font-semibold normal-case text-[#f5c542]">Hoy</span>}
          </p>
          {r ? (
            <>
              <p className="mt-0.5 truncate text-sm text-zinc-200">
                <strong className="font-bold text-ink">{c?.name || `Local ${r.club_id}`}</strong>
                {r.tagline && <span className="text-zinc-400"> · {r.tagline}</span>}
              </p>
              {windowText(r) && (
                <p className={`mt-0.5 text-xs ${isLive(r) ? "font-semibold text-open" : "text-zinc-500"}`}>
                  {isLive(r) ? "Saliendo ahora · " : ""}
                  {windowText(r)}
                </p>
              )}
            </>
          ) : (
            <p className="mt-0.5 text-sm text-zinc-500">Libre</p>
          )}
          {r && (isPast || isToday) && (
            <p className="mt-0.5 text-xs tabular-nums text-zinc-400">{st ? `${st.views} la vieron · ${st.clicks} la tocaron` : "sin datos"}</p>
          )}
        </div>
        {!isPast && (
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => startEdit(day)} className={BTN_GHOST_SM}>
              {r ? "Cambiar" : "Poner local"}
            </button>
            {r && (
              <button type="button" onClick={() => remove(day)} className={BTN_GHOST_SM}>
                Quitar
              </button>
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    <AdminShell
      title="Local del día"
      subtitle="Un local por día que paga por salir en la portada: una tarjeta suave abajo, una vez por persona, con la etiqueta «Patrocinado». Cada uno sale 24 horas seguidas: si lo pones para hoy, desde ese momento; si es para otro día, desde las 6:00 (o desde que acaba el anterior). Al acabar deja de salir solo. Las cifras son solo para ti."
    >
      {missing && <p className="mb-6 rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">Falta ejecutar supabase/157_local_del_dia.sql en Supabase.</p>}

      <datalist id="ldd-clubs">
        {clubs.map((c) => (
          <option key={c.id} value={optionLabel(c)} />
        ))}
      </datalist>

      <div className="grid gap-3 sm:grid-cols-2">
        <Panel pad="p-4">
          <p className="text-xs text-zinc-400">Días vendidos lo que queda de mes</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink">
            {soldThisMonth} <span className="text-base font-semibold text-zinc-500">de {monthDays.length}</span>
          </p>
        </Panel>
        <Panel pad="p-4">
          <p className="text-xs text-zinc-400">Saliendo ahora</p>
          {liveRow ? (
            <p className="mt-1 text-sm text-zinc-200">
              <strong className="text-ink">{clubById.get(liveRow.club_id)?.name}</strong>
              {liveRow.ends_at && <span className="text-zinc-400"> · hasta {fmtMoment(liveRow.ends_at)}</span>}
              <br />
              {liveStat ? `${liveStat.views} la han visto, ${liveStat.clicks} la han tocado` : "aún nadie la ha visto"}
            </p>
          ) : (
            <p className="mt-1 text-sm text-zinc-400">Ahora mismo no sale ninguno.</p>
          )}
        </Panel>
      </div>

      {/* Varios días a la vez */}
      <Panel pad="p-4 sm:p-5" className="mt-6">
        <h2 className="text-[15px] font-bold text-ink">Varios días a la vez</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input list="ldd-clubs" value={multiClub} onChange={(e) => setMultiClub(e.target.value)} placeholder="Local" aria-label="Local para varios días" className={INPUT} />
          <input value={multiTagline} onChange={(e) => setMultiTagline(e.target.value.slice(0, 90))} placeholder="Frase (opcional)" aria-label="Frase para varios días" className={INPUT} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            { label: "Viernes", dows: [5] },
            { label: "Sábados", dows: [6] },
            { label: "Viernes y sábados", dows: [5, 6] },
            { label: "Todos", dows: null },
          ].map((b) => (
            <button key={b.label} type="button" onClick={() => pickWeekdays(b.dows)} className={BTN_GHOST_SM}>
              {b.label}
            </button>
          ))}
          {picked.size > 0 && (
            <button type="button" onClick={() => setPicked(new Set())} className={BTN_GHOST_SM}>
              Ninguno
            </button>
          )}
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center" role="group" aria-label="Días">
          {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
            <span key={d} className="pb-1 text-[11px] font-semibold text-zinc-500">
              {d}
            </span>
          ))}
          {calendar.map((day, i) => {
            if (!day) return <span key={`e${i}`} />
            const r = rowOf(day)
            const on = picked.has(day)
            const name = r ? clubById.get(r.club_id)?.name : null
            return (
              <button
                key={day}
                type="button"
                onClick={() => togglePick(day)}
                aria-pressed={on}
                title={name ? `${fmtDay(day)}: ${name}` : `${fmtDay(day)}: libre`}
                className={`relative flex h-12 flex-col items-center justify-center rounded-xl text-sm font-semibold tabular-nums transition ${
                  on ? "bg-[#f5c542] text-night" : r ? "bg-white/[0.08] text-zinc-300" : "bg-white/[0.03] text-ink ring-1 ring-inset ring-white/10 hover:bg-white/[0.08]"
                }`}
              >
                {Number(day.slice(8))}
                {day.endsWith("-01") && !r && (
                  <span className={`text-[10px] font-medium leading-none ${on ? "text-night" : "text-zinc-500"}`}>
                    {new Date(`${day}T12:00:00`).toLocaleDateString("es-ES", { month: "short" })}
                  </span>
                )}
                {r && <span aria-hidden="true" className={`mt-0.5 h-1 w-1 rounded-full ${on ? "bg-night" : "bg-[#f5c542]"}`} />}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-zinc-500">Los días con punto ya tienen local. Si los eliges, se cambian (te lo pregunta antes).</p>
        <button type="button" onClick={saveMany} disabled={saving || picked.size === 0} className={`${BTN_PRIMARY} mt-4`}>
          {picked.size === 0 ? "Elige días" : `Poner en ${picked.size} ${picked.size === 1 ? "día" : "días"}`}
        </button>
      </Panel>

      <div className="mt-8 flex items-center gap-3">
        <h2 className="text-[15px] font-bold text-ink">Día a día · próximas {DAYS_AHEAD / 7} semanas</h2>
        <StatusPill tone="amber">Patrocinado</StatusPill>
      </div>
      <ul className="mt-3 space-y-2">{upcoming.map((d) => dayRow(d, false))}</ul>

      <button type="button" onClick={() => setShowPast((v) => !v)} className={`${BTN_GHOST_SM} mt-8`}>
        {showPast ? "Ocultar los días pasados" : `Ver los últimos ${DAYS_BACK} días`}
      </button>
      {showPast && <ul className="mt-3 space-y-2">{past.map((d) => dayRow(d, true))}</ul>}
    </AdminShell>
  )
}
