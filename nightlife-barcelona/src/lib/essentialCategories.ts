import { Pill, Banknote, UtensilsCrossed, TrainFront, Bus, ShoppingCart, Dices, Fuel, Hospital, MapPin, CircleParking, CarTaxiFront, PawPrint, Toilet, CupSoda, Bike, Luggage, Siren, PackageSearch, Cigarette, type LucideIcon } from "lucide-react"

// Catálogo ÚNICO de categorías de esenciales (05/11/2026). Antes la lista vivía en seis sitios
// (esta, los importadores, el cron de Google, la restricción SQL de sugerencias, el admin y los
// textos); ahora esta es la fuente y el resto la lee de aquí.
//
// Cada categoría dice:
//   key        valor de la columna `category` en la base
//   slug       URL (/essentials/<slug>)
//   group      grupo de la portada
//   availability  cómo se sabe si está disponible:
//                 schedule → por su horario (open_hours)
//                 always   → siempre accesible, sin horario (fuentes, paradas de taxi)
//                 on_call  → solo por llamada
//   trust      qué hacer con un horario que nadie de Noctua ha verificado:
//                 directory → se da por bueno el del directorio (OpenStreetMap, Google), como hasta ahora
//                 strict    → NO se enseña como abierto hasta que se verifica («sin confirmar»). Para
//                             categorías donde ir a una puerta cerrada de madrugada sale caro
//   expiryDays días que vale una verificación antes de volver a «sin verificar»
//   minPlaces  sitios mínimos para enseñar la categoría en la portada (no se añaden categorías «de relleno»)
//
// Hotel se quitó el 05/11/2026 (sus filas están ocultas en la base). Taxi vuelve, pero con paradas
// reales y teléfonos, no con las oficinas de Uber/Cabify que había antes.
export type EssentialGroup = "health" | "move" | "food" | "personal" | "other"
export type Availability = "schedule" | "always" | "on_call"

// Color de acento de cada GRUPO (17/11/2026), para las tarjetas visuales de la portada de Esenciales (como las fotos de Clubs, pero con
// degradado e icono grande porque no hay buenas fotos de farmacias o cajeros). Cinco colores en total, uno por grupo y no por categoría
// (la auditoría de octubre quitó «un color por categoría»). Se evitan el verde (reservado a «abierto»), el ámbar (avisos) y el rojo
// (solo «Me ha pasado algo» y el 112).
export const GROUP_ACCENT: Record<EssentialGroup, string> = {
  health: "#f472b6",
  move: "#38bdf8",
  food: "#fb923c",
  personal: "#a08bff",
  other: "#818cf8",
}
export type EssentialCategory = {
  key: string
  slug: string
  icon: LucideIcon
  group: EssentialGroup
  availability: Availability
  trust: "directory" | "strict"
  expiryDays: number
  minPlaces: number
  // Siempre abierto (24 h) aunque no haya horario guardado ni verificado: máquinas expendedoras.
  always24h?: boolean
}

export const ESSENTIAL_GROUPS: EssentialGroup[] = ["health", "move", "food", "personal", "other"]

