import { supabase } from "./supabase"
import { cityOfClub, type CityKey } from "./cities"

// Historias de 24 horas de los locales (28/11/2026, supabase/142_historias.sql). Las sube el local desde /mi-club; se ven en
// su ficha, en la fila «Ahora en los locales» de la portada y como un anillo en su punto del mapa.

export const STORY_BUCKET = "club-stories"
export const STORY_MAX_ACTIVE = 10
export const STORY_SECONDS = 5

export type Story = { id: number; club_id: number; image_url: string; caption: string | null; created_at: string; expires_at: string }
export type StoryClub = { id: number; name: string; slug: string | null; image: string | null }
export type StoryGroup = { club: StoryClub; stories: Story[] }

const COLS = "id, club_id, image_url, caption, created_at, expires_at"

// Historias activas de un local, de la más antigua a la más nueva (como en Instagram).
export async function fetchClubStories(clubId: number): Promise<Story[]> {
  const { data, error } = await supabase
    .from("club_stories")
    .select(COLS)
    .eq("club_id", clubId)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: true })
  if (error) return []
  return (data as Story[]) || []
}

// Historias activas de los locales de una ciudad, agrupadas por local; primero los locales con la historia más reciente.
export async function fetchStoryGroups(city: CityKey, limit = 120): Promise<StoryGroup[]> {
  const { data, error } = await supabase
    .from("club_stories")
    .select(`${COLS}, clubs(id, name, slug, image, hidden, city, latitude, longitude)`)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(limit)
  if (error || !data) return []
  const groups = new Map<number, StoryGroup>()
  type Row = Story & { clubs: (StoryClub & { hidden?: boolean; city?: string | null; latitude?: number | null; longitude?: number | null }) | null }
  for (const row of data as unknown as Row[]) {
    const c = row.clubs
    if (!c || c.hidden || cityOfClub(c) !== city) continue
    const g = groups.get(c.id) || { club: { id: c.id, name: c.name, slug: c.slug, image: c.image }, stories: [] }
    g.stories.push({ id: row.id, club_id: row.club_id, image_url: row.image_url, caption: row.caption, created_at: row.created_at, expires_at: row.expires_at })
    groups.set(c.id, g)
  }
  return [...groups.values()].map((g) => ({ ...g, stories: g.stories.slice().reverse() }))
}

// Locales con alguna historia activa (para el anillo del mapa).
export async function fetchStoryClubIds(): Promise<Set<number>> {
  const { data, error } = await supabase.from("club_stories").select("club_id").gt("expires_at", new Date().toISOString()).limit(500)
  if (error || !data) return new Set()
  return new Set((data as { club_id: number }[]).map((r) => r.club_id))
}

// «hace 5 min», «hace 3 h»: con las claves de tiempo que ya usa la web.
export function storyAgo(iso: string, t: (k: string) => string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (mins < 1) return t("time.now")
  if (mins < 60) return t("time.minutes").replace("{n}", String(mins))
  return t("time.hours").replace("{n}", String(Math.round(mins / 60)))
}

// Ruta de la foto dentro del bucket a partir de su enlace público (944/1732….webp).
export function storyPath(url: string): string | null {
  const marker = `/${STORY_BUCKET}/`
  const at = url.indexOf(marker)
  return at >= 0 ? decodeURIComponent(url.slice(at + marker.length).split("?")[0]) : null
}

// Limpieza (solo el dueño o el admin pueden): borra las fotos y las filas de las historias caducadas del local, para que el
// almacenamiento del plan gratis de Supabase no se llene. Se llama al abrir /mi-club; si falla no pasa nada.
export async function cleanupExpiredStories(clubId: number): Promise<void> {
  const { data } = await supabase
    .from("club_stories")
    .select("id, image_url")
    .eq("club_id", clubId)
    .lte("expires_at", new Date().toISOString())
    .limit(100)
  const rows = (data as { id: number; image_url: string }[] | null) || []
  if (rows.length === 0) return
  const paths = rows.map((r) => storyPath(r.image_url)).filter((p): p is string => !!p)
  if (paths.length) await supabase.storage.from(STORY_BUCKET).remove(paths)
  await supabase.from("club_stories").delete().in("id", rows.map((r) => r.id))
}
