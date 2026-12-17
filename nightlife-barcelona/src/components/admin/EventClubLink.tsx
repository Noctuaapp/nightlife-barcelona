"use client"

import { useMemo, useState } from "react"
import { Link2, X } from "lucide-react"
import { createSlug } from "../../lib/slug"

// Ficha del local de un evento (17/12/2026). Con el evento vinculado a un local de Noctua, la ficha del evento enlaza a la del
// local y el evento sale en «Próximas noches» de la ficha del local. Se vincula a mano: nada se etiqueta solo. Si lo escrito en
// «Sala o recinto» coincide con un local, se propone, pero hay que pulsar para vincularlo.
export type ClubOption = { id: number; name: string; slug: string | null }

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim()

export default function EventClubLink({
  clubId,
  venueName,
  clubs,
  onChange,
}: {
  clubId: string
  venueName: string
  clubs: ClubOption[]
  onChange: (id: string, club: ClubOption | null) => void
}) {
  const [query, setQuery] = useState("")
  const linked = clubId ? clubs.find((c) => String(c.id) === clubId) || null : null
  const suggestion = useMemo(() => {
    if (clubId || !venueName.trim()) return null
    const v = fold(venueName)
    const same = clubs.filter((c) => fold(c.name) === v)
    return same.length === 1 ? same[0] : null
  }, [clubId, venueName, clubs])
  const matches = useMemo(() => {
    const q = fold(query)
    if (q.length < 2) return []
    return clubs.filter((c) => fold(c.name).includes(q)).slice(0, 6)
  }, [query, clubs])

  if (clubId) {
    return (
      <div className="flex items-center gap-2 rounded-ctl border border-white/10 bg-white/5 px-3 py-2.5">
        <Link2 size={15} className="shrink-0 text-teal-300" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">
          {linked ? linked.name : `Local n.º ${clubId} (oculto o de otra ciudad)`}
        </span>
        {linked && (
          <a href={`/clubs/${linked.slug || createSlug(linked.name)}`} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-bold text-zinc-300 hover:text-white">
            Ver ficha
          </a>
        )}
        <button type="button" onClick={() => onChange("", null)} aria-label="Desvincular el local" className="shrink-0 rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
          <X size={15} />
        </button>
      </div>
    )
  }

  return (
    <div>
      {suggestion && (
        <button
          type="button"
          onClick={() => onChange(String(suggestion.id), suggestion)}
          className="mb-2 flex w-full items-center gap-2 rounded-ctl border border-teal-300/30 bg-teal-300/10 px-3 py-2.5 text-left text-sm text-teal-100 hover:bg-teal-300/15"
        >
          <Link2 size={15} className="shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">
            Vincular a la ficha de <strong>{suggestion.name}</strong>
          </span>
        </button>
      )}
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Busca el local para vincularlo" className="ui-input" />
      {matches.length > 0 && (
        <ul className="mt-1.5 overflow-hidden rounded-ctl border border-white/10">
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(String(c.id), c)
                  setQuery("")
                }}
                className="block w-full truncate px-3 py-2 text-left text-sm text-zinc-200 hover:bg-white/10"
              >
                {c.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim().length >= 2 && matches.length === 0 && <p className="mt-1.5 text-xs text-zinc-400">Ningún local con ese nombre.</p>}
    </div>
  )
}
