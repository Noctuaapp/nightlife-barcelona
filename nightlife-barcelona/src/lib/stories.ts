import { useEffect, useState } from "react"
import { supabase } from "./supabase"
import { cityOfClub, type CityKey } from "./cities"
import { track } from "./track"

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

// ── Historias vistas (04/12/2026) ────────────────────────────────────────────────────────────────────────────────────
// «Que cambie el círculo de color si ya la has visto»: se guarda en este navegador qué historias has visto (hasta que caducan).
// Un local con todas sus historias vistas sale con el anillo gris y al final de la fila; al abrirlo, empieza por la primera
// que no has visto.
const SEEN_KEY = "noctua:storiesSeen"

export function seenStories(): Record<string, string> {
  if (typeof window === "undefined") return {}
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_KEY) || "{}") as Record<string, unknown>
    const now = Date.now()
    const out: Record<string, string> = {}
    for (const [id, exp] of Object.entries(raw)) if (typeof exp === "string" && new Date(exp).getTime() > now) out[id] = exp
    return out
  } catch {
    return {}
  }
}

export function markStorySeen(story: Pick<Story, "id" | "expires_at">): void {
  try {
    const seen = seenStories()
    if (seen[String(story.id)]) return
    seen[String(story.id)] = story.expires_at
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
    window.dispatchEvent(new Event("noctua:stories-seen"))
  } catch {}
}

export function allStoriesSeen(stories: Story[], seen: Record<string, string>): boolean {
  return stories.length > 0 && stories.every((s) => !!seen[String(s.id)])
}

export function firstUnseenStory(stories: Story[], seen: Record<string, string>): number {
  const i = stories.findIndex((s) => !seen[String(s.id)])
  return i < 0 ? 0 : i
}

// Lo visto, al día: se actualiza al ver una historia aquí o en otra pestaña.
export function useSeenStories(): Record<string, string> {
  const [seen, setSeen] = useState<Record<string, string>>({})
  useEffect(() => {
    const refresh = () => setSeen(seenStories())
    refresh()
    window.addEventListener("noctua:stories-seen", refresh)
    window.addEventListener("storage", refresh)
    return () => {
      window.removeEventListener("noctua:stories-seen", refresh)
      window.removeEventListener("storage", refresh)
    }
  }, [])
  return seen
}

// ── «Me gusta» (04/12/2026, supabase/154_historias_me_gusta.sql) ───────────────────────────────────────────────────────
// Solo con cuenta. Cada uno ve los suyos; el dueño ve cuántos tiene cada historia suya en «Mi club».
export async function fetchMyStoryLikes(storyIds: number[]): Promise<Set<number>> {
  if (storyIds.length === 0) return new Set()
  const { data: session } = await supabase.auth.getSession()
  const uid = session.session?.user.id
  if (!uid) return new Set()
  const { data, error } = await supabase.from("club_story_likes").select("story_id").eq("user_id", uid).in("story_id", storyIds)
  if (error || !data) return new Set()
  return new Set((data as { story_id: number }[]).map((r) => r.story_id))
}

export async function setStoryLike(storyId: number, like: boolean): Promise<boolean> {
  if (like) {
    const { error } = await supabase.from("club_story_likes").insert({ story_id: storyId })
    return !error || error.code === "23505"
  }
  const { data: session } = await supabase.auth.getSession()
  const uid = session.session?.user.id
  if (!uid) return false
  const { error } = await supabase.from("club_story_likes").delete().eq("story_id", storyId).eq("user_id", uid)
  return !error
}

// Cuántos «me gusta» tiene cada historia (para el dueño en «Mi club»; a los demás solo les cuenta los suyos).
export async function fetchStoryLikeCounts(storyIds: number[]): Promise<Map<number, number>> {
  const out = new Map<number, number>()
  if (storyIds.length === 0) return out
  const { data, error } = await supabase.from("club_story_likes").select("story_id").in("story_id", storyIds)
  if (error || !data) return out
  for (const r of data as { story_id: number }[]) out.set(r.story_id, (out.get(r.story_id) || 0) + 1)
  return out
}

// ── Visualizaciones (13/12/2026, supabase/171) ──────────────────────────────────────────────────────────────────────────
// Cada historia que se abre y carga se anota una vez por carga de página como «story_view» en la analítica (sin guardar nada
// en el móvil). El dueño ve en «Mi club» cuántas personas distintas la han visto (sin contar las suyas). Nadie más.
const viewed = new Set<number>()
export function trackStoryView(story: Pick<Story, "id" | "club_id">, clubName?: string): void {
  if (viewed.has(story.id)) return
  viewed.add(story.id)
  track("story_view", { itemType: "story", itemId: story.id, itemName: clubName, meta: { club_id: story.club_id } })
}

/** Personas distintas que han visto cada historia del local. null si no se puede saber (falta el SQL 171 o no es su local). */
export async function fetchStoryViewCounts(clubId: number): Promise<Map<number, number> | null> {
  const { data, error } = await supabase.rpc("owner_story_views", { p_club_id: clubId })
  if (error || !Array.isArray(data)) return null
  return new Map((data as { story_id: number; views: number }[]).map((r) => [Number(r.story_id), Number(r.views) || 0]))
}
