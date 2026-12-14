// Guardar sin pisar a nadie (14/12/2026). Antes, al guardar una ficha (admin, «Mi club», «Mi festival») se mandaban TODOS los
// campos del formulario tal como estaban al abrirlo. Si mientras tanto otra persona (Salvador, el dueño, tú en otra pestaña)
// había cambiado algo, se perdía sin que nadie se diera cuenta. Ahora:
//   1. Solo se mandan los campos que has cambiado tú (lo que cambió otro en los demás campos se queda).
//   2. Antes de guardar se mira la ficha como está ahora en la base de datos: si alguien ha cambiado uno de TUS mismos campos
//      desde que la abriste, se avisa antes de guardar encima.
// «base» es la ficha tal como estaba al abrir el formulario, pasada por la misma función que construye lo que se guarda.

export type Payload = Record<string, unknown>

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Campos que el formulario cambia respecto a como estaba la ficha al abrirlo. */
export function changedKeys(base: Payload, next: Payload): string[] {
  return Object.keys(next).filter((k) => !same(base[k], next[k]))
}

/** De los campos que cambias, los que otra persona ha cambiado en la base de datos mientras editabas. */
export function conflictKeys(base: Payload, current: Payload, keys: string[]): string[] {
  return keys.filter((k) => !same(base[k], current[k]))
}

export function pickKeys(obj: Payload, keys: string[]): Payload {
  return Object.fromEntries(keys.map((k) => [k, obj[k]]))
}

// Nombres para el aviso del admin.
const LABELS: Record<string, string> = {
  name: "nombre", title: "título", address: "dirección", neighborhood: "barrio", hours: "horario", open_days: "días que abre",
  price: "precio", music: "música", image: "foto de portada", gallery: "fotos", description: "descripción", phone: "teléfono",
  latitude: "ubicación", longitude: "ubicación", venue_type: "tipo de local", hidden: "visible/oculto", dress_code: "código de vestimenta",
  date: "fecha", date_end: "fecha de fin", start_time: "hora de inicio", end_time: "hora de fin", ticket_url: "enlace de entradas",
  artist: "artista", club_name: "local", price_tiers: "precios por tipo", discount_info: "descuentos", free_entry_info: "entrada gratis",
}

export function conflictLabel(keys: string[]): string {
  return Array.from(new Set(keys.map((k) => LABELS[k] || k))).join(", ")
}
