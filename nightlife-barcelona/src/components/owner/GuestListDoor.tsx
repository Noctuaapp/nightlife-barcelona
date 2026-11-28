"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { supabase } from "../../lib/supabase"

// La Lista Noctua en la puerta (28/11/2026, supabase/139_lista_noctua.sql). Para el personal del local y el admin:
// pensada para el móvil, con botones grandes. Se busca por nombre y se marca «Entró» o «No vino»; se puede deshacer.
// Se actualiza sola cada 30 segundos. Solo en español, como el resto de herramientas del local.
// Con el enlace del personal (?k=..., supabase/140) funciona sin cuenta; sin él, hace falta la cuenta del dueño o del admin.

type Entry = { id: number; name: string; party: number; status: "pending" | "in" | "no"; created_at: string; checked_at: string | null }
type Club = { id: number; name: string; slug: string }

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function fmtNight(day: string): string {
  try {
    const v = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`))
    return v.charAt(0).toUpperCase() + v.slice(1)
  } catch {
    return day
  }
}

export default function GuestListDoor({ slug, doorKey = null }: { slug: string; doorKey?: string | null }) {
  const [club, setClub] = useState<Club | null | undefined>(undefined)
  const [night, setNight] = useState<string | null>(null)
  const [tonight, setTonight] = useState<string | null>(null)
  const [entries, setEntries] = useState<Entry[]>([])
  const [denied, setDenied] = useState(false)
  const [query, setQuery] = useState("")
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    supabase
      .from("clubs")
      .select("id, name, slug")
      .eq("slug", slug)
      .maybeSingle()
      .then(({ data }) => setClub((data as Club | null) || null))
  }, [slug])

  const load = useCallback(async () => {
    if (!club) return
    const { data, error } = await supabase.rpc("guest_list_for_club", { p_club: club.id, p_night: night, p_key: doorKey })
    if (error) {
      setDenied(true)
      return
    }
    const v = data as { night: string; entries: Entry[] }
    if (!night) setTonight(v.night)
    if (!night) setNight(v.night)
    setEntries(v.entries || [])
  }, [club, night, doorKey])

  useEffect(() => {
    load()
    const id = setInterval(load, 30000)
    return () => clearInterval(id)
  }, [load])

  const mark = async (e: Entry, status: Entry["status"]) => {
    setBusyId(e.id)
    setEntries((list) => list.map((x) => (x.id === e.id ? { ...x, status } : x)))
    const { error } = await supabase.rpc("guest_list_mark", { p_entry: e.id, p_status: status, p_key: doorKey })
    setBusyId(null)
    if (error) load()
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? entries.filter((e) => e.name.toLowerCase().includes(q)) : entries
  }, [entries, query])

  const people = entries.reduce((s, e) => s + e.party, 0)
  const inside = entries.filter((e) => e.status === "in").reduce((s, e) => s + e.party, 0)

  if (club === null) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16 text-ink">
        <p className="text-lg font-semibold">No encontramos ese local.</p>
      </main>
    )
  }

  if (denied) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16 text-ink">
        <p className="text-lg font-semibold">Esta lista solo la ve el local.</p>
        <p className="mt-2 text-sm text-zinc-300">
          {doorKey
            ? "Este enlace ya no funciona: pide al local el enlace nuevo de la puerta."
            : `Abre el enlace de la puerta que te ha pasado el local, o entra con la cuenta vinculada a ${club?.name || "tu local"}.`}
        </p>
        <Link href={`/login?next=${encodeURIComponent(`/lista/${slug}`)}`} className="mt-5 inline-flex rounded-ctl bg-brand px-5 py-3 text-sm font-semibold text-white">
          Entrar
        </Link>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-night px-4 pb-20 pt-6 text-ink">
      <div className="mx-auto max-w-xl">
        <p className="text-xs font-bold text-brand-soft">Lista Noctua</p>
        <h1 className="mt-1 text-2xl font-bold">{club?.name || " "}</h1>

        {night && (
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={() => setNight(addDays(night, -1))} className="h-10 w-10 rounded-full bg-white/[0.07] text-lg font-bold ring-1 ring-white/15" aria-label="Noche anterior">
              ‹
            </button>
            <p className="flex-1 text-center text-sm font-semibold">
              {night === tonight ? `Esta noche · ${fmtNight(night).toLowerCase()}` : fmtNight(night)}
            </p>
            <button
              type="button"
              onClick={() => tonight && night < tonight && setNight(addDays(night, 1))}
              disabled={!tonight || night >= tonight}
              className="h-10 w-10 rounded-full bg-white/[0.07] text-lg font-bold ring-1 ring-white/15 disabled:opacity-30"
              aria-label="Noche siguiente"
            >
              ›
            </button>
          </div>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-surface p-3 ring-1 ring-white/10">
            <p className="text-2xl font-bold">{entries.length}</p>
            <p className="text-[11px] text-zinc-400">apuntados</p>
          </div>
          <div className="rounded-xl bg-surface p-3 ring-1 ring-white/10">
            <p className="text-2xl font-bold">{people}</p>
            <p className="text-[11px] text-zinc-400">personas</p>
          </div>
          <div className="rounded-xl bg-surface p-3 ring-1 ring-open/40">
            <p className="text-2xl font-bold text-open">{inside}</p>
            <p className="text-[11px] text-zinc-400">han entrado</p>
          </div>
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre"
          className="mt-4 w-full rounded-xl border border-white/10 bg-surface px-4 py-3 text-base text-white outline-none focus:border-brand/60"
        />

        {entries.length === 0 ? (
          <p className="mt-8 text-center text-sm text-zinc-400">Aún no se ha apuntado nadie a esta noche.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {shown.map((e) => (
              <li key={e.id} className={`rounded-xl p-3 ring-1 ${e.status === "in" ? "bg-open/[0.08] ring-open/40" : e.status === "no" ? "bg-surface opacity-60 ring-white/10" : "bg-surface ring-white/10"}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold">{e.name}</p>
                    <p className="text-xs text-zinc-400">
                      {e.party} {e.party === 1 ? "persona" : "personas"}
                      {e.status === "in" ? " · entró" : e.status === "no" ? " · no vino" : ""}
                    </p>
                  </div>
                  {e.status === "pending" ? (
                    <div className="flex shrink-0 gap-2">
                      <button type="button" disabled={busyId === e.id} onClick={() => mark(e, "no")} className="rounded-full px-3 py-2.5 text-xs font-bold text-zinc-300 ring-1 ring-white/15 disabled:opacity-50">
                        No vino
                      </button>
                      <button type="button" disabled={busyId === e.id} onClick={() => mark(e, "in")} className="rounded-full bg-open px-4 py-2.5 text-sm font-bold text-night disabled:opacity-50">
                        Entró
                      </button>
                    </div>
                  ) : (
                    <button type="button" disabled={busyId === e.id} onClick={() => mark(e, "pending")} className="shrink-0 rounded-full px-3 py-2 text-xs font-semibold text-zinc-300 ring-1 ring-white/15 disabled:opacity-50">
                      Deshacer
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-8 text-center text-xs text-zinc-500">
          Se actualiza sola cada 30 segundos. <Link href={`/clubs/${slug}`} className="underline">Ver la ficha</Link>
        </p>
      </div>
    </main>
  )
}
