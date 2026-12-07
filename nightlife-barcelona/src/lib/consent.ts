// Permiso para guardar cosas opcionales en el dispositivo (banner de cookies, 30/10/2026).
//
// Qué se guarda SIN pedir permiso (es imprescindible o lo ha elegido la propia persona): la sesión
// de la cuenta, el idioma, la ciudad que se está viendo (lib/cityMemory.ts), qué avisos ya ha visto (el de registro, la
// encuesta del día: desde el 07/12/2026 la marca de lo votado en la encuesta va aquí, lib/partyPollLocal.ts) y la propia
// decisión de este banner. La analítica de Noctua tampoco guarda nada en el dispositivo (ver lib/track.ts).
//
// Qué solo se guarda CON permiso: el código de vuelta (RETURN_ID_KEY, abajo) para saber si la gente vuelve otro día.
// (Hasta el 07/12/2026 también la marca de la encuesta, y sin permiso no se enseñaba la encuesta a quien no tenía cuenta.) Si hay que
// añadir otra cosa opcional en el futuro, su clave va en OPTIONAL_KEYS: al rechazar o retirar el
// permiso se borran todas.
//
// Hay una sola categoría opcional a propósito: con una sola, «Aceptar» y «Rechazar» son todo lo que
// hace falta, sin pantallas de configuración.

export const CONSENT_KEY = "noctua_consent"
export const POLL_VOTES_KEY = "noctua_poll_votes"
// Código de vuelta (26/11/2026): un código aleatorio que, solo con permiso, se manda con la analítica para saber si alguien
// sin cuenta vuelve otro día (Admin › Retención, supabase/134_vuelven_en_7_dias.sql). No dice quién es nadie.
export const RETURN_ID_KEY = "noctua_return_id"
export const OPTIONAL_KEYS: string[] = [RETURN_ID_KEY]

// Se emite al guardar una decisión (para que banner y encuesta se enteren) y, la segunda, para que
// el enlace del pie de página vuelva a abrir el banner.
export const CONSENT_CHANGE_EVENT = "noctua-consent-change"
export const OPEN_CONSENT_EVENT = "noctua-open-consent"

// Versión 2 (26/11/2026): el permiso ahora también cubre el código de vuelta. Quien había ACEPTADO la versión 1 no sabía
// nada de él, así que se le vuelve a preguntar. Quien había RECHAZADO sigue rechazado (no se le molesta otra vez).
const CONSENT_VERSION = 2

export type Consent = { v: 2; optional: boolean; at: string }
export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">

export function parseConsent(raw: string | null | undefined): Consent | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw)
    if (o && typeof o === "object" && o.v === CONSENT_VERSION && typeof o.optional === "boolean") {
      return { v: CONSENT_VERSION, optional: o.optional, at: typeof o.at === "string" ? o.at : "" }
    }
    if (o && typeof o === "object" && o.v === 1 && o.optional === false) {
      return { v: CONSENT_VERSION, optional: false, at: typeof o.at === "string" ? o.at : "" }
    }
  } catch {
    /* texto roto: se trata como "sin decidir" */
  }
  return null
}

// Si el navegador no deja guardar (modo privado, sitio bloqueado), la decisión vive en memoria
// mientras la pestaña esté abierta; al recargar se vuelve a preguntar.
let memory: Consent | null = null

// Copia en una cookie propia (28/11/2026). El banner volvía a salir días después de aceptarlo: la decisión solo vivía en el
// almacenamiento del navegador (localStorage), que es distinto para noctuaapp.com y www.noctuaapp.com, y que Safari borra a
// veces por su cuenta. Ahora la decisión se guarda también en una cookie de 1 año para todo *.noctuaapp.com, y si una de
// las dos falta se rellena con la otra. Es la propia decisión del banner (imprescindible), no una cookie opcional.
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365
let cookieRefreshed = false