export const ESSENTIAL_CATEGORIES: EssentialCategory[] = [
  // Urgencias y salud
  { key: "Pharmacy", slug: "pharmacy", icon: Pill, group: "health", availability: "schedule", trust: "directory", expiryDays: 180, minPlaces: 1 },
  { key: "Hospital", slug: "hospital", icon: Hospital, group: "health", availability: "schedule", trust: "strict", expiryDays: 90, minPlaces: 1 },
  { key: "Veterinary", slug: "veterinary", icon: PawPrint, group: "health", availability: "schedule", trust: "strict", expiryDays: 90, minPlaces: 1 },
  { key: "Police", slug: "police", icon: Siren, group: "health", availability: "schedule", trust: "strict", expiryDays: 180, minPlaces: 1 },
  // Moverse
  { key: "Taxi", slug: "taxi", icon: CarTaxiFront, group: "move", availability: "always", trust: "directory", expiryDays: 180, minPlaces: 3 },
  { key: "Metro", slug: "metro", icon: TrainFront, group: "move", availability: "schedule", trust: "directory", expiryDays: 365, minPlaces: 1 },
  { key: "Nitbus", slug: "nitbus", icon: Bus, group: "move", availability: "schedule", trust: "directory", expiryDays: 365, minPlaces: 1 },
  { key: "Parking", slug: "parking", icon: CircleParking, group: "move", availability: "always", trust: "directory", expiryDays: 365, minPlaces: 1 },
  // Bicing: solo la ubicación de las estaciones; las bicis libres en directo no se enseñan (ver la propuesta).
  { key: "Bicing", slug: "bicing", icon: Bike, group: "move", availability: "always", trust: "directory", expiryDays: 365, minPlaces: 5 },
  // BiciMAD: lo mismo en Madrid (14/11/2026).
  { key: "BiciMAD", slug: "bicimad", icon: Bike, group: "move", availability: "always", trust: "directory", expiryDays: 365, minPlaces: 5 },
  // Comer y comprar
  { key: "Food", slug: "food", icon: UtensilsCrossed, group: "food", availability: "schedule", trust: "directory", expiryDays: 365, minPlaces: 1 },
  { key: "Supermarket", slug: "supermarket", icon: ShoppingCart, group: "food", availability: "schedule", trust: "directory", expiryDays: 365, minPlaces: 1 },
  // Máquinas expendedoras (27/11/2026): están siempre abiertas (24 h). Antes, con trust «strict» y sin horario verificado,
  // salían como «Horario sin confirmar».
  { key: "Vending", slug: "vending", icon: CupSoda, group: "food", availability: "schedule", trust: "strict", expiryDays: 180, minPlaces: 3, always24h: true },
  // Estancos (15/11/2026): solo Madrid. Entran los abiertos las 24 h o hasta la 1:00 o más tarde, como las farmacias y los supermercados.
  { key: "Tobacco", slug: "tobacco", icon: Cigarette, group: "food", availability: "schedule", trust: "directory", expiryDays: 180, minPlaces: 1 },
  { key: "ATM", slug: "atm", icon: Banknote, group: "food", availability: "schedule", trust: "directory", expiryDays: 365, minPlaces: 1 },
  { key: "Gas Station", slug: "gas-station", icon: Fuel, group: "food", availability: "schedule", trust: "directory", expiryDays: 365, minPlaces: 1 },
  // Necesidades personales
  { key: "Toilets", slug: "toilets", icon: Toilet, group: "personal", availability: "schedule", trust: "strict", expiryDays: 180, minPlaces: 5 },
  { key: "Luggage", slug: "luggage", icon: Luggage, group: "personal", availability: "schedule", trust: "strict", expiryDays: 180, minPlaces: 3 },
  { key: "LostFound", slug: "lost-found", icon: PackageSearch, group: "personal", availability: "schedule", trust: "strict", expiryDays: 180, minPlaces: 1 },
  // Otros
  { key: "Casino", slug: "casino", icon: Dices, group: "other", availability: "schedule", trust: "directory", expiryDays: 365, minPlaces: 1 },
]

const FALLBACK: Omit<EssentialCategory, "key" | "slug"> = {
  icon: MapPin,
  group: "other",
  availability: "schedule",
  trust: "directory",
  expiryDays: 365,
  minPlaces: 1,
}

export function categoryInfo(key: string): EssentialCategory {
  return ESSENTIAL_CATEGORIES.find((c) => c.key === key) || { key, slug: key.toLowerCase().replace(/\s+/g, "-"), ...FALLBACK }
}

export function categoryRank(key: string): number {
  const i = ESSENTIAL_CATEGORIES.findIndex((c) => c.key === key)
  return i === -1 ? 99 : i
}

