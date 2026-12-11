import { useEffect, useState } from "react"
import { supabase } from "./supabase"

// Estado en directo que marca el dueño en «Mi club» (tranquilo / animado / lleno), 04/12/2026.
// «En edición de mi club el dueño puede poner si hay mucha cola… pero luego no se ve cuando buscas el bar»: la ficha y las
// listas son páginas en caché de 6 horas y el estado caduca a las 4, así que casi nunca llegaba a verse. Ahora se pide
// aparte, en el navegador, al abrir la lista o la ficha: una consulta pequeña con solo los locales que lo han marcado
// en las últimas 4 horas.

export const LIVE_STATUS_MAX_AGE_MS = 4 * 60 * 60 * 1000

export type LiveStatus = { live_status: string | null; live_status_updated_at: string | null }

let recent: { at: number; promise: Promise<Map<number, LiveStatus>> } | null = null

// Todos los locales con estado de las últimas 4 horas (se reutiliza 1 minuto, para no repetir la consulta en la misma visita).
export function fetchRecentLiveStatuses(): Promise<Map<number, LiveStatus>> {
  if (recent && Date.now() - recent.at < 60_000) return recent.promise
  const since = new Date(Date.now() - LIVE_STATUS_MAX_AGE_MS).toISOString()
  const promise = Promise.resolve(
    supabase.from("clubs").select("id, live_status, live_status_updated_at").gt("live_status_updated_at", since).not("live_status", "is", null).limit(500),
  ).then(({ data, error }) => {
    const out = new Map<number, LiveStatus>()
    if (error || !data) return out
    for (const r of data as (LiveStatus & { id: number })[]) out.set(Number(r.id), { live_status: r.live_status, live_status_updated_at: r.live_status_updated_at })
    return out
  })
  recent = { at: Date.now(), promise }
  return promise
}

// null mientras carga.
export function useRecentLiveStatuses(): Map<number, LiveStatus> | null {
  const [map, setMap] = useState<Map<number, LiveStatus> | null>(null)
  useEffect(() => {
    let cancelled = false
    fetchRecentLiveStatuses().then((m) => {
      if (!cancelled) setMap(m)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return map
}

// El estado al día de un local de la lista: solo el recién pedido. 11/12/2026: antes, mientras cargaba, se usaba el de la
// página; pero la página está en caché (horas o días) y el servidor la pintaba con su propia hora, así que podía salir un
// «Lleno» de hace días hasta que el navegador lo corregía (y React avisaba de que el HTML no coincidía).
const NO_LIVE: LiveStatus = { live_status: null, live_status_updated_at: null }
export function freshLiveStatus(map: Map<number, LiveStatus> | null, club: { id?: unknown }): LiveStatus {
  if (!map) return NO_LIVE
  return map.get(Number(club.id)) ?? NO_LIVE
}
