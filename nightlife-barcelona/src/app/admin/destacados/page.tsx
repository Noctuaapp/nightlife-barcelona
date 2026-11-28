"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import AdminShell from "../../../components/admin/AdminShell"
import { supabase } from "../../../lib/supabase"
import { isAdminEmail } from "../../../lib/admin"
import { touchCache } from "../../../lib/touchCache"
import { nightDate } from "../../../lib/picks"
import { toast } from "../../../components/ui/Toast"
import { selectAllPages } from "../../../lib/fetchAll"
import { useAdminCity } from "../../../components/admin/AdminCity"
import { rowsOfCity } from "../../../lib/adminCity"
import { ZONES, zoneOf } from "../../../lib/zones"

// Destacados de pago (29/11/2026, supabase/147_destacados.sql y lib/featured.ts). Pones un local, el nivel («Destacado» o
// «Muy destacado», que además sale el primero en la portada), dónde (toda la web, una zona o un barrio) y cuánto tiempo:
// esta noche, el fin de semana, una semana, un mes, cada semana ciertos días o unas fechas. Se acaba solo: no hay que
// acordarse de quitarlo. La nota es para ti (qué ha pagado…): no la ve nadie más.

type Level = "destacado" | "top"
type Scope = "ciudad" | "zona" | "barrio"
type Preset = "tonight" | "weekend" | "week" | "month" | "weekly" | "custom"
type Place = { city: string | null; latitude: number | null; longitude: number | null }
type ClubOption = { id: number; name: string; neighborhood: string | null; address?: string | null } & Place
type Row = {
  id: number
  club_id: number
  level: Level
  scope: Scope
  scope_value: string | null
  starts_on: string
  ends_on: string | null
  weekdays: number[] | null
  note: string | null
  club: ({ name: string } & Place) | null
}

const DAY_SHORT = ["D", "L", "M", "X", "J", "V", "S"]
const DAY_NAME = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

const optionLabel = (c: ClubOption) => (c.neighborhood ? `${c.name} · ${c.neighborhood}` : c.name)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (day: string, n: number) => iso(new Date(new Date(`${day}T12:00:00Z`).getTime() + n * 86400000))
const dowOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay()
const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })

function presetRange(preset: Preset, today: string): { start: string; end: string | null } {
  const dow = dowOf(today)
  if (preset === "tonight") return { start: today, end: today }
  if (preset === "weekend") {
    // Noches de viernes y sábado: las de esta semana si aún no han pasado.
    if (dow === 5) return { start: today, end: addDays(today, 1) }
    if (dow === 6) return { start: today, end: today }
    const toFriday = (5 - dow + 7) % 7
    return { start: addDays(today, toFriday), end: addDays(today, toFriday + 1) }
  }
  if (preset === "week") return { start: today, end: addDays(today, 6) }
  if (preset === "month") {
    const d = new Date(`${today}T12:00:00Z`)
    const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 12))
    return { start: today, end: addDays(iso(next), -1) }
  }
  return { start: today, end: null }
}

// Noches que le quedan (contando esta), respetando los días de la semana. null = sin fin.
function nightsLeft(r: Pick<Row, "starts_on" | "ends_on" | "weekdays">, today: string): number | null {
  if (!r.ends_on) return null
  let n = 0
  for (let d = r.starts_on > today ? r.starts_on : today; d <= r.ends_on; d = addDays(d, 1)) {
    if (!r.weekdays || r.weekdays.includes(dowOf(d))) n++
    if (n > 400) break
  }
  return n
}

function activeTonight(r: Row, today: string) {
  return r.starts_on <= today && (!r.ends_on || r.ends_on >= today) && (!r.weekdays || r.weekdays.includes(dowOf(today)))
}

function daysText(w: number[] | null) {
  if (!w || w.length === 7) return "todas las noches"
  const sorted = WEEK_ORDER.filter((d) => w.includes(d))
  if (sorted.length === 1) return `cada ${DAY_NAME[sorted[0]]}`
  return `cada ${sorted.slice(0, -1).map((d) => DAY_NAME[d]).join(", ")} y ${DAY_NAME[sorted[sorted.length - 1]]}`
}

