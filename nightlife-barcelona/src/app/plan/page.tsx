"use client"

import SharePlanButton from "@/components/plan/SharePlanButton"
import PlanPollButton from "@/components/plan/PlanPollButton"
import { pollCandidates } from "../../lib/planPoll"
import { useEffect, useMemo, useState, type CSSProperties } from "react"
import Link from "next/link"
import {
  User, Users, UsersRound, PartyPopper, Coins, Wallet, CreditCard, Gem, Flame, Wine, AudioWaveform, Sparkles, Shuffle,
  Moon, Sunrise, Infinity as InfinityIcon, Map as MapIcon, TrainFront, Bus, Heart, Cake, Music2, SlidersHorizontal,
  ChevronDown, ChevronRight, RefreshCw, Footprints,
  type LucideIcon,
} from "lucide-react"
import Header from "../../components/layout/Header"
import BottomNav from "../../components/layout/BottomNav"
import { supabase } from "../../lib/supabase"
import { track } from "../../lib/track"
import { FALLBACK_IMAGE } from "../../lib/fallbackImage"
import { createSlug } from "../../lib/slug"
import { zoneOf, zonesPresent } from "../../lib/zones"
import { STYLES, neighborhoodsOf } from "../../lib/areas"
import { hasOffer } from "../../lib/offers"
import { optionsWithData } from "../../lib/filterOptions"
import { clubOpensOn } from "../../lib/clubHours"
import { useLanguage } from "../../context/LanguageContext"
import { toDateLocale } from "../../lib/dateLocale"
import { distanceInMeters, formatDistance, walkingMinutes } from "../../lib/geo"
import { cleanEssential } from "../../lib/essentials"
import { essentialsOfCity, scopeToCity } from "../../lib/cityEssentials"
import { EVENTS_HIDDEN } from "../../lib/featureFlags"
import { fetchCityClubsFor, useSelectedCity } from "../../lib/previewCity"
import { cityOfClub, otherCityName } from "../../lib/cities"
import { UtensilsCrossed, ShoppingCart } from "lucide-react"
import { DRESS_CODES, dressCodeLabel, dressCodeOf } from "../../lib/dressCode"
import NocOwl from "../../components/mascot/NocOwl"
import { PLAN_BACKDROP_STYLE, PLAN_OWL_STYLE } from "../../components/plan/planBackdrop"

// "Planifica tu noche". Rediseño del 27/11/2026: antes eran 7 pasos de preguntas (grupo, presupuesto, vibe, tipo de local,
// música, zona y «toque final») y una animación de «cargando» antes de ver nada, y el resultado eran dos tarjetas pequeñas.
// Ahora es una sola pantalla: planes de un toque arriba, las preferencias a la vista (lo menos usado, plegado en «Afinar»)
// y el plan se rehace AL MOMENTO al tocar cualquier cosa. El resultado se enseña como una línea de metro (paradas con foto,
// hora, minutos andando entre ellas y la vuelta a casa), con «Otra opción» en cada parada, el croquis de la ruta y el enlace
// a Google Maps andando. El motor (puntuación, horarios, pares cercanos) es el de siempre.
//
// Cambios de la auditoría de octubre 2026:
// - Los estilos de música eran "Commercial" y "Cocktail Bar" (en inglés) contra datos en español:
//   casi nunca coincidían. Ahora son los mismos estilos que /musica (src/lib/areas.ts).
// - Los barrios eran una lista fija ("Raval", "Paral·lel", "Montjuïc") que no coincidía con los
//   barrios guardados ("El Raval"…): ahora salen de los datos.
// - El precio "15–20 €" se leía como 1520 € (se juntaban todas las cifras) y el club quedaba
//   fuera de cualquier presupuesto. Ahora se toma la primera cifra.
// - Los días de apertura se comprueban con la misma lógica que "Abierto ahora" (clubHours).
// - Emojis sustituidos por iconos; todos los textos traducidos.

function toggleInSet(set: Set<string>, value: string): Set<string> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

function addMinutes(hhmm: string, mins: number): string {
  const parts = hhmm.split(":").map((n) => parseInt(n, 10))
  const h = isNaN(parts[0]) ? 0 : parts[0]
  const m = isNaN(parts[1]) ? 0 : parts[1]
  let total = h * 60 + m + mins
  total = ((total % 1440) + 1440) % 1440
  return `${Math.floor(total / 60).toString().padStart(2, "0")}:${(total % 60).toString().padStart(2, "0")}`
}

function parseBudget(price: string | null): number {
  if (!price) return 0
  if (/free|gratis|gratu/i.test(price)) return 0
  const first = price.match(/\d+/)
  return first ? parseInt(first[0], 10) : 0
}

// Distancia en km entre dos coordenadas (fórmula de Haversine) — se usa para que las dos
// paradas del itinerario queden cerca entre sí, no una en cada punta de la ciudad.
function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const EARLY_VENUE_TYPES = new Set(["Pub", "Bar musical", "Coctelería", "Karaoke", "Bar de billar"])
const LATE_VENUE_TYPES = new Set(["Discoteca"])
const DEFAULT_MAX_PAIR_KM = 2.5
const EXPANDED_MAX_PAIR_KM = 5

// Elige las dos paradas de club del itinerario priorizando que queden cerca entre sí. "poolEarly"
// y "poolLate" ya vienen filtrados por si el local sigue abierto a la hora en que tocaría llegar
// a cada parada (ver clubOpenAtAbsMinutes) — así no se recomienda ir a un bar que cierra a las
// 02:30 cuando el plan llegaría a las 4:30. Si ningún par cae dentro de maxKm, devuelve null para
// que quien llama decida si avisa y ofrece ampliar el rango.
function pickNearbyClubPair(poolEarly: any[], poolLate: any[], maxKm: number, typeBonus = true): [any, any] | null {
  const shortEarly = poolEarly.slice(0, 10)
  const shortLate = poolLate.slice(0, 10)
  let best: [any, any] | null = null
  let bestCombined = -Infinity
  for (const a of shortEarly) {
    for (const b of shortLate) {
      if (a.id === b.id) continue
      if (a.latitude == null || a.longitude == null || b.latitude == null || b.longitude == null) continue
      if (distanceKm(a.latitude, a.longitude, b.latitude, b.longitude) > maxKm) continue
      let combined = a.sortScore + b.sortScore
      // Empezar por pub/bar y acabar en discoteca, solo si la persona no ha elegido el tipo de local.
      if (typeBonus && EARLY_VENUE_TYPES.has(a.venue_type)) combined += 10
      if (typeBonus && LATE_VENUE_TYPES.has(b.venue_type)) combined += 10
      if (combined > bestCombined) {
        bestCombined = combined
        best = [a, b]
      }
    }
  }
  return best
}

// "02:30" son las 2:30 de la madrugada, es decir, ya de "mañana" respecto a cuando empezó la
// noche (23:00 de ayer) — se cuenta como 26:30 desde esa medianoche, igual que hace el resto de
// la web (Header, clubHours) para no liarse con el cambio de día.
function toAbsMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => parseInt(n, 10))
  let abs = (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m)
  if (h < 12) abs += 1440
  return abs
}