// Las categorías que se enseñan en cualquier lista: las del catálogo. Una fila vieja con una
// categoría que ya no existe (Hotel, Taxi de las oficinas de Uber, Transport) no sale.
export function isKnownCategory(key: string | null | undefined): boolean {
  return !!key && ESSENTIAL_CATEGORIES.some((c) => c.key === key)
}

// Categorías que NO salen en el mapa (/map y /madrid/map) aunque existan como esencial (16/11/2026). Taxi y VTC: en el mapa no deben
// verse paradas de taxi ni de VTC, ni en Barcelona ni en Madrid; para pedir un coche está la pantalla Esenciales › Taxi (apps y teléfonos
// de radio taxi). Las filas siguen en la base: la ficha de un local las usa para «parada de taxi más cercana».
export const NOT_ON_MAP: readonly string[] = ["Taxi"]
// A dónde lleva una categoría desde un listado (portada de Esenciales, accesos de la portada, «Volver a casa»). En Barcelona,
// Metro y Nitbus abren primero su portada con todas las líneas (/metro, /nitbus) y desde ahí un botón «Ver en el mapa» lleva al
// mapa de paradas (/essentials/metro, /essentials/nitbus). Antes se entraba directamente al mapa (19/11/2026). El resto de
// categorías, y Madrid (que tiene sus propias páginas de metro y búhos), siguen yendo a su página de Esenciales.
export function essentialEntryHref(slug: string, city: string): string {
  return city === "barcelona" && (slug === "metro" || slug === "nitbus") ? `/${slug}` : `/essentials/${slug}`
}

export function isOnMap(category: string | null | undefined): boolean {
  return !NOT_ON_MAP.includes(category || "")
}

// Nombre en español de cada categoría por su slug de la URL, para el admin (Datos, Visitas, Actividad),
// que siempre está en español y recibe el slug tal cual lo guardó la analítica.
const SLUG_LABEL_ES: Record<string, string> = {
  pharmacy: "Farmacias",
  atm: "Cajeros",
  food: "Comida",
  supermarket: "Supermercados",
  metro: "Metro",
  nitbus: "Nitbus",
  hospital: "Urgencias y hospitales",
  "gas-station": "Gasolineras",
  parking: "Parkings gratis",
  casino: "Casinos",
  taxi: "Taxi y VTC",
  veterinary: "Veterinarios",
  toilets: "Aseos públicos",
  vending: "Máquinas expendedoras",
  bicing: "Estaciones de Bicing",
  bicimad: "Estaciones de BiciMAD",
  tobacco: "Estancos",
  luggage: "Consignas",
  police: "Comisarías y policía",
  "lost-found": "Objetos perdidos",
  hotel: "Hoteles (retirado)",
}
export function essentialSlugLabelEs(slug: string | null | undefined): string {
  if (!slug) return "—"
  return SLUG_LABEL_ES[slug] || slug
}

// Clave de traducción del nombre: essentials.category_names.<Key sin espacios>
export const categoryNameKey = (key: string) => `essentials.category_names.${key.replace(/\s+/g, "")}`
export const categoryDescKey = (key: string) => `essentials.categories.${key.replace(/\s+/g, "")}`
export const groupNameKey = (group: EssentialGroup) => `essentialsPage.groups.${group}`

// Imagen de cada sitio (06/11/2026): los esenciales son servicios básicos y públicos (farmacia, cajero, parada,
// aseos…), así que todos llevan la imagen predeterminada de su categoría (icono sobre un fondo liso) en vez de
// una foto suelta que quedaba descuadrada. Conservan la foto propia los sitios que son un negocio con cara:
// consignas, casinos, restaurantes y comida, supermercados y gasolineras (decidido el 06/11/2026 a las 11:32).
// Acepta la clave («Gas Station») o el slug («gas-station»).
const OWN_PHOTO = new Set(["luggage", "casino", "food", "supermarket", "gas station", "gas-station"])
export function usesOwnPhoto(categoryOrSlug: string | null | undefined): boolean {
  return OWN_PHOTO.has(String(categoryOrSlug || "").toLowerCase())
}