function whenText(r: Row, today: string) {
  const days = r.weekdays ? `${daysText(r.weekdays)}, ` : ""
  const range = r.ends_on
    ? r.starts_on === r.ends_on
      ? `noche del ${fmtDay(r.starts_on)}`
      : `del ${fmtDay(r.starts_on)} al ${fmtDay(r.ends_on)}`
    : `desde el ${fmtDay(r.starts_on)}, sin fin`
  let tail = ""
  if (r.starts_on > today) tail = ` · empieza el ${fmtDay(r.starts_on)}`
  else if (r.ends_on && r.ends_on >= today) {
    const left = nightsLeft(r, today)
    tail = left === 1 ? " · última noche" : ` · quedan ${left} noches`
  } else if (r.ends_on && r.ends_on < today) tail = " · terminado"
  return days + range + tail
}

function whereText(r: Pick<Row, "scope" | "scope_value">) {
  if (r.scope === "zona") return `Solo en la zona ${r.scope_value}`
  if (r.scope === "barrio") return `Solo en el barrio ${r.scope_value}`
  return "En toda la web"
}

export default function AdminFeaturedPage() {
  const [checking, setChecking] = useState(true)
  const [city] = useAdminCity()
  const [allClubs, setClubs] = useState<ClubOption[]>([])
  const clubs = useMemo(() => rowsOfCity(allClubs, city), [allClubs, city])
  const [rows, setRows] = useState<Row[]>([])
  const [tableMissing, setTableMissing] = useState(false)
  const [saving, setSaving] = useState(false)

  const today = nightDate()
  const [clubText, setClubText] = useState("")
  const [level, setLevel] = useState<Level>("destacado")
  const [scope, setScope] = useState<Scope>("ciudad")
  const [scopeValue, setScopeValue] = useState("")
  const [preset, setPreset] = useState<Preset>("week")
  const [start, setStart] = useState(today)
  const [end, setEnd] = useState(addDays(today, 6))
  const [noEnd, setNoEnd] = useState(true)
  const [weekdays, setWeekdays] = useState<number[]>([5, 6])
  const [note, setNote] = useState("")

  const byLabel = useMemo(() => new Map(clubs.map((c) => [optionLabel(c).toLowerCase(), c])), [clubs])
  const zones = useMemo(() => {
    const present = new Set(clubs.map((c) => zoneOf(c)))
    return ZONES.filter((z) => present.has(z) && z !== "Barcelona")
  }, [clubs])
  const barrios = useMemo(
    () => Array.from(new Set(clubs.map((c) => (c.neighborhood || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, "es")),
    [clubs]
  )

  useEffect(() => {
    const init = async () => {
      const { data } = await supabase.auth.getSession()
      if (!isAdminEmail(data.session?.user.email)) {
        window.location.href = "/"
        return
      }
      const res = await selectAllPages((from, to) =>
        supabase.from("clubs").select("id, name, neighborhood, address, city, latitude, longitude").eq("hidden", false).order("name").order("id").range(from, to)
      )
      setClubs((res.data || []) as unknown as ClubOption[])
      setChecking(false)
    }
    init()
  }, [])

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("club_features")
      .select("id, club_id, level, scope, scope_value, starts_on, ends_on, weekdays, note, club:clubs(name, city, latitude, longitude)")
      .or(`ends_on.is.null,ends_on.gte.${addDays(nightDate(), -30)}`)
      .order("starts_on", { ascending: false })
    if (error) {
      setTableMissing(true)
      return
    }
    setTableMissing(false)
    setRows((data || []) as unknown as Row[])
  }, [])

  useEffect(() => {
    if (!checking) load()
  }, [checking, load])

  // Al elegir un plazo, se rellenan las fechas.
  const pickPreset = (p: Preset) => {
    setPreset(p)
    if (p === "custom") {
      setNoEnd(false)
      return
    }
    const r = presetRange(p, today)
    setStart(r.start)
    if (p === "weekly") {
      setNoEnd(true)
      return
    }
    setEnd(r.end || r.start)
    setNoEnd(false)
  }

  const cityRows = useMemo(() => rows.filter((r) => (r.club ? rowsOfCity([r.club], city).length > 0 : city === "barcelona")), [rows, city])
  const now = cityRows.filter((r) => activeTonight(r, today))
  const upcoming = cityRows.filter((r) => !activeTonight(r, today) && (!r.ends_on || r.ends_on >= today))
  const finished = cityRows.filter((r) => r.ends_on && r.ends_on < today)

  const save = async () => {
    const text = clubText.trim().toLowerCase()
    const club = byLabel.get(text) || clubs.find((c) => c.name.toLowerCase() === text)
    if (!club) return toast("Elige un local de la lista", 4000)
    if (scope !== "ciudad" && !scopeValue) return toast(scope === "zona" ? "Elige la zona" : "Elige el barrio", 4000)
    if (preset === "weekly" && weekdays.length === 0) return toast("Elige al menos un día de la semana", 4000)
    const ends = noEnd ? null : end
    if (ends && ends < start) return toast("La fecha de fin es anterior a la de inicio", 4000)
    setSaving(true)
    const { error } = await supabase.from("club_features").insert({
      club_id: club.id,
      level,
      scope,
      scope_value: scope === "ciudad" ? null : scopeValue,
      starts_on: start,
      ends_on: ends,
      weekdays: preset === "weekly" && weekdays.length < 7 ? weekdays : null,
      note: note.trim() || null,
    })
    setSaving(false)
    if (error) return toast("No se pudo guardar: " + error.message, 5000)
    toast(`${club.name}: ${level === "top" ? "muy destacado" : "destacado"} guardado`)
    setClubText("")
    setNote("")
    touchCache(["/", "/clubs"])
    load()
  }

  const finishNow = async (r: Row) => {
    // Si ya ha empezado, termina ayer (esta noche ya no sale); si aún no, se borra.
    const yesterday = addDays(today, -1)
    const { error } =
      r.starts_on > yesterday
        ? await supabase.from("club_features").delete().eq("id", r.id)
        : await supabase.from("club_features").update({ ends_on: yesterday }).eq("id", r.id)
    if (error) return toast("No se pudo quitar: " + error.message, 5000)
    toast("Quitado: ya no sale como destacado")
    touchCache(["/", "/clubs"])
    load()
  }

  const remove = async (r: Row) => {
    if (!window.confirm(`¿Borrar del todo este destacado de ${r.club?.name || "este local"}?`)) return
    const { error } = await supabase.from("club_features").delete().eq("id", r.id)
    if (error) return toast("No se pudo borrar: " + error.message, 5000)
    load()
  }

  if (checking) {
    return (
      <AdminShell title="Destacados">
        <p className="text-sm text-zinc-400">Comprobando acceso…</p>
      </AdminShell>
    )
  }

  const input = "w-full rounded-xl border border-white/10 bg-night/70 px-3 py-2.5 text-sm text-white outline-none focus:border-brand/60"
  const seg = (on: boolean) =>
    `rounded-lg px-3.5 py-2 text-sm font-bold transition ${on ? "bg-brand/25 text-white ring-1 ring-inset ring-brand/50" : "text-zinc-300 hover:bg-white/5"}`

  const card = (r: Row, faded = false) => (
    <div key={r.id} className={`rounded-card border bg-surface p-4 ${r.level === "top" ? "border-[#f5b83d]/50" : "border-white/10"} ${faded ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-white">{r.club?.name || "Local borrado"}</p>
          <p className="mt-0.5 text-xs font-semibold">
            <span className={r.level === "top" ? "text-[#f5c542]" : "text-brand-soft"}>{r.level === "top" ? "Muy destacado" : "Destacado"}</span>
            <span className="text-zinc-400"> · {whereText(r)}</span>
          </p>
          <p className="mt-1 text-xs text-zinc-300">{whenText(r, today)}</p>
          {r.note && <p className="mt-1 text-xs text-zinc-500">{r.note}</p>}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          {!faded && (
            <button type="button" onClick={() => finishNow(r)} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/5">
              Quitar ya
            </button>
          )}
          <button type="button" onClick={() => remove(r)} className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/10">
            Borrar
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <AdminShell
      title="Destacados"
      subtitle="Locales que pagan por salir los primeros. «Destacado»: primeros en /clubs y en las páginas de zona y barrio. «Muy destacado»: además, los primeros del carrusel de la portada. Llevan la etiqueta «Destacado» y se acaban solos."
    >
      {tableMissing && (
        <p className="mb-6 rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">Falta ejecutar supabase/147_destacados.sql en Supabase.</p>
      )}

      <div className="rounded-card border border-white/10 bg-surface p-5">
        <datalist id="featured-clubs">
          {clubs.map((c) => (
            <option key={c.id} value={optionLabel(c)} />
          ))}
        </datalist>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Local</span>
            <input list="featured-clubs" value={clubText} onChange={(e) => setClubText(e.target.value)} placeholder="Escribe y elige un local" className={input} />
          </label>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Nivel</span>
            <div className="flex flex-wrap rounded-xl border border-white/10 p-1">
              <button type="button" onClick={() => setLevel("destacado")} className={seg(level === "destacado")}>
                Destacado
              </button>
              <button type="button" onClick={() => setLevel("top")} className={seg(level === "top")}>
                Muy destacado
              </button>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Dónde</span>
            <div className="flex flex-wrap rounded-xl border border-white/10 p-1">
              {(
                [
                  ["ciudad", "Toda la web"],
                  ["zona", "Una zona"],
                  ["barrio", "Un barrio"],
                ] as [Scope, string][]
              ).map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setScope(s)
                    setScopeValue("")
                  }}
                  className={seg(scope === s)}
                >
                  {label}
                </button>
              ))}
            </div>
            {scope !== "ciudad" && (
              <select value={scopeValue} onChange={(e) => setScopeValue(e.target.value)} className={`${input} mt-2`}>
                <option value="">{scope === "zona" ? "Elige la zona" : "Elige el barrio"}</option>
                {(scope === "zona" ? zones : barrios).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            )}
          </div>

          <label className="block text-sm">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Nota para ti (opcional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} placeholder="Ej.: pagado 59 € por transferencia" className={input} />
          </label>
        </div>

        <div className="mt-6">
          <span className="mb-1.5 block text-xs font-semibold text-zinc-400">Cuánto tiempo</span>
          <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 p-1">
            {(
              [
                ["tonight", "Esta noche"],
                ["weekend", "Fin de semana"],
                ["week", "1 semana"],
                ["month", "1 mes"],
                ["weekly", "Cada semana"],
                ["custom", "Fechas a mano"],
              ] as [Preset, string][]
            ).map(([p, label]) => (
              <button key={p} type="button" onClick={() => pickPreset(p)} className={seg(preset === p)}>
                {label}
              </button>
            ))}
          </div>

          {preset === "weekly" && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-zinc-400">Qué noches:</span>
              {WEEK_ORDER.map((d) => {
                const on = weekdays.includes(d)
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={DAY_NAME[d]}
                    onClick={() => setWeekdays((w) => (on ? w.filter((x) => x !== d) : [...w, d]))}
                    className={`h-9 w-9 rounded-full text-sm font-bold transition ${on ? "bg-white text-night" : "border border-white/15 text-zinc-300 hover:bg-white/5"}`}
                  >
                    {DAY_SHORT[d]}
                  </button>
                )
              })}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="mb-1 block text-xs text-zinc-400">Desde la noche del</span>
              <input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} className={input} />
            </label>
            {!noEnd && (
              <label className="text-sm">
                <span className="mb-1 block text-xs text-zinc-400">Hasta la noche del</span>
                <input type="date" value={end} min={start} onChange={(e) => e.target.value && setEnd(e.target.value)} className={input} />
              </label>
            )}
            {(preset === "weekly" || preset === "custom") && (
              <label className="flex items-center gap-2 pb-2.5 text-sm text-zinc-300">
                <input
                  type="checkbox"
                  checked={noEnd}
                  onChange={(e) => {
                    setNoEnd(e.target.checked)
                    if (!e.target.checked && end < start) setEnd(addDays(start, 27))
                  }}
                />
                Sin fecha de fin
              </label>
            )}
          </div>
          <p className="mt-2 text-sm font-semibold text-purple-200">
            {whenText({ id: 0, club_id: 0, level, scope, scope_value: scopeValue || null, starts_on: start, ends_on: noEnd ? null : end, weekdays: preset === "weekly" ? weekdays : null, note: null, club: null }, today).replace(/^./, (c) => c.toUpperCase())}
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={saving} className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-black transition hover:bg-zinc-200 disabled:opacity-50">
            {saving ? "Guardando…" : "Guardar destacado"}
          </button>
          <p className="text-xs text-zinc-500">«La noche» va hasta las 6:00: un sábado a las 3 de la mañana sigue siendo el sábado.</p>
        </div>
      </div>

      <h2 className="mb-3 mt-10 text-base font-black">Destacados esta noche ({now.length})</h2>
      {now.length === 0 ? <p className="text-sm text-zinc-400">Ninguno esta noche.</p> : <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{now.map((r) => card(r))}</div>}

      <h2 className="mb-3 mt-8 text-base font-black">Próximos y otros días ({upcoming.length})</h2>
      {upcoming.length === 0 ? (
        <p className="text-sm text-zinc-400">No hay ninguno programado.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{upcoming.map((r) => card(r))}</div>
      )}

      {finished.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 text-base font-black">Terminados (últimos 30 días)</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{finished.map((r) => card(r, true))}</div>
        </>
      )}
    </AdminShell>
  )
}
