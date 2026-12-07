// Qué partes de «Mi club» puede incluir un plan (07/12/2026, supabase/165_planes_deciden_mi_club.sql).
//
// Las casillas se marcan en Admin › Planes y se guardan en noctua_plans.features. Lo demás de «Mi club» (la ficha básica:
// horario, música, precio, portada, redes…; los avisos, la pegatina y los mensajes con Noctua) va siempre incluido.
// La base de datos es la que de verdad frena (reglas y un trigger en supabase/165); aquí solo se decide qué se enseña.
// Si añades una clave aquí, añádela también en supabase/165 (o en una migración nueva) para que se haga cumplir.

export const PLAN_FEATURES = [
  { key: "stories", label: "Historias de 24 h" },
  { key: "flash_promo", label: "Promo flash de la noche" },
  { key: "live_status", label: "Estado de la cola en directo" },
  { key: "promo_code", label: "Código Noctua" },
  { key: "guest_list", label: "Lista Noctua y lista de la puerta" },
  { key: "nights", label: "Agenda de noches" },
  { key: "price_list", label: "Precios del local" },
  { key: "faq", label: "Preguntas frecuentes" },
  { key: "review_replies", label: "Responder opiniones" },
] as const

export type PlanFeature = (typeof PLAN_FEATURES)[number]["key"]

const KEYS = new Set<string>(PLAN_FEATURES.map((f) => f.key))

export function isPlanFeature(value: unknown): value is PlanFeature {
  return typeof value === "string" && KEYS.has(value)
}

// Lo que devuelve my_club_plan(): si el local está limitado por un plan, cuál, qué incluye y qué plan desbloquea el resto.
export type ClubPlanInfo = {
  limited: boolean
  plan: string | null
  features: PlanFeature[]
  maxPhotos: number | null
  unlocks: Partial<Record<PlanFeature, string>>
  photosUnlock: string | null
}

// Sin plan configurado (o sin poder saberlo): no se limita nada, como hasta ahora.
export const OPEN_PLAN: ClubPlanInfo = { limited: false, plan: null, features: [], maxPhotos: null, unlocks: {}, photosUnlock: null }

export function parseClubPlan(raw: unknown): ClubPlanInfo {
  if (!raw || typeof raw !== "object") return OPEN_PLAN
  const r = raw as Record<string, unknown>
  if (r.limited !== true) return OPEN_PLAN
  const features = Array.isArray(r.features) ? r.features.filter(isPlanFeature) : []
  const unlocks: Partial<Record<PlanFeature, string>> = {}
  if (r.unlocks && typeof r.unlocks === "object") {
    for (const [k, v] of Object.entries(r.unlocks as Record<string, unknown>)) {
      if (isPlanFeature(k) && typeof v === "string" && v.trim()) unlocks[k] = v
    }
  }
  const max = typeof r.max_photos === "number" && Number.isFinite(r.max_photos) && r.max_photos >= 0 ? Math.floor(r.max_photos) : null
  return {
    limited: true,
    plan: typeof r.plan === "string" && r.plan.trim() ? r.plan : null,
    features,
    maxPhotos: max,
    unlocks,
    photosUnlock: typeof r.photos_unlock === "string" && r.photos_unlock.trim() ? r.photos_unlock : null,
  }
}

export function planAllows(info: ClubPlanInfo, feature: PlanFeature): boolean {
  return !info.limited || info.features.includes(feature)
}

// Cuántas fotos más caben en la galería (Infinity = sin límite).
export function photosRoom(info: ClubPlanInfo, current: number): number {
  if (!info.limited || info.maxPhotos === null) return Infinity
  return Math.max(0, info.maxPhotos - Math.max(0, current))
}
