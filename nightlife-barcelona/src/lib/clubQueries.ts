import { supabase } from "./supabase"
import { selectAllPages } from "./fetchAll"
import { CITIES, cityOfClub, type CityKey } from "./cities"

// Las tablas no tienen tipos generados todavía: cada fila es un objeto libre.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DbRow = Record<string, any>

// Columnas que necesitan de verdad la portada y el listado de clubs. Antes ambas páginas pedían
// select("*") de todos los clubs, incluidas columnas pesadas que solo usa la ficha (galería de
// fotos, reseñas de Google, descripción larga, transporte...), y todo eso viajaba en el HTML de
// cada visita.
export const HOME_CLUB_FIELDS =
  "id, name, slug, image, neighborhood, city, address, music, price, rating, google_rating, trending, verified, hours, open_days, latitude, longitude, lgtbi_friendly, swinger_friendly, temporarily_closed, schedule_notices"

export const LIST_CLUB_FIELDS =
  "id, name, slug, image, neighborhood, city, address, music, price, hours, open_days, rating, google_rating, people, terrace, vip_tables, smoking_area, table_booking, dress_code, lgtbi_friendly, swinger_friendly, verified, has_foosball, discount_info, free_entry_info, live_status, live_status_updated_at, latitude, longitude, trending, queue, age_min, audience, venue_type, cigarette_machine, darts, karaoke, live_music, latin_music, dj, dance_floor, cloakroom, food, shisha, wheelchair_accessible, sports_tv, hot_shows, cocktails, games, temporarily_closed, schedule_notices, birthdays, private_events, venue_rental"

// Columnas de las listas que no existen en la base de datos. Se recuerdan mientras el servidor
// está vivo para no volver a pedirlas en cada visita.
const missingColumns = new Set<string>()

export function missingColumnFrom(message: string): string | null {
  // Mensaje de Postgres/PostgREST: 'column clubs.category does not exist'
  const m = message.match(/column\s+(?:\w+\.)?"?(\w+)"?\s+does not exist/i)
  return m ? m[1] : null
}

/** Ciudad que pide una consulta: una concreta o «all» (todas, para el sitemap). */
export type CityFilter = CityKey | "all"

/**
 * Los locales de una ciudad. La ciudad sale de cityOfClub (el texto de la ciudad y, si no basta, las coordenadas), así que la
 * lista necesita las columnas city, latitude y longitude (las de HOME_CLUB_FIELDS y LIST_CLUB_FIELDS las llevan). Barcelona
 * es todo lo que no es Madrid, como siempre: el área metropolitana va con ella.
 */
export function clubsOfCity<T extends { city?: string | null; latitude?: number | string | null; longitude?: number | string | null }>(
  rows: T[],
  city: CityFilter
): T[] {
  return city === "all" ? rows : rows.filter((r) => cityOfClub(r) === city)
}

// Si una columna de la lista no existe (por ejemplo, porque aún no se ha creado en Supabase), se
// quita de la lista y se repite la consulta, sin mostrar ningún error. Solo si aun así falla se
// piden todas las columnas, para que la página nunca salga vacía.
//
// Fase E (14/11/2026): ahora la consulta es de UNA ciudad (Barcelona por defecto, así que ninguna página de Barcelona cambia).
// Los locales de otra ciudad nunca se cuelan en la lista de Barcelona, aunque estén publicados. Una ciudad en prelaunch
// devuelve siempre vacío: aunque se publique algún local antes de tiempo, el público no lo ve hasta abrir la ciudad.
export async function fetchVisibleClubs(fields: string, city: CityFilter = "barcelona"): Promise<DbRow[]> {
  if (city !== "all" && CITIES[city].prelaunch) return []
  return clubsOfCity(await fetchAllVisibleClubs(fields), city)
}

// Memoria del servidor (05/12/2026). Supabase avisó de que el tráfico de salida del mes pasó del plan gratis (6,3 de 5 GB), y la
// consulta que más se repetía era esta: unas 3.300 veces al día desde Vercel, porque cada página que se genera (fichas en cinco
// idiomas, barrios, zonas, música, el sitemap...) pedía la lista entera de locales por su cuenta. Ahora el servidor la guarda
// un momento y la comparten las páginas que se generan a la vez:
//   · al publicar (next build), durante la compilación: miles de páginas con una sola consulta;
//   · con la web en marcha, 90 segundos: cuando Google rastrea muchas páginas seguidas, comparten la misma lista. Es tan poco
//     que un cambio en un local se ve igual que antes (y /api/revalidate la vacía al guardar desde el admin o «Mi club»).
// En el navegador no se guarda nada. Una lista vacía o un error no se guardan: la siguiente página vuelve a preguntar.
// Cada página recibe su propia copia de las filas, para que ninguna cambie lo que ven las demás.
const BUILDING = process.env.NEXT_PHASE === "phase-production-build"
const SERVER_MEMO_MS = BUILDING ? 30 * 60_000 : 90_000
const serverMemo = new Map<string, { at: number; rows: Promise<DbRow[]> }>()

/** Vacía la lista guardada en el servidor (la llama /api/revalidate al guardar un cambio). */
export function clearServerClubsMemo(): void {
  serverMemo.clear()
}

async function fetchAllVisibleClubs(fields: string): Promise<DbRow[]> {
  if (typeof window !== "undefined") return fetchAllVisibleClubsNow(fields)
  const hit = serverMemo.get(fields)
  if (hit && Date.now() - hit.at < SERVER_MEMO_MS) return (await hit.rows).map((r) => ({ ...r }))
  const rows = fetchAllVisibleClubsNow(fields)
  serverMemo.set(fields, { at: Date.now(), rows })
  try {
    const list = await rows
    if (list.length === 0) serverMemo.delete(fields)
    return list.map((r) => ({ ...r }))
  } catch (e) {
    serverMemo.delete(fields)
    throw e
  }
}

// Supabase devuelve como mucho 1.000 filas por consulta: con Madrid, entre las dos ciudades se pasa de ahí, así que se pide página a
// página (ordenado por id, para que las páginas no se pisen) hasta tenerlos todos.
async function fetchAllVisibleClubsNow(fields: string): Promise<DbRow[]> {
  let cols = fields.split(",").map((c) => c.trim()).filter((c) => c && !missingColumns.has(c))

  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await selectAllPages((from, to) => supabase.from("clubs").select(cols.join(", ")).eq("hidden", false).order("id").range(from, to))
    if (!res.error) return (res.data || []) as unknown as DbRow[]

    const missing = missingColumnFrom((res.error as { message?: string }).message || "")
    if (!missing || !cols.includes(missing)) break
    missingColumns.add(missing)
    cols = cols.filter((c) => c !== missing)
    if (process.env.NODE_ENV !== "production") {
      console.warn(`[clubs] La columna "${missing}" no existe en Supabase; se omite.`)
    }
  }

  const full = await selectAllPages((from, to) => supabase.from("clubs").select("*").eq("hidden", false).order("id").range(from, to))
  return (full.data || []) as DbRow[]
}
