import { revalidatePath } from "next/cache"
import { NextRequest } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { clearServerClubsMemo } from "../../../lib/clubQueries"
import { ADMIN_EMAIL } from "../../../lib/admin"

// El admin y "mi club" guardan directamente contra Supabase desde el navegador, así que Next no
// se entera del cambio: las páginas públicas (listados y fichas) son estáticas con un `revalidate`
// de minutos/horas y seguían sirviendo la versión vieja hasta que caducaba el caché. Este endpoint
// deja que, justo después de guardar, el propio admin le diga a Next qué páginas refrescar ya.
//
// Auditoría 2/11/2026: antes no llevaba autenticación («no hay nada sensible detrás»), pero un robot
// podía llamarlo en bucle y obligar a Vercel a regenerar páginas sin parar (más consumo y más
// carga en la base de datos). Ahora exige una sesión de Supabase válida (la del admin o la de un
// dueño, que son quienes lo usan: ver lib/touchCache.ts). Sin sesión, 401.
//
// Rutas que se pueden refrescar. Un test (lib/__tests__/seguridad.test.ts) cazó que la lista
// anterior con «/» como prefijo dejaba pasar CUALQUIER ruta (/admin, /api/...): la raíz es solo
// «/», no un prefijo.
// «/sitemap.xml» (26/11/2026): al crear un club, para que entre ya en el sitemap.
const EXACT_PATHS = new Set(["/", "/clubs", "/events", "/esenciales", "/mapa", "/map", "/sitemap.xml"])
// «/en/clubs/», «/de/clubs/», «/fr/clubs/», «/it/clubs/»: fichas del mismo local en los idiomas internacionales (lib/intl, 10/11/2026).
const PATH_PREFIXES = ["/clubs/", "/en/clubs/", "/de/clubs/", "/fr/clubs/", "/it/clubs/", "/event/", "/club-event/", "/barrio/", "/musica/"]

function isAllowedPath(p: unknown): p is string {
  if (typeof p !== "string" || p.length >= 1024 || p.includes("..")) return false
  return EXACT_PATHS.has(p) || PATH_PREFIXES.some((prefix) => p.startsWith(prefix))
}

// Como mucho 20 rutas por llamada (el admin nunca manda más): evita que alguien la use para
// forzar regeneraciones masivas.
const MAX_PATHS = 20

type SessionUser = { id: string; email?: string | null }

async function sessionUser(request: NextRequest): Promise<SessionUser | null> {
  const auth = request.headers.get("authorization") || ""
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : ""
  if (!token) return null
  try {
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data, error } = await supabase.auth.getUser(token)
    return !error && data.user ? { id: data.user.id, email: data.user.email } : null
  } catch {
    return null
  }
}

// Muchos dueños guardando (14/12/2026): solo refrescan el admin y quien tiene un local o un evento vinculado (antes valía
// cualquier cuenta). Si no se puede comprobar, se deja pasar: es solo un refresco de caché y no debe tumbar un guardado.
const OWNER_TTL = 10 * 60_000
const ownerCache = new Map<string, { ok: boolean; at: number }>()
async function canRefresh(user: SessionUser): Promise<boolean> {
  if (user.email === ADMIN_EMAIL) return true
  const hit = ownerCache.get(user.id)
  if (hit && Date.now() - hit.at < OWNER_TTL) return hit.ok
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const [clubs, events] = await Promise.all([
      db.from("clubs").select("id").eq("owner_user_id", user.id).limit(1),
      db.from("events").select("id").eq("owner_user_id", user.id).limit(1),
    ])
    if (clubs.error && events.error) return true
    const ok = !!(clubs.data?.length || events.data?.length)
    if (ownerCache.size > 5000) ownerCache.clear()
    ownerCache.set(user.id, { ok, at: Date.now() })
    return ok
  } catch {
    return true
  }
}

// Ritmo: cada dueño, como mucho 20 llamadas por minuto (un guardado normal es 1). Cada refresco solo marca la página como
// vieja: se regenera una vez, con la siguiente visita, no en cada visita. El admin no tiene límite.
const PER_MINUTE = 20
const callsByUser = new Map<string, number[]>()
function tooFast(userId: string): boolean {
  const now = Date.now()
  const recent = (callsByUser.get(userId) || []).filter((t) => now - t < 60_000)
  recent.push(now)
  if (callsByUser.size > 5000) callsByUser.clear()
  callsByUser.set(userId, recent)
  return recent.length > PER_MINUTE
}

export async function POST(request: NextRequest) {
  const user = await sessionUser(request)
  if (!user) {
    return Response.json({ revalidated: false, message: "Unauthorized" }, { status: 401 })
  }
  const isAdmin = user.email === ADMIN_EMAIL
  if (!isAdmin && tooFast(user.id)) {
    return Response.json({ revalidated: false, message: "Too many requests" }, { status: 429 })
  }
  if (!(await canRefresh(user))) {
    return Response.json({ revalidated: false, message: "Forbidden" }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ revalidated: false, message: "JSON inválido" }, { status: 400 })
  }

  const paths = Array.isArray((body as { paths?: unknown })?.paths) ? (body as { paths: unknown[] }).paths : []
  const valid = paths.filter(isAllowedPath)

  // La lista de locales que el servidor guarda 90 s (lib/clubQueries.ts) se vacía: la página que se regenere ahora lee el cambio.
  clearServerClubsMemo()
  for (const path of valid.slice(0, MAX_PATHS)) revalidatePath(path)

  return Response.json({ revalidated: true, paths: valid })
}
