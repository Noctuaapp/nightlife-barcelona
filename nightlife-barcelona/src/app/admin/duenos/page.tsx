"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import AdminShell from "../../../components/admin/AdminShell"
import { Panel, StatusPill } from "../../../components/admin/ui"
import { supabase } from "../../../lib/supabase"
import { isAdminEmail } from "../../../lib/admin"
import { cityPath } from "../../../lib/cities"

// Dueños vinculados (04/12/2026, supabase/155_duenos_y_app_instalada.sql). «Ver en admin qué clubs tienen ya su dueño
// vinculado y si lo van editando.» Una fila por club con dueño: su correo, cuándo entró por última vez y qué ha hecho
// (cambios en lo suyo, historias, «tranquilo / animado / lleno», mensajes). Solo lo ves tú.

type Row = {
  club_id: number
  club_name: string
  slug: string | null
  city: string | null
  hidden: boolean
  owner_user_id: string
  owner_email: string | null
  owner_last_sign_in: string | null
  linked_at: string | null
  last_edit_at: string | null
  edits_30d: number
  last_story_at: string | null
  stories_30d: number
  live_status_at: string | null
  last_message_at: string | null
}

type Level = "active" | "some" | "idle" | "never"
type Filter = "all" | Level

const DAY = 86400000

function ago(iso: string | null): string {
  if (!iso) return "nunca"
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / DAY)
  if (d <= 0) return "hoy"
  if (d === 1) return "ayer"
  if (d < 30) return `hace ${d} días`
  const m = Math.round(d / 30)
  return m <= 1 ? "hace un mes" : `hace ${m} meses`
}

function lastActivity(r: Row): number | null {
  const times = [r.last_edit_at, r.last_story_at, r.live_status_at, r.last_message_at].filter(Boolean).map((x) => new Date(x as string).getTime())
  return times.length ? Math.max(...times) : null
}

function levelOf(r: Row): Level {
  const last = lastActivity(r)
  if (last === null) return "never"
  const days = (Date.now() - last) / DAY
  if (days <= 7) return "active"
  if (days <= 30) return "some"
  return "idle"
}

const LEVEL: Record<Level, { label: string; tone: "green" | "amber" | "red" | "neutral" }> = {
  active: { label: "Activo esta semana", tone: "green" },
  some: { label: "Algo este mes", tone: "amber" },
  idle: { label: "Parado más de un mes", tone: "red" },
  never: { label: "Nunca ha hecho nada", tone: "neutral" },
}

export default function AdminOwnersPage() {
  const [checking, setChecking] = useState(true)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>("all")

  useEffect(() => {
    const init = async () => {
      const { data } = await supabase.auth.getSession()
      if (!isAdminEmail(data.session?.user.email)) {
        window.location.href = "/"
        return
      }
      setChecking(false)
      const res = await supabase.rpc("admin_owner_activity")
      if (res.error) {
        setError(/admin_owner_activity|function|does not exist|schema cache/i.test(res.error.message) ? "missing" : res.error.message)
        setRows([])
        return
      }
      setRows((res.data || []) as Row[])
    }
    init()
  }, [])

  const sorted = useMemo(() => {
    const order: Record<Level, number> = { active: 0, some: 1, idle: 2, never: 3 }
    return [...(rows || [])].sort((a, b) => order[levelOf(a)] - order[levelOf(b)] || (lastActivity(b) ?? 0) - (lastActivity(a) ?? 0) || a.club_name.localeCompare(b.club_name, "es"))
  }, [rows])

  const counts = useMemo(() => {
    const c: Record<Level, number> = { active: 0, some: 0, idle: 0, never: 0 }
    for (const r of rows || []) c[levelOf(r)]++
    return c
  }, [rows])

  if (checking) {
    return (
      <AdminShell title="Dueños vinculados">
        <p className="text-sm text-zinc-400">Comprobando acceso…</p>
      </AdminShell>
    )
  }

  const shown = sorted.filter((r) => filter === "all" || levelOf(r) === filter)
  const chips: { key: Filter; label: string; n: number }[] = [
    { key: "all", label: "Todos", n: rows?.length || 0 },
    { key: "active", label: "Activos", n: counts.active },
    { key: "some", label: "Algo este mes", n: counts.some },
    { key: "idle", label: "Parados", n: counts.idle },
    { key: "never", label: "Sin estrenar", n: counts.never },
  ]

  return (
    <AdminShell
      title="Dueños vinculados"
      subtitle="Qué clubs tienen su dueño vinculado y si lo usan: cambios en su ficha y su programación, historias, el estado de esta noche y mensajes. Solo lo ves tú."
    >
      {error === "missing" && (
        <p className="mb-6 rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">Falta ejecutar supabase/155_duenos_y_app_instalada.sql en Supabase.</p>
      )}
      {error && error !== "missing" && <p className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">No se ha podido cargar: {error}</p>}

      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setFilter(c.key)}
            aria-pressed={filter === c.key}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${filter === c.key ? "border-white bg-white text-night" : "border-white/15 text-zinc-200 hover:bg-white/5"}`}
          >
            {c.label} · {c.n}
          </button>
        ))}
      </div>

      {rows === null ? (
        <p className="mt-6 text-sm text-zinc-400">Cargando…</p>
      ) : rows.length === 0 && !error ? (
        <Panel pad="p-5" className="mt-6">
          <p className="text-sm text-zinc-300">Todavía no hay ningún club con dueño vinculado. Se vincula desde Admin › Clubs, en la ficha del club.</p>
        </Panel>
      ) : (
        <ul className="mt-6 grid gap-3 lg:grid-cols-2">
          {shown.map((r) => {
            const lv = LEVEL[levelOf(r)]
            const facts: { label: string; value: string }[] = [
              { label: "Último acceso", value: ago(r.owner_last_sign_in) },
              { label: "Vinculado", value: r.linked_at ? new Date(r.linked_at).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : "antes del 25/10" },
              { label: "Cambios (30 días)", value: r.edits_30d ? `${r.edits_30d} · último ${ago(r.last_edit_at)}` : r.last_edit_at ? `0 · último ${ago(r.last_edit_at)}` : "ninguno" },
              { label: "Historias (30 días)", value: r.stories_30d ? `${r.stories_30d} · última ${ago(r.last_story_at)}` : "ninguna" },
              { label: "Estado de la noche", value: r.live_status_at ? `marcado ${ago(r.live_status_at)}` : "nunca" },
              { label: "Te ha escrito", value: r.last_message_at ? ago(r.last_message_at) : "nunca" },
            ]
            return (
              <li key={r.club_id}>
                <Panel pad="p-4 sm:p-5" className="h-full">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-ink">
                        {r.slug ? (
                          <Link href={cityPath(`/clubs/${r.slug}`, (r.city || "").toLowerCase() === "madrid" ? "madrid" : "barcelona")} className="hover:underline">
                            {r.club_name}
                          </Link>
                        ) : (
                          r.club_name
                        )}
                        {r.hidden && <span className="ml-2 text-xs font-semibold text-zinc-500">oculto</span>}
                      </p>
                      <p className="mt-0.5 truncate text-sm text-zinc-400">{r.owner_email || "cuenta borrada"}</p>
                    </div>
                    <StatusPill tone={lv.tone}>{lv.label}</StatusPill>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    {facts.map((f) => (
                      <div key={f.label} className="min-w-0">
                        <dt className="text-xs text-zinc-500">{f.label}</dt>
                        <dd className="mt-0.5 truncate text-zinc-200">{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                </Panel>
              </li>
            )
          })}
        </ul>
      )}
    </AdminShell>
  )
}
