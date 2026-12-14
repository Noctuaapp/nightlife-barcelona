import { isInServiceArea } from "./coords"

// Dirección → coordenadas (14/12/2026), una sola función para todo el servidor: el botón «Buscar por la dirección» del admin,
// la ubicación que se pone sola al cambiar la dirección (admin y «Mi club») y la revisión de ubicaciones de Herramientas.
// OpenStreetMap (Nominatim): sus datos se pueden guardar (los de Google y Mapbox gratis no) y no gasta cuota de Google.
// Nominatim pide como mucho una petición por segundo y una cabecera User-Agent con contacto.

export type GeocodeHit = { lat: number; lng: number; label: string; precise: boolean }

const CITY_WORDS = /barcelona|madrid|hospitalet|badalona|sitges|lloret|blanes|salou|tarragona|girona|cerdanyola|sabadell|terrassa|castelldefels|catalu/i

/** ¿La dirección ya dice en qué ciudad está? */
export function addressNamesCity(address: string | null | undefined): boolean {
  return CITY_WORDS.test(String(address || ""))
}

/** La dirección tal como se busca: si no dice ciudad, se le añade la del local (o Barcelona). */
export function searchableAddress(address: string, city?: string | null): string {
  const a = address.trim()
  if (CITY_WORDS.test(a)) return a
  const c = (city || "").trim()
  return `${a}, ${c ? c[0].toUpperCase() + c.slice(1) : "Barcelona"}`
}

/** ¿La dirección lleva número de portal? Sin él, el punto es el centro de la calle y no se usa para mover el pin. */
export function hasStreetNumber(address: string | null | undefined): boolean {
  return /\d/.test(String(address || ""))
}

export async function geocodeAddress(address: string, city?: string | null): Promise<GeocodeHit | null> {
  const q = searchableAddress(address, city)
  if (q.length < 6) return null
  const url =
    "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=es&addressdetails=1" +
    // Preferencia (no límite) por Cataluña, salvo en Madrid.
    `${/madrid/i.test(q) ? "" : "&viewbox=0.15,42.95,3.35,40.0"}&q=${encodeURIComponent(q)}`
  const res = await fetch(url, {
    headers: { "User-Agent": "NoctuaApp/1.0 (info@noctuaapp.com)", "Accept-Language": "es" },
    cache: "no-store",
  })
  if (!res.ok) return null
  const json = await res.json()
  const hit = Array.isArray(json) ? json[0] : null
  if (!hit) return null
  const lat = Math.round(Number(hit.lat) * 1e6) / 1e6
  const lng = Math.round(Number(hit.lon) * 1e6) / 1e6
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isInServiceArea({ lat, lng })) return null
  // «precise»: Nominatim ha encontrado el número de portal, no solo la calle.
  const precise = !!(hit.address && hit.address.house_number)
  return { lat, lng, label: String(hit.display_name || ""), precise }
}

/** Metros entre dos puntos. */
export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000
  const rad = (x: number) => (x * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(h)))
}