// ¿Sigue abierto el local a esos minutos (en el mismo "desde medianoche de ayer" de toAbsMinutes)?
// Simplificado a propósito: no distingue horarios por día de la semana (eso ya lo filtra
// clubOpensOn antes) — solo mira si CUALQUIER franja de su horario cubre esa hora. null = no se
// puede saber con el formato guardado, y entonces no se descarta el local (mejor no bloquear que
// bloquear mal).
function clubOpenAtAbsMinutes(hours: string | null | undefined, absMinutes: number): boolean | null {
  if (!hours || !hours.trim()) return null
  let parsed = false
  for (const raw of hours.split(/[,|;]/)) {
    const m = raw.trim().match(/^(?:[LMXJVSD/\-]+\s+)?(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/)
    if (!m) continue
    parsed = true
    let start = parseInt(m[1], 10) * 60 + parseInt(m[2], 10)
    let end = parseInt(m[3], 10) * 60 + parseInt(m[4], 10)
    if (end <= start) end += 1440
    // Franjas que empiezan de madrugada («00:00-06:00», 27/11/2026): son de la misma noche, así que van a partir de la
    // medianoche (1440). Antes se miraban como si fueran del mediodía anterior y esas discotecas nunca salían en el plan
    // a partir de las 00:00.
    if (start < 720) {
      start += 1440
      end += 1440
    }
    if (absMinutes >= start && absMinutes < end) return true
  }
  return parsed ? false : null
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

type Prefs = {
  groupKey: string
  budgetMax: number
  vibeKey: string | null
  musicSet: Set<string>
  areaSet: Set<string>
  venueTypeSet: Set<string>
  dresscode: string
  lgtbi: boolean
  mature: boolean
  offers: boolean
}

const styleMatches = (music: string | null | undefined, slug: string) => {
  const style = STYLES.find((s) => s.slug === slug)
  return !!style && typeof music === "string" && style.rx.test(music)
}

// Estilo que se preselecciona al elegir un ambiente.
const VIBE_MUSIC_HINT: Record<string, string> = { fiesta: "comercial", under: "techno", glam: "comercial" }

function scoreClub(club: any, prefs: Prefs, t: (key: string) => string): { score: number; reasons: string[] } {
  let score = 0
  const reasons: string[] = []

  if (prefs.musicSet.size > 0) {
    if (Array.from(prefs.musicSet).some((m) => styleMatches(club.music, m))) {
      score += 30
      reasons.push(t("planPage.reasonMusicMatch"))
    }
  } else score += 5

  // Tipo de local: sin esto el algoritmo casi siempre proponía discotecas.
  if (prefs.venueTypeSet.size > 0) {
    if (club.venue_type && prefs.venueTypeSet.has(club.venue_type)) {
      score += 28
      reasons.push(t("planPage.reasonVenueType"))
    } else if (club.venue_type) score -= 20
  }

  if (prefs.areaSet.size > 0) {
    if (club.neighborhood && prefs.areaSet.has(club.neighborhood)) {
      score += 25
      reasons.push(t("planPage.reasonArea").replace("{name}", club.neighborhood))
    }
  } else score += 5

  const price = parseBudget(club.price)
  if (price === 0 || price <= prefs.budgetMax) {
    score += 20
    reasons.push(t("planPage.reasonBudget"))
  } else score -= 15

  // Público +30: sube los locales pensados para gente mayor y penaliza los de público joven.
  if (prefs.mature) {
    if (club.audience === "+30" || club.audience === "+40") {
      score += 25
      reasons.push(t("planPage.reasonMature"))
    } else if (club.audience === "joven") score -= 15
  }

  if (prefs.lgtbi && club.lgtbi_friendly) {
    score += 18
    reasons.push(t("planPage.reasonLgtbi"))
  }

  // «Priorizar ofertas» (01/11/2026): suma a los locales con promoción o entrada gratis. No excluye a
  // los demás: si ninguno tiene oferta, el plan sale igual.
  if (prefs.offers && hasOffer(club)) {
    score += 22
    reasons.push(t("planPage.reasonOffer"))
  }

  if (prefs.dresscode !== "any" && dressCodeOf(club) === prefs.dresscode) {
    score += 10
    reasons.push(t("planPage.reasonDresscode"))
  }

  if (club.trending) {
    score += 14
    reasons.push(t("planPage.reasonTrending"))
  }

  if (club.verified) {
    score += 8
    reasons.push(t("planPage.reasonVerified"))
  }

  // Quitado "Sin cola habitual": no tenemos datos reales de colas por local, así que no
  // podíamos afirmarlo con garantías (podía decirlo de un sitio que sí tiene cola algunas noches).

  if (prefs.groupKey === "grande" && club.vip_tables) {
    score += 15
    reasons.push(t("planPage.reasonVipGroups"))
  }

  if (prefs.vibeKey && VIBE_MUSIC_HINT[prefs.vibeKey] && styleMatches(club.music, VIBE_MUSIC_HINT[prefs.vibeKey])) {
    score += 12
    reasons.push(t("planPage.reasonMatchesVibe"))
  }

  return { score, reasons }
}

// El evento ocurre en esa fecha (un día suelto, o dentro de su rango si dura varios días).
function eventOnDate(event: any, dateStr: string): boolean {
  if (!event.date) return false
  if (event.date === dateStr) return true
  return !!event.date_end && event.date <= dateStr && dateStr <= event.date_end
}

// "Esta noche" cuenta hasta las 6:00 (a las 2 de la madrugada sigues en la noche de ayer), en hora de Madrid.
function planDateFor(offset: number): Date {
  const madrid = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Madrid" }))
  if (madrid.getHours() < 6) madrid.setDate(madrid.getDate() - 1)
  madrid.setHours(12, 0, 0, 0)
  madrid.setDate(madrid.getDate() + offset)
  return madrid
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function scoreEvent(event: any, prefs: Prefs, todayStr: string, t: (key: string) => string): { score: number; reasons: string[] } {
  let score = 0
  const reasons: string[] = []
  if (eventOnDate(event, todayStr)) {
    score += 40
    reasons.push(t("planPage.reasonTonight"))
  }
  if (prefs.musicSet.size > 0 && Array.from(prefs.musicSet).some((m) => styleMatches(event.music, m))) {
    score += 25
    reasons.push(t("planPage.reasonMusicMatch"))
  }
  const price = parseBudget(event.price)
  if (price === 0 || price <= prefs.budgetMax) {
    score += 15
    reasons.push(t("planPage.reasonBudget"))
  }
  if (event.featured) {
    score += 12
    reasons.push(t("planPage.reasonFeatured"))
  }
  return { score, reasons }
}

const GROUP_OPTIONS: { key: string; icon: LucideIcon }[] = [
  { key: "solo", icon: User },
  { key: "pareja", icon: Users },
  { key: "grupo", icon: UsersRound },
  { key: "grande", icon: PartyPopper },
]

const BUDGET_OPTIONS: { key: string; icon: LucideIcon; max: number; range: string }[] = [
  { key: "ahorro", icon: Coins, max: 15, range: "≤ 15 €" },
  { key: "moderado", icon: Wallet, max: 30, range: "15–30 €" },
  { key: "premium", icon: CreditCard, max: 60, range: "30–60 €" },
  { key: "sinlimite", icon: Gem, max: 9999, range: "60 €+" },
]

// "Pride" vivía aquí como un vibe más, pero marcaba el mismo "lgtbi: true" que el checkbox del
// paso final ("Priorizar ambiente LGTBI+ friendly") — el mismo filtro aparecía dos veces en el
// flujo (paso 3 y paso 7). Se deja un solo sitio para elegirlo: el checkbox del paso final.
const VIBE_PRESETS: { key: string; icon: LucideIcon; lgtbi?: boolean }[] = [
  { key: "fiesta", icon: Flame },
  { key: "chill", icon: Wine },
  { key: "under", icon: AudioWaveform },
  { key: "glam", icon: Sparkles },
  { key: "live", icon: Shuffle },
]

// Valores tal cual se guardan en la base de datos (venue_type, dresscode); las etiquetas se traducen.
const VENUE_TYPE_OPTIONS = [
  { value: "Discoteca", key: "venueClub" },
  { value: "Pub", key: "venuePub" },
  { value: "Bar musical", key: "venueMusicBar" },
  { value: "Coctelería", key: "venueCocktail" },
  { value: "Karaoke", key: "venueKaraoke" },
  { value: "Bar de billar", key: "venuePool" },
  { value: "Local", key: "venueLocal" },
]
const MUSIC_OPTIONS = STYLES.filter((s) => s.slug !== "electronica").map((s) => s.slug)
const DRESSCODE_OPTIONS = ["any", ...DRESS_CODES]

const TIME_WINDOWS: Record<string, { icon: LucideIcon; start: string }> = {
  early: { icon: Moon, start: "23:00" },
  peak: { icon: Flame, start: "00:30" },
  late: { icon: Sunrise, start: "02:30" },
  allnight: { icon: InfinityIcon, start: "23:30" },
}

type Stop = {
  id: string
  time: string
  kind: "event" | "club"
  // Qué parada es: «Evento», o el tipo de local («Pub», «Discoteca»…) o, si no lo tiene, «Primera/Segunda parada».
  label: string
  title: string
  subtitle: string
  reasons: string[]
  image: string | null
  href: string
  mapHref: string | null
  lat: number | null
  lng: number | null
  price: string | null
  // Metro/bus nocturno del local, si se han rellenado en su ficha.
  metroLines: string | null
  nightBuses: string | null
  // Sitio de comida o supermercado más cercano al local (de los datos ya cargados en Esenciales).
  nearbyEssential: { name: string; category: string; distance: string } | null
  // Índice de la parada de club (0 = primera, 1 = segunda), para «Otra opción».
  slot: 0 | 1 | null
}

// Planes de un toque (27/11/2026): cada uno pone de golpe varias preferencias. El plan se rehace al momento.
type PresetKey = "date" | "bday" | "latin" | "sunrise" | "cheap"
// 27/11/2026 (2.ª versión): tarjetas oscuras y sobrias con el icono en su color; los degradados de colores chillones de la
// primera versión desentonaban con el resto de la web.
const PRESETS: { key: PresetKey; icon: LucideIcon; acc: string }[] = [
  { key: "date", icon: Heart, acc: "#f9a8d4" },
  { key: "bday", icon: Cake, acc: "#fcd34d" },
  { key: "latin", icon: Music2, acc: "#fca5a5" },
  { key: "sunrise", icon: Sunrise, acc: "#fdba74" },
  { key: "cheap", icon: Coins, acc: "#6ee7b7" },
]

// Ruido estable por local y «tirada»: con la misma tirada el plan no baila al tocar cosas; «Otro plan» cambia la tirada.
function seededJitter(id: unknown, seed: number): number {
  const s = `${id}:${seed}`
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 125 // 0–8, como el Math.random() * 8 de antes
}

// Columnas que pide el plan (05/12/2026, aviso de Supabase por tráfico de salida). Antes pedía "*" de clubs, eventos y esenciales:
// también la galería de fotos y la descripción larga de cada local (más de 1 MB por visita) que el plan no enseña. Son todas las
// columnas menos esas pesadas y los datos internos. Si una columna nueva hace falta en el plan, hay que añadirla aquí.
const PLAN_CLUB_FIELDS =
  "id, name, slug, image, music, neighborhood, city, address, latitude, longitude, hidden, live_status, live_status_updated_at, queue, price, hours, open_days, trending, sold_out, age_min, lgtbi_friendly, swinger_friendly, metro_lines, night_buses, rating, google_rating, google_review_count, dress_code, verified, vip_tables, people, terrace, smoking_area, table_booking, venue_type, has_foosball, discount_info, free_entry_info, audience, cigarette_machine, darts, karaoke, live_music, latin_music, dj, dance_floor, cloakroom, food, shisha, wheelchair_accessible, sports_tv, hot_shows, cocktails, games, temporarily_closed, schedule_notices, birthdays, private_events, venue_rental, tickets_url, flash_promo, flash_promo_night"
const PLAN_EVENT_FIELDS =
  "id, title, slug, club_id, club_name, artist, music, date, date_end, start_time, end_time, price, price_tiers, ticket_url, image, featured, sold_out, address, latitude, longitude, vip_tables, recurring, google_rating"
const PLAN_ESSENTIAL_FIELDS = "id, name, category, latitude, longitude"

export default function PlanPage() {
  const { t, locale } = useLanguage()
  // Barcelona, o la ciudad que el admin tenga en vista previa (lib/previewCity.ts): el plan solo propone locales de esa ciudad.
  const city = useSelectedCity()
  const [clubs, setClubs] = useState<any[]>([])
  const [events, setEvents] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  // Sitios de comida y supermercados ya cargados para Esenciales: el más cercano a cada parada.
  const [nearbyEssentials, setNearbyEssentials] = useState<any[]>([])

  const [groupKey, setGroupKey] = useState("pareja")
  const [budgetKey, setBudgetKey] = useState("moderado")
  const [vibeKey, setVibeKey] = useState<string | null>(null)
  const [venueTypeSet, setVenueTypeSet] = useState<Set<string>>(new Set())
  const [musicSet, setMusicSet] = useState<Set<string>>(new Set())
  const [areaSet, setAreaSet] = useState<Set<string>>(new Set())
  const [zoneSel, setZoneSel] = useState("")
  const [dresscode, setDresscode] = useState("any")
  const [timeKey, setTimeKey] = useState<"early" | "peak" | "late" | "allnight">("peak")
  const [dayOffset, setDayOffset] = useState(0)
  const [lgtbi, setLgtbi] = useState(false)
  const [offers, setOffers] = useState(false)
  const [mature, setMature] = useState(false)
  const [preset, setPreset] = useState<PresetKey | null>(null)
  const [tuneOpen, setTuneOpen] = useState(false)

  // «Otro plan»: nueva tirada y no repetir los locales que ya se han enseñado con estas mismas preferencias.
  const [seed, setSeed] = useState(1)
  const [seenClubIds, setSeenClubIds] = useState<Set<string>>(new Set())
  // «Otra opción» en cada parada: cuántas veces se ha cambiado la primera y la segunda.
  const [swaps, setSwaps] = useState<[number, number]>([0, 0])
  const [maxPairKm, setMaxPairKm] = useState(DEFAULT_MAX_PAIR_KM)

  // Con sesión: se preseleccionan estilo y tipo de local según favoritos y visitas.
  const [userId, setUserId] = useState<string | null>(null)
  const [autoDetected, setAutoDetected] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id || null)
    })
    let alive = true
    const empty = Promise.resolve({ data: [] as any[] })
    Promise.all([
      fetchCityClubsFor(city, PLAN_CLUB_FIELDS).then((rows) => ({ data: rows as any[] })),
      // Eventos oculto (lib/featureFlags.ts): el plan solo propone clubs y esenciales.
      // Si falta alguna columna de la lista (no debería), se repite con todas, como antes.
      EVENTS_HIDDEN || city !== "barcelona"
        ? empty
        : (async () => {
            const ask = (cols: string) => supabase.from("events").select(cols).eq("hidden", false).order("date", { ascending: true })
            const res = await ask(PLAN_EVENT_FIELDS)
            return res.error ? await ask("*") : res
          })(),
      (async () => {
        const ask = (cols: string) => scopeToCity(supabase.from("essentials").select(cols).in("category", ["Food", "Supermarket"]), city)
        const res = await ask(PLAN_ESSENTIAL_FIELDS)
        return res.error ? await ask("*") : res
      })(),
    ]).then(([{ data: clubsData }, { data: eventsData }, { data: essentialsData }]) => {
      if (!alive) return
      setClubs((clubsData || []).filter((c: any) => cityOfClub(c) === city))
      setEvents((eventsData || []) as any[])
      setNearbyEssentials(essentialsOfCity(((essentialsData || []) as any[]).map(cleanEssential), city))
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [city])

  const nearestEssentialTo = (lat: number | null | undefined, lon: number | null | undefined) => {
    if (lat == null || lon == null) return null
    let best: any = null
    let bestDist = Infinity
    for (const e of nearbyEssentials) {
      if (e.latitude == null || e.longitude == null) continue
      const d = distanceInMeters(lat, lon, Number(e.latitude), Number(e.longitude))
      if (d < bestDist) {
        bestDist = d
        best = e
      }
    }
    if (!best || bestDist > 800) return null
    return { name: best.name as string, category: best.category as string, distance: formatDistance(bestDist) }
  }

  const areaOptions = useMemo(() => neighborhoodsOf(clubs.filter((c) => !zoneSel || zoneOf(c) === zoneSel)).slice(0, 12).map((n) => n.name), [clubs, zoneSel])

  useEffect(() => {
    if (!userId || clubs.length === 0) return
    if (musicSet.size > 0 || venueTypeSet.size > 0 || areaSet.size > 0) return
    const detect = async () => {
      const [{ data: favData }, { data: visitData }] = await Promise.all([
        supabase.from("favorites").select("item_id").eq("user_id", userId).eq("item_type", "club"),
        supabase.from("analytics").select("item_id").eq("user_id", userId).eq("item_type", "club").eq("event_type", "page_view").limit(30),
      ])
      const ids = new Set<string>([...(favData || []).map((f: any) => String(f.item_id)), ...(visitData || []).map((v: any) => String(v.item_id))])
      if (ids.size === 0) return
      const history = clubs.filter((c) => ids.has(String(c.id)))
      if (history.length === 0) return
      const top = (options: string[], matches: (c: any, opt: string) => boolean) => {
        const counts: Record<string, number> = {}
        history.forEach((c) => options.forEach((opt) => matches(c, opt) && (counts[opt] = (counts[opt] || 0) + 1)))
        return Object.entries(counts).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 2)
      }
      const topMusic = top(MUSIC_OPTIONS, (c, opt) => styleMatches(c.music, opt))
      const topVenue = top(VENUE_TYPE_OPTIONS.map((v) => v.value), (c, opt) => c.venue_type === opt)
      if (topMusic.length === 0 && topVenue.length === 0) return
      if (topMusic.length > 0) setMusicSet(new Set(topMusic))
      if (topVenue.length > 0) setVenueTypeSet(new Set(topVenue))
      setAutoDetected(true)
    }
    detect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, clubs])

  const budgetMax = BUDGET_OPTIONS.find((b) => b.key === budgetKey)?.max ?? 9999
  const planDate = planDateFor(dayOffset)
  const todayStr = dateKey(planDate)
  const todayFormatted = cap(planDate.toLocaleDateString(toDateLocale(locale), { weekday: "long", day: "numeric", month: "long" }))

  // Al cambiar cualquier preferencia, el plan empieza de cero (sin locales vistos ni cambios de parada).
  const prefsKey = [groupKey, budgetKey, vibeKey, [...venueTypeSet].sort().join("/"), [...musicSet].sort().join("/"), [...areaSet].sort().join("/"), zoneSel, dresscode, timeKey, dayOffset, lgtbi, offers, mature].join("|")
  useEffect(() => {
    setSeenClubIds(new Set())
    setSwaps([0, 0])
    setMaxPairKm(DEFAULT_MAX_PAIR_KM)
  }, [prefsKey])

  // Analítica: una fila por combinación de filtros, cuando la persona deja de tocar (antes, una por plan generado).
  useEffect(() => {
    if (loading) return
    const parts: string[] = []
    if (venueTypeSet.size > 0) parts.push(`tipo:${Array.from(venueTypeSet).join("/")}`)
    if (musicSet.size > 0) parts.push(`musica:${Array.from(musicSet).join("/")}`)
    if (areaSet.size > 0) parts.push(`zona:${Array.from(areaSet).join("/")}`)
    if (dresscode !== "any") parts.push(`dresscode:${dresscode}`)
    if (preset) parts.push(`plan:${preset}`)
    if (parts.length === 0) return
    const id = setTimeout(() => track("filter_used", { itemType: "plan", itemName: parts.join(" | ") }), 2500)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsKey, preset, loading])

  const styleLabel = (slug: string) => cap(t(`areas.style.${slug}`))
  const dressLabel = (d: string) => (d === "any" ? t("planPage.dressAny") : dressCodeLabel(d, t))
  const venueLabel = (v: string | null | undefined) => {
    const o = VENUE_TYPE_OPTIONS.find((x) => x.value === v)
    return o ? t(`planPage.${o.key}`) : null
  }

  // Cualquier cambio a mano deja de ser «el plan de un toque».
  const manual = <T,>(fn: (v: T) => void) => (v: T) => {
    setPreset(null)
    fn(v)
  }

  const applyPreset = (key: PresetKey) => {
    if (preset === key) return
    setPreset(key)
    setVibeKey(null)
    setVenueTypeSet(new Set())
    setMusicSet(new Set())
    setOffers(false)
    setBudgetKey("moderado")
    if (key === "date") {
      setGroupKey("pareja")
      setVibeKey("chill")
      setVenueTypeSet(new Set(["Coctelería", "Bar musical"].filter((v) => clubs.some((c) => c.venue_type === v))))
      setTimeKey("early")
    } else if (key === "bday") {
      setGroupKey("grupo")
      setVibeKey("fiesta")
      setMusicSet(new Set(["comercial", "reggaeton"]))
      setTimeKey("peak")
    } else if (key === "latin") {
      setVibeKey("fiesta")
      setMusicSet(new Set(["latina", "reggaeton"]))
      setTimeKey("peak")
    } else if (key === "sunrise") {
      setVibeKey("under")
      setMusicSet(new Set(["techno", "house"]))
      setVenueTypeSet(new Set(["Discoteca"]))
      setTimeKey("late")
    } else if (key === "cheap") {
      setBudgetKey("ahorro")
      setOffers(clubs.some((c) => hasOffer(c)))
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------
  // EL PLAN: se calcula al momento con las preferencias de arriba (antes había 7 pasos y una animación de «cargando»).
  // ---------------------------------------------------------------------------------------------------------------------
  const plan = useMemo(() => {
    if (loading) return null
    const prefs: Prefs = { groupKey, budgetMax, vibeKey, musicSet, areaSet, venueTypeSet, dresscode, lgtbi, mature, offers }
    const dow = planDate.getDay()
    const hideLgtbi = !prefs.lgtbi
    const normName = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim()
    const lgtbiVenueNames = new Set(clubs.filter((c) => c.lgtbi_friendly === true).map((c) => normName(c.name)))
    const isLgtbiEvent = (e: any) =>
      lgtbiVenueNames.has(normName(e.club_name)) || /\b(lgtb|lgbt|gay|queer|orgullo|pride)/i.test(String(e.title ?? ""))
    // Los clubs swinger no entran nunca en un plan: aquí no hay opción para pedirlos (28/11/2026). Tampoco sus eventos.
    const swingerVenueNames = new Set(clubs.filter((c) => c.swinger_friendly === true).map((c) => normName(c.name)))
    const baseClubFilters = (c: any) =>
      !c.sold_out &&
      c.temporarily_closed !== true &&
      c.swinger_friendly !== true &&
      clubOpensOn(c.hours, c.open_days, dow) !== false &&
      !(hideLgtbi && c.lgtbi_friendly === true)
    const score = (list: any[]) =>
      list
        .map((c) => ({ ...c, ...scoreClub(c, prefs, t) }))
        .map((c) => ({ ...c, sortScore: c.score + seededJitter(c.id, seed) }))
        .sort((a, b) => b.sortScore - a.sortScore)

    let zoneFallback = false
    let allScoredClubs = score(clubs.filter(baseClubFilters).filter((c) => !zoneSel || zoneOf(c) === zoneSel))
    if (zoneSel && allScoredClubs.length === 0) {
      zoneFallback = true
      allScoredClubs = score(clubs.filter(baseClubFilters))
    }

    // Lo que la persona elige MANDA (27/11/2026). Antes la música, el tipo de local, el barrio y el presupuesto solo sumaban
    // o restaban puntos, y con el empujón de «pub primero, discoteca después» y el de cercanía podía salir un pub de rock
    // habiendo pedido techno. Ahora son filtros de verdad: solo entran los locales que cumplen todo. Si con todo no quedan
    // al menos 2, se va soltando por orden (primero el presupuesto, luego el barrio, luego el tipo de local y al final la
    // música) y se avisa en el resultado.
    const wantMusic = (c: any) => prefs.musicSet.size === 0 || Array.from(prefs.musicSet).some((m) => styleMatches(c.music, m))
    const wantVenue = (c: any) => prefs.venueTypeSet.size === 0 || (!!c.venue_type && prefs.venueTypeSet.has(c.venue_type))
    const wantArea = (c: any) => prefs.areaSet.size === 0 || (!!c.neighborhood && prefs.areaSet.has(c.neighborhood))
    const wantBudget = (c: any) => {
      const p = parseBudget(c.price)
      return p === 0 || p <= prefs.budgetMax
    }
    const steps = [
      [wantMusic, wantVenue, wantArea, wantBudget],
      [wantMusic, wantVenue, wantArea],
      [wantMusic, wantVenue],
      [wantMusic],
      [],
    ]
    const matchAt = (k: number) => allScoredClubs.filter((c) => steps[k].every((f) => f(c)))
    // k1: el nivel más estricto con al menos 1 local; k2: con al menos 2 (hacen falta dos paradas). Los que cumplen TODO
    // van delante con mucha ventaja; los del nivel k2 solo rellenan la parada que falte.
    let k1 = steps.length - 1
    let k2 = steps.length - 1
    for (let k = steps.length - 1; k >= 0; k--) {
      const n = matchAt(k).length
      if (n >= 1) k1 = k
      if (n >= 2) k2 = k
    }
    const primary = matchAt(k1)
    const primaryIds = new Set(primary.map((c) => c.id))
    const secondary = primary.length >= 2 ? [] : matchAt(k2).filter((c) => !primaryIds.has(c.id))
    if (primary.length + secondary.length > 0) {
      allScoredClubs = [...primary.map((c) => ({ ...c, sortScore: c.sortScore + 200 })), ...secondary].sort((a, b) => b.sortScore - a.sortScore)
    }
    // Solo se avisa si de verdad se ha soltado algo que la persona había elegido.
    const kUsed = primary.length >= 2 ? k1 : k2
    const relaxed = [
      kUsed >= 1 && prefs.budgetMax < 9999,
      kUsed >= 2 && prefs.areaSet.size > 0,
      kUsed >= 3 && prefs.venueTypeSet.size > 0,
      kUsed >= 4 && prefs.musicSet.size > 0,
    ].some(Boolean)
    const fresh = (pool: any[]) => {
      const f = pool.filter((c) => !seenClubIds.has(String(c.id)))
      return f.length > 0 ? f : pool
    }

    const scoredEvents = events
      .filter((e) => !e.sold_out && !(hideLgtbi && isLgtbiEvent(e)) && !swingerVenueNames.has(normName(e.club_name)))
      .filter((e) => zoneFallback || !zoneSel || zoneOf(e) === zoneSel)
      .map((e) => ({ ...e, ...scoreEvent(e, prefs, todayStr, t) }))
      .sort((a, b) => b.score - a.score)
    const onThatNight = scoredEvents.filter((e) => eventOnDate(e, todayStr))
    const tonightEvent = onThatNight[0]
    const upcoming = onThatNight.slice(1, 4)

    const win = TIME_WINDOWS[timeKey]
    const earlyCursor = tonightEvent ? addMinutes(tonightEvent.start_time || win.start, 120) : win.start
    const lateCursor = addMinutes(earlyCursor, 120)
    const openAt = (pool: any[], absMinutes: number) => pool.filter((c) => clubOpenAtAbsMinutes(c.hours, absMinutes) !== false)
    const earlyPool = fresh(openAt(allScoredClubs, toAbsMinutes(earlyCursor)))
    const latePool = fresh(openAt(allScoredClubs, toAbsMinutes(lateCursor)))

    const nearbyPair = earlyPool.length > 0 && latePool.length > 0 ? pickNearbyClubPair(earlyPool, latePool, maxPairKm, prefs.venueTypeSet.size === 0) : null
    let top: any = nearbyPair ? nearbyPair[0] : (earlyPool[0] ?? allScoredClubs[0])
    let second: any = nearbyPair ? nearbyPair[1] : (latePool.find((c) => c.id !== top?.id) ?? allScoredClubs.find((c) => c.id !== top?.id))

    // «Otra opción» en una parada: la siguiente del mismo grupo de candidatos, priorizando las cercanas a la otra parada.
    const nearTo = (pool: any[], other: any) =>
      other?.latitude != null
        ? [...pool].sort((a, b) => {
            const da = a.latitude != null ? distanceKm(a.latitude, a.longitude, other.latitude, other.longitude) : 99
            const db = b.latitude != null ? distanceKm(b.latitude, b.longitude, other.latitude, other.longitude) : 99
            return (da > maxPairKm ? 1 : 0) - (db > maxPairKm ? 1 : 0) || b.sortScore - a.sortScore
          })
        : pool
    if (swaps[0] > 0 && top) {
      const cands = nearTo(earlyPool.filter((c) => c.id !== second?.id), second)
      if (cands.length > 0) top = cands[swaps[0] % cands.length]
    }
    if (swaps[1] > 0 && second) {
      const cands = nearTo(latePool.filter((c) => c.id !== top?.id), top)
      if (cands.length > 0) second = cands[swaps[1] % cands.length]
    }

    const bothHaveCoords = !!top && !!second && top.latitude != null && second.latitude != null
    const farApart = bothHaveCoords && distanceKm(top.latitude, top.longitude, second.latitude, second.longitude) > maxPairKm

    const rest = allScoredClubs.filter((c) => c.id !== top?.id && c.id !== second?.id)
    const close = top ? rest.filter((c) => c.neighborhood === top.neighborhood || (dressCodeOf(top) && dressCodeOf(c) === dressCodeOf(top))) : []
    const alternatives = [...close, ...rest.filter((c) => !close.includes(c))].slice(0, 6)

    const stops: Stop[] = []
    if (tonightEvent) {
      stops.push({
        id: `event-${tonightEvent.id}`,
        time: tonightEvent.start_time || win.start,
        kind: "event",
        label: t("planPage.stopEvent"),
        title: tonightEvent.title,
        subtitle: tonightEvent.club_name || t("planPage.specialEvent"),
        reasons: (tonightEvent.reasons?.length ? tonightEvent.reasons : [t("planPage.reasonTonight")]).slice(0, 3),
        image: tonightEvent.image,
        href: `/event/${tonightEvent.slug || createSlug(tonightEvent.title)}`,
        mapHref: tonightEvent.latitude && tonightEvent.longitude ? `/map?type=events&id=${tonightEvent.id}` : null,
        lat: tonightEvent.latitude != null ? Number(tonightEvent.latitude) : null,
        lng: tonightEvent.longitude != null ? Number(tonightEvent.longitude) : null,
        price: tonightEvent.price || null,
        metroLines: tonightEvent.metro_lines || null,
        nightBuses: tonightEvent.night_buses || null,
        nearbyEssential: nearestEssentialTo(tonightEvent.latitude, tonightEvent.longitude),
        slot: null,
      })
    }
    for (const [i, club] of [top, second].entries()) {
      if (!club) continue
      stops.push({
        id: `club-${club.id}`,
        time: i === 0 ? earlyCursor : lateCursor,
        kind: "club",
        label: venueLabel(club.venue_type) || t(i === 0 ? "planPage.stopFirst" : "planPage.stopSecond"),
        title: club.name,
        subtitle: club.neighborhood || otherCityName(club) || "Barcelona",
        reasons: (club.reasons || []).slice(0, 3),
        image: club.image,
        href: `/clubs/${club.slug || createSlug(club.name)}`,
        mapHref: club.latitude && club.longitude ? `/map?type=clubs&id=${club.id}` : null,
        lat: club.latitude != null ? Number(club.latitude) : null,
        lng: club.longitude != null ? Number(club.longitude) : null,
        price: club.price || null,
        metroLines: club.metro_lines || null,
        nightBuses: club.night_buses || null,
        nearbyEssential: nearestEssentialTo(club.latitude, club.longitude),
        slot: i as 0 | 1,
      })
    }
    return { stops, alternatives, upcoming, farApart, zoneFallback, relaxed }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, clubs, events, nearbyEssentials, prefsKey, seed, seenClubIds, swaps, maxPairKm, t])

  const stops = plan?.stops ?? []
  const alternatives = plan?.alternatives ?? []
  const otherEvents = plan?.upcoming ?? []
  const noResults = !!plan && stops.length === 0

  // Tramos andando entre paradas seguidas.
  const legs = stops.slice(1).map((s, i) => {
    const a = stops[i]
    if (a.lat == null || a.lng == null || s.lat == null || s.lng == null) return null
    return distanceInMeters(a.lat, a.lng, s.lat, s.lng)
  })
  const walkTotal = legs.reduce<number>((sum, m) => sum + (m != null && m <= 2000 ? walkingMinutes(m) : 0), 0)
  const last = stops[stops.length - 1]

  // Ruta en Google Maps, andando, con todas las paradas.
  const withCoords = stops.filter((s) => s.lat != null && s.lng != null)
  const mapsHref =
    withCoords.length >= 2
      ? `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=${withCoords[0].lat},${withCoords[0].lng}&destination=${withCoords[withCoords.length - 1].lat},${withCoords[withCoords.length - 1].lng}${
          withCoords.length > 2 ? `&waypoints=${withCoords.slice(1, -1).map((s) => `${s.lat},${s.lng}`).join("|")}` : ""
        }`
      : null

  const anotherPlan = () => {
    setSeenClubIds((prev) => {
      const next = new Set(prev)
      stops.forEach((s) => s.kind === "club" && next.add(s.id.replace(/^club-/, "")))
      return next
    })
    setSwaps([0, 0])
    setSeed((n) => n + 1)
    // Analítica: solo se admiten tipos de evento conocidos (supabase/128): se anota como «filter_used» con la acción.
    track("filter_used", { itemType: "plan", itemName: "accion:otro_plan" })
  }
  const swapStop = (slot: 0 | 1) => {
    setSwaps((s) => (slot === 0 ? [s[0] + 1, s[1]] : [s[0], s[1] + 1]))
    track("filter_used", { itemType: "plan", itemName: `accion:otra_opcion_${slot + 1}` })
  }

  const resetFilters = () => {
    setPreset(null)
    setGroupKey("pareja")
    setBudgetKey("moderado")
    setVibeKey(null)
    setVenueTypeSet(new Set())
    setMusicSet(new Set())
    setAreaSet(new Set())
    setZoneSel("")
    setDresscode("any")
    setTimeKey("peak")
    setLgtbi(false)
    setMature(false)
    setOffers(false)
    setDayOffset(0)
  }

  const venueTypeOptions = VENUE_TYPE_OPTIONS.filter((v) => venueTypeSet.has(v.value) || optionsWithData([v.value], clubs, (c, o) => c.venue_type === o).length > 0)
  const musicOptions = MUSIC_OPTIONS.filter((m) => musicSet.has(m) || optionsWithData([m], clubs, (c, o) => styleMatches(c.music, o)).length > 0)
  const dresscodeOptions = DRESSCODE_OPTIONS.filter((d) => d === "any" || d === dresscode || optionsWithData([d], clubs, (c, o) => dressCodeOf(c) === o).length > 0)
  const anyOffers = clubs.some((c) => hasOffer(c))
  const tunedCount = venueTypeSet.size + areaSet.size + (zoneSel ? 1 : 0) + (dresscode !== "any" ? 1 : 0) + (lgtbi ? 1 : 0) + (mature ? 1 : 0) + (offers ? 1 : 0) + (vibeKey ? 1 : 0)

  return (
    <>
      <Header />
      <main className="relative isolate min-h-screen bg-night pb-40 text-ink" style={PLAN_BACKDROP_STYLE}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[760px]" style={PLAN_OWL_STYLE} />

        {/* Cabecera */}
        <section className="relative mx-auto max-w-6xl px-4 pb-2 pt-8 sm:px-6 sm:pt-12">
          <div className="flex items-start gap-4">
            <NocOwl size={64} pose="plan" className="relative mt-1 hidden shrink-0 sm:block" />
            <div>
              <h1 className="neon-brand font-display text-[2.3rem] leading-[1.04] sm:text-6xl">{t("nav.plan")}</h1>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-zinc-300">{t("planPage.liveSubtitle")}</p>
            </div>
          </div>

          {/* Planes de un toque */}
          <div className="pl-presets mt-6" role="group" aria-label={t("planPage.presetsLabel")}>
            {PRESETS.map((p) => {
              const I = p.icon
              const on = preset === p.key
              return (
                <button key={p.key} type="button" onClick={() => applyPreset(p.key)} aria-pressed={on} className={`pl-preset ${on ? "is-on" : ""}`} style={{ "--acc": p.acc } as CSSProperties}>
                  <span className="pl-preset-ico">
                    <I size={19} aria-hidden="true" />
                  </span>
                  <span className="mt-auto block">
                    <span className="block text-[15px] font-bold leading-tight text-white">{t(`planPage.preset_${p.key}`)}</span>
                    <span className="mt-0.5 block text-xs text-zinc-400">{t(`planPage.preset_${p.key}_desc`)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {loading ? (
          <p className="mt-10 text-center text-sm text-zinc-300">{t("common.loading")}</p>
        ) : (
          <div className="mx-auto mt-6 grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
            {/* LA MESA DE MEZCLAS: lo que te apetece, todo a la vista */}
            <section className="pl-mixer lg:sticky lg:top-20" aria-label={t("planPage.mixLabel")}>
              {autoDetected && <p className="mb-3 rounded-ctl bg-brand/10 px-3 py-2 text-xs text-brand-soft">{t("planPage.autoDetectedNote")}</p>}

              <div className="pl-row">
                <p className="pl-lab">{t("planPage.mixWho")}</p>
                <div className="pl-chips">
                  {GROUP_OPTIONS.map((g) => (
                    <button key={g.key} type="button" onClick={() => manual(setGroupKey)(g.key)} aria-pressed={groupKey === g.key} className={`pl-chip ${groupKey === g.key ? "is-on" : ""}`}>
                      {t(`planPage.group_${g.key}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pl-row">
                <p className="pl-lab">{t("planPage.mixMusic")}</p>
                <div className="pl-chips">
                  <button type="button" onClick={() => manual(setMusicSet)(new Set())} aria-pressed={musicSet.size === 0} className={`pl-chip ${musicSet.size === 0 ? "is-on" : ""}`}>
                    {t("planPage.anyMusic")}
                  </button>
                  {musicOptions.map((m) => (
                    <button key={m} type="button" onClick={() => manual(setMusicSet)(toggleInSet(musicSet, m))} aria-pressed={musicSet.has(m)} className={`pl-chip ${musicSet.has(m) ? "is-on" : ""}`}>
                      {styleLabel(m)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pl-row">
                <p className="pl-lab">
                  {t("planPage.mixBudget")}
                  <span className="text-brand-soft">{BUDGET_OPTIONS.find((b) => b.key === budgetKey)?.range}</span>
                </p>
                <div className="pl-seg pl-seg-4">
                  {BUDGET_OPTIONS.map((b) => (
                    <button key={b.key} type="button" onClick={() => manual(setBudgetKey)(b.key)} aria-pressed={budgetKey === b.key} className={budgetKey === b.key ? "is-on" : ""}>
                      {t(`planPage.budget_${b.key}`)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pl-row">
                <p className="pl-lab">{t("planPage.mixWhen")}</p>
                <div className="pl-chips">
                  {[0, 1, 2, 3, 4, 5, 6].map((off) => {
                    const d = planDateFor(off)
                    const label = off === 0 ? t("nav.tonight") : off === 1 ? t("planPage.tomorrow") : cap(d.toLocaleDateString(toDateLocale(locale), { weekday: "short", day: "numeric" }))
                    return (
                      <button key={off} type="button" onClick={() => manual(setDayOffset)(off)} aria-pressed={dayOffset === off} className={`pl-chip ${dayOffset === off ? "is-on" : ""}`}>
                        {label}
                      </button>
                    )
                  })}
                </div>
                <div className="pl-seg pl-seg-4 mt-2">
                  {(Object.keys(TIME_WINDOWS) as (typeof timeKey)[]).map((k) => (
                    <button key={k} type="button" onClick={() => manual(setTimeKey)(k)} aria-pressed={timeKey === k} className={timeKey === k ? "is-on" : ""}>
                      {t(`planPage.time_${k}`)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Afinar: lo que se usa menos, plegado */}
              <button type="button" onClick={() => setTuneOpen((o) => !o)} aria-expanded={tuneOpen} className="pl-tune">
                <SlidersHorizontal size={16} aria-hidden="true" />
                <span className="min-w-0 flex-1 text-left">{t("planPage.tune")}</span>
                {tunedCount > 0 && <span className="pl-count">{tunedCount}</span>}
                <ChevronDown size={18} aria-hidden="true" className={`transition-transform ${tuneOpen ? "rotate-180" : ""}`} />
              </button>
              {tuneOpen && (
                <div className="mt-3 space-y-4">
                  <div>
                    <p className="pl-lab">{t("planPage.stepVibe")}</p>
                    <div className="pl-chips pl-wrap">
                      {VIBE_PRESETS.filter((v) => v.key !== "live").map((v) => (
                        <button key={v.key} type="button" onClick={() => manual(setVibeKey)(vibeKey === v.key ? null : v.key)} aria-pressed={vibeKey === v.key} className={`pl-chip ${vibeKey === v.key ? "is-on" : ""}`}>
                          {t(`planPage.vibe_${v.key}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {venueTypeOptions.length > 0 && (
                    <div>
                      <p className="pl-lab">{t("planPage.stepVenueType")}</p>
                      <div className="pl-chips pl-wrap">
                        {venueTypeOptions.map((v) => (
                          <button key={v.value} type="button" onClick={() => manual(setVenueTypeSet)(toggleInSet(venueTypeSet, v.value))} aria-pressed={venueTypeSet.has(v.value)} className={`pl-chip ${venueTypeSet.has(v.value) ? "is-on" : ""}`}>
                            {t(`planPage.${v.key}`)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="pl-lab">{t("planPage.stepArea")}</p>
                    {zonesPresent(clubs).length > 1 && (
                      <div className="pl-chips pl-wrap mb-2">
                        {["", ...zonesPresent(clubs)].map((z) => (
                          <button key={z || "all"} type="button" onClick={() => { setPreset(null); setZoneSel(z); setAreaSet(new Set()) }} aria-pressed={zoneSel === z} className={`pl-chip ${zoneSel === z ? "is-on" : ""}`}>
                            {z === "" ? t("essentialsPage.allArea") : z}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="pl-chips pl-wrap">
                      {areaOptions.map((a) => (
                        <button key={a} type="button" onClick={() => manual(setAreaSet)(toggleInSet(areaSet, a))} aria-pressed={areaSet.has(a)} className={`pl-chip ${areaSet.has(a) ? "is-on" : ""}`}>
                          {a}
                        </button>
                      ))}
                    </div>
                  </div>
                  {dresscodeOptions.length > 1 && (
                    <div>
                      <p className="pl-lab">{t("planPage.dresscode")}</p>
                      <div className="pl-chips pl-wrap">
                        {dresscodeOptions.map((d) => (
                          <button key={d} type="button" onClick={() => manual(setDresscode)(d)} aria-pressed={dresscode === d} className={`pl-chip ${dresscode === d ? "is-on" : ""}`}>
                            {dressLabel(d)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="space-y-2">
                    {[
                      { on: lgtbi, set: setLgtbi, label: t("planPage.lgtbiPriority"), show: true },
                      { on: mature, set: setMature, label: t("planPage.mature"), show: true },
                      { on: offers, set: setOffers, label: t("planPage.offersPriority"), show: anyOffers },
                    ]
                      .filter((x) => x.show)
                      .map((x) => (
                        <label key={x.label} className="pl-toggle">
                          <input type="checkbox" checked={x.on} onChange={(e) => manual(x.set)(e.target.checked)} className="h-4 w-4 accent-[#7c5cff]" />
                          {x.label}
                        </label>
                      ))}
                  </div>
                </div>
              )}
            </section>

            {/* EL RESULTADO: la noche como una línea de metro */}
            <section id="results" className="min-w-0 scroll-mt-20" aria-live="polite">
              {noResults ? (
                <div className="rounded-card border border-white/10 bg-surface px-6 py-16 text-center">
                  <p className="text-lg font-semibold text-ink">{t("planPage.noResultsTitle")}</p>
                  <p className="mt-2 text-sm text-zinc-400">{t("planPage.noResultsSubtitle")}</p>
                  <button type="button" onClick={resetFilters} className="btn-pill btn-primary mt-6 px-6 py-3 text-sm">
                    {t("planPage.removeFilters")}
                  </button>
                </div>
              ) : (
                <div className="space-y-8">
                {/* La ruta y, al lado, el mapa y las acciones. Van en su propia rejilla para que la columna fija de la derecha
                    no se monte encima de «Otras opciones» al bajar (27/11/2026). */}
                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <h2 className="font-display text-2xl leading-tight text-white sm:text-3xl">{t("planPage.routeTitle")}</h2>
                        <p className="mt-1 text-sm text-zinc-400">
                          {todayFormatted} ·{" "}
                          {t("planPage.routeMeta").replace("{n}", String(stops.length)).replace("{min}", String(walkTotal))}
                        </p>
                      </div>
                    </div>
                    {plan?.zoneFallback && <p className="mt-3 rounded-ctl border border-white/10 bg-white/5 px-4 py-2.5 text-xs text-zinc-300">{t("planPage.zoneFallbackNote")}</p>}
                    {plan?.relaxed && <p className="mt-3 rounded-ctl border border-warn/30 bg-warn/10 px-4 py-2.5 text-xs text-zinc-200">{t("planPage.relaxedNote")}</p>}
                    {plan?.farApart && maxPairKm < EXPANDED_MAX_PAIR_KM && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-ctl border border-white/10 bg-white/5 px-4 py-2.5">
                        <p className="text-xs text-zinc-300">{t("planPage.farApartNote")}</p>
                        <button type="button" onClick={() => setMaxPairKm(EXPANDED_MAX_PAIR_KM)} className="shrink-0 text-xs font-semibold text-brand-soft underline-offset-4 hover:underline">
                          {t("planPage.expandRangeCta")}
                        </button>
                      </div>
                    )}

                    <ol className="pl-route mt-5">
                      {stops.map((stop, i) => (
                        <li key={stop.id} className="pl-stop">
                          <span aria-hidden="true" className={`pl-dot ${stop.kind === "event" ? "is-event" : i === stops.length - 1 ? "is-last" : ""}`} />
                          <p className="pl-time">
                            {stop.time} <span className="pl-kind">{stop.label}</span>
                          </p>
                          <div className="pl-card">
                            <Link href={stop.href} className="pl-photo" aria-label={stop.title}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={stop.image || FALLBACK_IMAGE} alt="" loading="lazy" onError={(e) => { if (!e.currentTarget.src.startsWith("data:")) e.currentTarget.src = FALLBACK_IMAGE }} />
                            </Link>
                            <div className="min-w-0 p-3.5 sm:p-4">
                              <Link href={stop.href} className="line-clamp-2 block text-lg font-bold leading-tight text-ink hover:underline">
                                {stop.title}
                              </Link>
                              <p className="mt-1 text-sm text-zinc-300">
                                {stop.subtitle}
                                {stop.price ? ` · ${stop.price}` : ""}
                              </p>
                              {stop.reasons.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {stop.reasons.map((r) => (
                                    <span key={r} className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[11.5px] font-semibold text-zinc-200">
                                      {r}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {stop.nearbyEssential && (
                                <p className="mt-2 flex items-center gap-1.5 text-xs text-zinc-300">
                                  {stop.nearbyEssential.category === "Supermarket" ? <ShoppingCart size={13} className="text-brand-soft" /> : <UtensilsCrossed size={13} className="text-brand-soft" />}
                                  {stop.nearbyEssential.name} · {stop.nearbyEssential.distance}
                                </p>
                              )}
                              {stop.slot != null && (
                                <button type="button" onClick={() => swapStop(stop.slot as 0 | 1)} className="pl-swap">
                                  <RefreshCw size={13} aria-hidden="true" /> {t("planPage.swap")}
                                </button>
                              )}
                            </div>
                          </div>
                          {i < legs.length && legs[i] != null && (
                            <p className="pl-walk">
                              <Footprints size={13} aria-hidden="true" />
                              {(legs[i] as number) <= 2000
                                ? t("planPage.walk").replace("{n}", String(walkingMinutes(legs[i] as number)))
                                : t("planPage.farWalk").replace("{d}", formatDistance(legs[i] as number))}
                            </p>
                          )}
                        </li>
                      ))}
                      {/* Vuelta a casa */}
                      {last && (
                        <li className="pl-stop">
                          <span aria-hidden="true" className="pl-dot is-home" />
                          <p className="pl-time">
                            <span className="pl-kind is-home">{t("planPage.homeTitle")}</span>
                          </p>
                          <Link href={city === "barcelona" ? "/nitbus" : "/essentials"} className="pl-home">
                            <span className="pl-n">{last.nightBuses ? "N" : <Bus size={16} aria-hidden="true" />}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-bold text-ink">
                                {last.nightBuses ? t("planPage.homeBus").replace("{lines}", last.nightBuses) : t("planPage.homeFallback")}
                              </span>
                              {last.metroLines && (
                                <span className="mt-0.5 flex items-center gap-1 text-xs text-sky-200/80">
                                  <TrainFront size={12} aria-hidden="true" /> {t("planPage.homeMetro").replace("{lines}", last.metroLines)}
                                </span>
                              )}
                            </span>
                            <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-sky-200/70" />
                          </Link>
                        </li>
                      )}
                    </ol>
                  </div>

                  {/* Al lado: el croquis de la ruta y las acciones */}
                  <aside className="space-y-3 xl:sticky xl:top-20">
                    {withCoords.length >= 2 && <RouteSketch stops={withCoords} label={t("planPage.sketch")} />}
                    {mapsHref && (
                      <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="pl-side-btn" onClick={() => track("filter_used", { itemType: "plan", itemName: "accion:ruta_google_maps" })}>
                        <MapIcon size={16} aria-hidden="true" /> {t("planPage.openRoute")}
                      </a>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <SharePlanButton
                        title={t("planPage.shareTitle").replace("{date}", todayFormatted)}
                        stops={stops.map((st) => ({ kind: st.kind, title: st.title, subtitle: st.subtitle, time: st.time, image: st.image, href: st.href }))}
                        className="pl-share"
                        label={t("planPage.sendGroup")}
                      />
                      <button type="button" onClick={anotherPlan} className="btn-pill bg-white py-3.5 text-sm font-bold text-[#0a0910] transition hover:bg-zinc-200">
                        {t("planPage.redoPlan")}
                      </button>
                    </div>
                    <PlanPollButton
                      title={t("planPoll.title")}
                      candidates={pollCandidates([
                        stops.map((st) => ({ kind: st.kind, title: st.title, subtitle: st.subtitle, image: st.image, href: st.href })),
                        alternatives.map((club) => ({
                          kind: "club" as const,
                          title: club.name,
                          subtitle: club.neighborhood || otherCityName(club) || "Barcelona",
                          image: club.image,
                          href: `/clubs/${club.slug || createSlug(club.name)}`,
                        })),
                      ])}
                    />
                  </aside>
                </div>

                  {alternatives.length > 0 && (
                    <div className="min-w-0">
                      <h2 className="mb-3 text-lg font-semibold">{t("planPage.otherGems")}</h2>
                      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
                        {alternatives.map((club) => (
                          <Link key={club.id} href={`/clubs/${club.slug || createSlug(club.name)}`} className="w-44 shrink-0 overflow-hidden rounded-card border border-white/10 bg-surface transition hover:border-white/25">
                            <div className="h-28 overflow-hidden">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={club.image || FALLBACK_IMAGE} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => { if (!e.currentTarget.src.startsWith("data:")) e.currentTarget.src = FALLBACK_IMAGE }} />
                            </div>
                            <div className="p-3">
                              <p className="truncate text-sm font-semibold text-ink">{club.name}</p>
                              <p className="truncate text-xs text-zinc-300">{club.neighborhood || otherCityName(club) || "Barcelona"}</p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {otherEvents.length > 0 && (
                    <div className="min-w-0">
                      <h2 className="mb-3 text-lg font-semibold">{t("planPage.upcomingEventsForYou")}</h2>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {otherEvents.map((event) => (
                          <Link key={event.id} href={`/event/${event.slug || createSlug(event.title)}`} className="flex items-center gap-4 rounded-card border border-white/10 bg-surface p-3 transition hover:border-white/25">
                            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-ctl">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={event.image || FALLBACK_IMAGE} alt="" className="h-full w-full object-cover" onError={(e) => { if (!e.currentTarget.src.startsWith("data:")) e.currentTarget.src = FALLBACK_IMAGE }} />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-ink">{event.title}</p>
                              <p className="text-xs text-zinc-400">
                                {event.date ? cap(new Date(`${event.date}T12:00:00`).toLocaleDateString(toDateLocale(locale), { weekday: "short", day: "numeric", month: "short" })) : t("eventPage.dateTbc")}
                                {event.price ? ` · ${event.price}` : ""}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
      <BottomNav />
    </>
  )
}

// Minimapa de la ruta (27/11/2026, 2.ª versión): una imagen del mapa de verdad (Mapbox Static Images, el mismo estilo
// oscuro que los mapas de la web) con la línea de la noche y las paradas numeradas. La 1.ª versión era un croquis sobre una
// rejilla sin calles y se veía raro. Si la imagen no carga, no se enseña nada (queda el botón de Google Maps).
function encodePolyline(points: [number, number][]): string {
  let out = ""
  let pLat = 0
  let pLng = 0
  const enc = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1
    let r = ""
    while (n >= 0x20) {
      r += String.fromCharCode((0x20 | (n & 0x1f)) + 63)
      n >>= 5
    }
    return r + String.fromCharCode(n + 63)
  }
  for (const [lat, lng] of points) {
    const a = Math.round(lat * 1e5)
    const b = Math.round(lng * 1e5)
    out += enc(a - pLat) + enc(b - pLng)
    pLat = a
    pLng = b
  }
  return out
}

function RouteSketch({ stops, label }: { stops: Stop[]; label: string }) {
  const [failed, setFailed] = useState(false)
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  if (!token || failed) return null
  const pts = stops.map((s) => [s.lat as number, s.lng as number] as [number, number])
  const path = `path-5+a08bff-0.95(${encodeURIComponent(encodePolyline(pts))})`
  const pins = stops.map((s, i) => `pin-l-${i + 1}+${i === stops.length - 1 ? "e879f9" : "ffffff"}(${(s.lng as number).toFixed(5)},${(s.lat as number).toFixed(5)})`)
  const src = `https://api.mapbox.com/styles/v1/mapbox/dark-v11/static/${[path, ...pins].join(",")}/auto/600x420@2x?padding=70&access_token=${token}`
  return (
    <figure className="pl-sketch">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={label} width={600} height={420} loading="lazy" className="block h-auto w-full" onError={() => setFailed(true)} />
    </figure>
  )
}