function cookieDomain(): string {
  if (typeof window === "undefined") return ""
  const host = window.location.hostname
  return host === "noctuaapp.com" || host.endsWith(".noctuaapp.com") ? "; domain=.noctuaapp.com" : ""
}

function readConsentCookie(): string | null {
  if (typeof document === "undefined") return null
  try {
    const hit = document.cookie.split("; ").find((c) => c.startsWith(`${CONSENT_KEY}=`))
    return hit ? decodeURIComponent(hit.slice(CONSENT_KEY.length + 1)) : null
  } catch {
    return null
  }
}

function writeConsentCookie(consent: Consent) {
  if (typeof document === "undefined") return
  try {
    const secure = window.location.protocol === "https:" ? "; secure" : ""
    document.cookie = `${CONSENT_KEY}=${encodeURIComponent(JSON.stringify(consent))}; max-age=${COOKIE_MAX_AGE}; path=/; samesite=lax${cookieDomain()}${secure}`
  } catch {
    /* sin cookies: queda el almacenamiento del navegador */
  }
}

function defaultStore(): KeyValueStore | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null
  } catch {
    return null
  }
}

// store: solo para pruebas. Sin él se usa el almacenamiento del navegador (con la memoria de respaldo).
export function readConsent(store?: KeyValueStore | null): Consent | null {
  let fromStore: Consent | null = null
  try {
    fromStore = parseConsent((store ?? defaultStore())?.getItem(CONSENT_KEY))
  } catch {
    /* sin acceso al almacenamiento */
  }
  if (store) return fromStore
  const fromCookie = parseConsent(readConsentCookie())
  const found = fromStore ?? fromCookie ?? memory
  if (found && !cookieRefreshed) {
    // Una vez por carga: la que falte se rellena con la otra y la cookie renueva su año (Safari acorta las que no se renuevan).
    cookieRefreshed = true
    writeConsentCookie(found)
    if (!fromStore) {
      try {
        defaultStore()?.setItem(CONSENT_KEY, JSON.stringify(found))
      } catch {
        /* ídem */
      }
    }
  }
  return found
}

export function hasOptionalConsent(store?: KeyValueStore | null): boolean {
  return readConsent(store)?.optional === true
}

export function saveConsent(optional: boolean, store?: KeyValueStore | null, now: Date = new Date()): Consent {
  const consent: Consent = { v: CONSENT_VERSION, optional, at: now.toISOString() }
  if (!store) memory = consent
  const s = store ?? defaultStore()
  try {
    s?.setItem(CONSENT_KEY, JSON.stringify(consent))
  } catch {
    /* sin acceso al almacenamiento: queda la copia en memoria */
  }
  if (!store) writeConsentCookie(consent)
  // Sin permiso no se queda nada opcional guardado (tampoco lo que hubiera de antes).
  if (!optional) {
    for (const key of OPTIONAL_KEYS) {
      try {
        s?.removeItem(key)
      } catch {
        /* ídem */
      }
    }
  }
  if (!store && typeof window !== "undefined") window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT))
  return consent
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function randomUuid(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID()
  } catch {
    /* navegador antiguo: abajo */
  }
  const b = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = b.map((x) => x.toString(16).padStart(2, "0")).join("")
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// Código de vuelta: solo existe con permiso. Sin permiso devuelve null y no guarda nada. Con permiso, lo crea la primera vez
// y luego devuelve siempre el mismo. Si no se puede guardar (modo privado), null: sin código no se mide, no pasa nada.
export function returnId(store?: KeyValueStore | null): string | null {
  if (!hasOptionalConsent(store)) return null
  const s = store ?? defaultStore()
  if (!s) return null
  try {
    const cur = s.getItem(RETURN_ID_KEY)
    if (cur && UUID_RE.test(cur)) return cur.toLowerCase()
    const id = randomUuid()
    s.setItem(RETURN_ID_KEY, id)
    return s.getItem(RETURN_ID_KEY) === id ? id : null
  } catch {
    return null
  }
}
