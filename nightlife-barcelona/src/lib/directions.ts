import { CITIES, cityOfClub } from "./cities"
import { addressNamesCity, hasStreetNumber, searchableAddress } from "./geocodeAddress"

// «Cómo llegar» (14/12/2026): la ruta va a la dirección que pone la ficha, no al punto guardado. Ese punto vino muchas
// veces de Google al importar el local y no siempre cae en la puerta; la dirección es la que escribe el local (o Noctua) y
// la que de verdad hay que seguir. Sin número de portal («Port Olímpic»), la dirección es demasiado vaga y se usa el punto.

type Place = {
  address?: string | null
  city?: string | null
  name?: string | null
  latitude?: number | string | null
  longitude?: number | string | null
}

const BASE = "https://www.google.com/maps/dir/?api=1"

// «cityUnknown»: para los eventos, que no guardan ciudad (un festival puede ser en Badalona o en Montmeló). Su dirección solo
// se usa si ya dice la ciudad; si no, se va al punto, que el admin pone a mano.
export function directionsUrl(
  place: Place,
  opts: { walking?: boolean; from?: { lat: number; lng: number } | null; cityUnknown?: boolean } = {},
): string | null {
  const extra = `${opts.from ? `&origin=${opts.from.lat},${opts.from.lng}` : ""}${opts.walking ? "&travelmode=walking" : ""}`
  const address = (place.address || "").trim()
  const city = (place.city || "").trim() || CITIES[cityOfClub(place)].name
  if (address && hasStreetNumber(address) && (!opts.cityUnknown || addressNamesCity(address))) {
    return `${BASE}&destination=${encodeURIComponent(searchableAddress(address, city))}${extra}`
  }
  const lat = Number(place.latitude)
  const lng = Number(place.longitude)
  if (lat && lng) return `${BASE}&destination=${lat},${lng}${extra}`
  if (address) {
    const where = opts.cityUnknown ? address : searchableAddress(address, city)
    return `${BASE}&destination=${encodeURIComponent(`${place.name ? `${place.name}, ` : ""}${where}`)}${extra}`
  }
  return null
}
