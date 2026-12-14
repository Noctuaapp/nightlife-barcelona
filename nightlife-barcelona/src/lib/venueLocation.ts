import { supabase } from "./supabase"

// Cliente de /api/venue-location: tras guardar una ficha con la dirección cambiada, el punto del mapa se mueve a esa dirección.
export type VenueLocationResult =
  | { moved: true; meters: number | null; lat: number; lng: number }
  | { moved: false; reason: "no_number" | "not_found" | "imprecise" | "same"; meters?: number }

export async function followAddress(kind: "club" | "event", id: number): Promise<VenueLocationResult | null> {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return null
    const res = await fetch("/api/venue-location", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ kind, id }),
    })
    if (!res.ok) return null
    return (await res.json()) as VenueLocationResult
  } catch {
    return null
  }
}

/** ¿Ha cambiado la dirección? (sin contar espacios ni mayúsculas) */
export function addressChanged(before: string | null | undefined, after: string | null | undefined): boolean {
  const norm = (s: string | null | undefined) => String(s || "").trim().replace(/\s+/g, " ").toLowerCase()
  return norm(before) !== norm(after)
}
