// «Visita a visita» del admin (26/11/2026): qué consiguió cada visita, de un vistazo.
//
// Antes cada fila solo decía «Google · 3 páginas · 2 acciones» y había que abrirla para saber si esas acciones eran pulsar
// «Entradas» o abrir una pestaña. Ahora cada visita lleva etiquetas con lo importante (entradas, cómo llegar, llamar,
// registro…) y se puede filtrar por ellas. Todo sale de los eventos que ya trae admin_sessions(): no hace falta SQL.

export type VisitEvent = { type: string; name?: string | null; path?: string | null; meta?: Record<string, unknown> | null }
export type VisitLike = { events: VisitEvent[] | null; pages: number; actions: number; user_id?: string | null; landing?: string | null }

export type Tone = "green" | "amber" | "red" | "violet" | "neutral"
export type VisitTag = { key: string; label: string; tone: Tone }

const isTaxiCall = (e: VisitEvent) => e.type === "phone_click" && e.meta?.category === "taxi"

// Clics que dicen «quiero ir»: lo que más interesa a un local.
export const INTENT_TYPES = new Set(["tickets_click", "directions_click", "phone_click", "website_click", "ride_click"])
export const isIntent = (e: VisitEvent) => INTENT_TYPES.has(e.type) && !isTaxiCall(e)

export const SIGNUP_TYPES = new Set(["signup_view", "signup_email_open", "signup_submit", "signup_ok", "signup_error", "google_click", "join_click", "confirm_age_done"])

/** Tipo de cada paso del recorrido, para su color en la línea de tiempo. */
export function eventKind(e: VisitEvent): "intent" | "signup" | "search" | "nav" | "other" {
  if (isIntent(e) || isTaxiCall(e)) return "intent"
  if (SIGNUP_TYPES.has(e.type)) return "signup"
  if (e.type === "search" || e.type === "filter_used") return "search"
  if (["session_start", "page_nav", "page_time", "page_view", "tab_open"].includes(e.type)) return "nav"
  return "other"
}

const TAG_ORDER: { key: string; label: string; tone: Tone; test: (e: VisitEvent) => boolean }[] = [
  { key: "signup", label: "Se registra", tone: "violet", test: (e) => e.type === "signup_ok" },
  { key: "tickets", label: "Entradas", tone: "green", test: (e) => e.type === "tickets_click" },
  { key: "call", label: "Llama", tone: "green", test: (e) => e.type === "phone_click" && !isTaxiCall(e) },
  { key: "directions", label: "Cómo llegar", tone: "green", test: (e) => e.type === "directions_click" },
  { key: "web", label: "Web del local", tone: "green", test: (e) => e.type === "website_click" },
  { key: "taxi", label: "Taxi / VTC", tone: "green", test: (e) => e.type === "ride_click" || isTaxiCall(e) },
  { key: "fav", label: "Favorito", tone: "amber", test: (e) => e.type === "favorite_click" },
  { key: "share", label: "Comparte", tone: "amber", test: (e) => e.type === "share_click" },
  { key: "search", label: "Busca", tone: "neutral", test: (e) => e.type === "search" },
  { key: "signupTry", label: "Intenta registrarse", tone: "violet", test: (e) => e.type === "signup_submit" || e.type === "google_click" },
]

/** Etiquetas de una o varias visitas (de la misma persona), en orden de importancia y sin repetir. */
export function visitTags(sessions: VisitLike[]): VisitTag[] {
  const events = sessions.flatMap((s) => s.events || [])
  const tags: VisitTag[] = []
  for (const t of TAG_ORDER) if (events.some(t.test)) tags.push({ key: t.key, label: t.label, tone: t.tone })
  // «Intenta registrarse» no aporta nada si ya se registró.
  const out = tags.some((t) => t.key === "signup") ? tags.filter((t) => t.key !== "signupTry") : tags
  if (out.length === 0 && sessions.every((s) => s.pages <= 1 && s.actions === 0)) out.push({ key: "bounce", label: "Se va sin hacer nada", tone: "neutral" })
  return out
}

export type VisitFilter = "all" | "active" | "intent" | "account" | "signup"

export function matchesVisitFilter(s: VisitLike, f: VisitFilter): boolean {
  const events = s.events || []
  if (f === "active") return s.pages > 1 || s.actions > 0
  if (f === "intent") return events.some(isIntent)
  if (f === "account") return !!s.user_id
  if (f === "signup") return events.some((e) => SIGNUP_TYPES.has(e.type))
  return true
}

/** Texto de la visita para el buscador: páginas, locales y búsquedas (sin tildes ni mayúsculas). */
export function visitSearchText(s: VisitLike): string {
  const bits = [s.landing || ""]
  for (const e of s.events || []) bits.push(e.name || "", e.path || "", typeof e.meta?.path === "string" ? e.meta.path : "")
  return normalize(bits.join(" "))
}

export const normalize = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
