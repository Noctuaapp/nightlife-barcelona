"use client"

import { useState } from "react"
import { Link2 } from "lucide-react"
import { supabase } from "../../lib/supabase"
import { fetchAllPages } from "../../lib/fetchAll"
import { addDaysYmd, nightDateMadrid } from "../../lib/homeEvents"
import { touchCache } from "../../lib/touchCache"
import { INTL_LANGS } from "../../lib/intl/lang"
import { createSlug } from "../../lib/slug"
import { toast } from "../ui/Toast"
import { BTN_GHOST, BTN_PRIMARY } from "./ui"

// «Eventos sin ficha de local» (17/12/2026). Busca los eventos de ayer en adelante que aún no están vinculados a ningún local y
// cuyo «Sala o recinto» se llama exactamente igual que un local visible de Noctua. Solo los propone: cada uno se vincula al pulsar
// «Vincular» (o todos a la vez con «Vincular todos», tras confirmarlo). Al vincularlo, el evento sale en la ficha del local y
// la ficha del evento enlaza a la del local.
type Suggestion = { eventId: number; title: string; date: string | null; slug: string | null; venue: string; clubId: number; clubName: string; clubSlug: string | null }

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim()

export default function EventClubSuggestions() {
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [rows, setRows] = useState<Suggestion[]>([])
  const [busy, setBusy] = useState(false)

  const search = async () => {
    setLoading(true)
    const since = addDaysYmd(nightDateMadrid(), -1)
    const [events, clubs] = await Promise.all([
      fetchAllPages((lo, hi) =>
        supabase
          .from("events")
          .select("id, title, slug, date, club_name")
          .is("club_id", null)
          .or(`date_end.gte.${since},date.gte.${since}`)
          .order("date", { ascending: true })
          .order("id")
          .range(lo, hi),
      ),
      fetchAllPages((lo, hi) => supabase.from("clubs").select("id, name, slug").eq("hidden", false).order("id").range(lo, hi)),
    ])
    const byName = new Map<string, { id: number; name: string; slug: string | null }[]>()
    for (const c of (clubs || []) as { id: number; name: string; slug: string | null }[]) {
      if (!c.name) continue
      const k = fold(c.name)
      byName.set(k, [...(byName.get(k) || []), c])
    }
    const found: Suggestion[] = []
    for (const e of (events || []) as { id: number; title: string; slug: string | null; date: string | null; club_name: string | null }[]) {
      const same = e.club_name ? byName.get(fold(e.club_name)) : undefined
      // Dos locales con el mismo nombre: no se propone ninguno (se vincula a mano desde el evento).
      if (same && same.length === 1) {
        found.push({ eventId: e.id, title: e.title, date: e.date, slug: e.slug, venue: e.club_name as string, clubId: same[0].id, clubName: same[0].name, clubSlug: same[0].slug || createSlug(same[0].name) })
      }
    }
    setRows(found)
    setSearched(true)
    setLoading(false)
  }

  const link = async (list: Suggestion[]) => {
    setBusy(true)
    const ok: number[] = []
    for (const r of list) {
      // Solo si sigue sin local: si alguien lo ha vinculado mientras tanto, no se toca.
      const { data, error } = await supabase.from("events").update({ club_id: r.clubId }).eq("id", r.eventId).is("club_id", null).select("id")
      if (!error && data && data.length > 0) ok.push(r.eventId)
    }
    const done = list.filter((r) => ok.includes(r.eventId))
    // Las fichas de esos locales (en todos los idiomas) y de esos eventos, de 20 en 20 (lo que acepta /api/revalidate).
    const paths = [
      ...Array.from(new Set(done.map((r) => r.clubSlug).filter((v): v is string => !!v))).flatMap((slug) => [`/clubs/${slug}`, ...INTL_LANGS.map((l) => `/${l}/clubs/${slug}`)]),
      ...done.filter((r) => r.slug).map((r) => `/event/${r.slug}`),
    ]
    for (let i = 0; i < paths.length; i += 20) touchCache(paths.slice(i, i + 20))
    setRows((prev) => prev.filter((r) => !ok.includes(r.eventId)))
    setBusy(false)
    toast(ok.length === list.length ? `Vinculados: ${ok.length}` : `Vinculados ${ok.length} de ${list.length}. Los demás ya tenían local o no se han podido guardar.`, 4000)
  }

  return (
    <section className="mb-9">
      <div className="mb-4 border-b border-white/10 pb-2.5">
        <h2 className="text-[15px] font-extrabold tracking-tight text-white">Eventos sin ficha de local</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-300/80">
          Eventos de hoy en adelante cuyo «Sala o recinto» se llama igual que un local de Noctua, pero aún no están vinculados. Al
          vincularlos, el evento sale en «Próximas noches» del local y la ficha del evento enlaza a la del local. No se vincula nada
          solo.
        </p>
      </div>
      <div className="ui-card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={BTN_PRIMARY} onClick={() => void search()} disabled={loading || busy}>
            <Link2 size={15} aria-hidden /> {loading ? "Buscando…" : "Buscar"}
          </button>
          {rows.length > 1 && (
            <button
              type="button"
              className={BTN_GHOST}
              disabled={busy}
              onClick={() => {
                if (window.confirm(`¿Vincular los ${rows.length} eventos de la lista a su local?`)) void link(rows)
              }}
            >
              Vincular todos ({rows.length})
            </button>
          )}
          {searched && !loading && rows.length === 0 && <p className="text-xs text-zinc-300/80">No hay eventos por vincular.</p>}
        </div>
        {rows.length > 0 && (
          <ul className="mt-4 divide-y divide-white/10">
            {rows.map((r) => (
              <li key={r.eventId} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{r.title}</p>
                  <p className="truncate text-xs text-zinc-300/80">
                    {r.date ? `${r.date.slice(8, 10)}/${r.date.slice(5, 7)}` : "Sin fecha"} · {r.venue} → ficha de {r.clubName}
                  </p>
                </div>
                <button type="button" className={BTN_GHOST} disabled={busy} onClick={() => void link([r])}>
                  Vincular
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
