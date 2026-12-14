"use client"

import { useEffect, useRef, useState, type CSSProperties, type TouchEvent } from "react"
import mapboxgl from "mapbox-gl"
import "mapbox-gl/dist/mapbox-gl.css"
import Link from "../../components/system/CityLink"
import { useSearchParams } from "next/navigation"
import { supabase } from "../../lib/supabase"
import { track } from "../../lib/track"
import BottomNav from "../../components/layout/BottomNav"
import LoginWall from "../../components/ui/LoginWall"
import { createSlug } from "../../lib/slug"
import { useLanguage } from "../../context/LanguageContext"
import ArrowIcon from "../../components/ui/ArrowIcon"
import { areaOf, areasPresent } from "../../lib/zones"
import { categoryRank, categoryNameKey, categoryInfo, isOnMap } from "../../lib/essentialCategories"
import { availabilityOf } from "../../lib/availability"
import { isShownEssential } from "../../lib/essentials"
import { limitEssentialsForMap, PER_CATEGORY } from "../../lib/essentialsMapLimit"
import { distanceInMeters, formatDistance } from "../../lib/geo"
import { MapPin, Footprints, X, List, LocateFixed, Search, Phone, Martini, PartyPopper, Navigation, Bus, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react"
import { SECTION_ICONS } from "../../lib/sectionIcons"
import { logError } from "../../lib/log"
import { clubOpenNow, clubHoursStatus, madridClock } from "../../lib/clubHours"
import { useVisibleBelow } from "../../lib/useVisibleBelow"
import { EVENTS_HIDDEN } from "../../lib/featureFlags"
import { renderToStaticMarkup } from "react-dom/server"
import { CITIES, type CityKey } from "../../lib/cities"
import { fetchCityClubsFor, useSelectedCity } from "../../lib/previewCity"
import { essentialsOfCity, scopeToCity } from "../../lib/cityEssentials"
import { fetchStoryClubIds } from "../../lib/stories"
import { directionsUrl as buildDirectionsUrl } from "../../lib/directions"

// Qué esenciales se enseñan lo decide lib/essentials.ts (isShownEssential): solo las categorías del
// catálogo (essentialCategories.ts), sin Hotel y sin las oficinas de Uber/Cabify que se guardaron como
// «Taxi». Las paradas de taxi volvieron el 05/11/2026 y se quitaron otra vez el 16/11/2026: el mapa no las enseña (isOnMap). Una categoría con menos sitios
// publicados que su mínimo (minPlaces) tampoco sale: no se enseñan categorías casi vacías.

type Club = {
  id: number
  name: string
  slug?: string | null
  neighborhood: string | null
  music: string | null
  hours: string | null
  open_days?: string[] | null
  price: string | null
  latitude: number | null
  longitude: number | null
  address: string | null
  image: string | null
  night_buses?: string | null
}

type Event = {
  id: number
  title: string
  slug?: string | null
  date: string | null
  price: string | null
  image: string | null
  latitude: number | null
  longitude: number | null
  address: string | null
}

type Essential = {
  id: number
  name: string
  category: string
  neighborhood: string | null
  open_hours: string | null
  latitude: number | null
  longitude: number | null
  address: string | null
  phone?: string | null
  is_24h?: boolean | null
  verification_status?: string | null
  last_verified_at?: string | null
  attrs?: Record<string, unknown> | null
}

type Filter = "clubs" | "events" | "essentials"

// Semáforo de las chinchetas del mapa (clubs y esenciales): verde = abierto, amarillo = cierra en menos de
// una hora, rojo = cerrado, gris = sin horario conocido (metro, algún local sin horario...). Antes solo
// lo tenían los esenciales y los clubs salían todos en lila (04/11/2026).
const STATUS_COLORS = { open: "#16a34a", soon: "#eab308", closed: "#dc2626", unknown: "#6b7280" }
type PinState = keyof typeof STATUS_COLORS

// Minutos que faltan para una hora "HH:MM" (con la hora de Madrid), pasando de largo la medianoche.
const minutesUntil = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number)
  return (((h * 60 + m - madridClock().minutes) % 1440) + 1440) % 1440
}

// Estado de apertura de un club o de un esencial; null para los eventos (no tienen horario).
const pinStateOf = (item: Club | Event | Essential): PinState | null => {
  if ("category" in item) {
    // Misma regla que las listas de Esenciales: lo que no está confirmado (Hospital, aseos, máquinas…) o
    // no tiene horario sale en gris, no en verde.
    const a = availabilityOf(item)
    return a.state === "open_verified" || a.state === "open_listed" ? (a.soon ? "soon" : "open") : a.state === "closed" ? "closed" : "unknown"
  }
  if ("music" in item) {
    const open = clubOpenNow(item.hours, item.open_days)
    if (open === null) return "unknown"
    if (!open) return "closed"
    const st = clubHoursStatus(item.hours, item.open_days)
    return st && st.open && minutesUntil(st.at) <= 60 ? "soon" : "open"
  }
  return null
}

// Abierto (o cierra pronto) ahora: lo que enseña el filtro «Abierto ahora».
const isOpenItem = (item: Club | Event | Essential) => {
  const st = pinStateOf(item)
  return st === "open" || st === "soon"
}

// «Eventos» está oculto de momento (lib/featureFlags.ts): tampoco se ofrece en el mapa, que salía vacío.
const MAP_FILTERS: Filter[] = EVENTS_HIDDEN ? ["clubs", "essentials"] : ["clubs", "events", "essentials"]

const COLORS: Record<Filter, string> = {
  clubs: "#7c5cff",
  events: "#7c5cff",
  essentials: "#7c5cff",
}

// Iconos de línea por tipo (antes emojis). Los mismos que la barra inferior (lib/sectionIcons.ts).
const FILTER_ICONS: Record<Filter, LucideIcon> = SECTION_ICONS
const FilterIcon = ({ f, size = 14 }: { f: Filter; size?: number }) => {
  const I = FILTER_ICONS[f]
  return <I size={size} aria-hidden="true" />
}

// Botón principal "Ver club/evento": antes era un rectángulo de esquinas suaves con un "→" de
// texto pegado al final. Ahora es una píldora completa (rounded-full, como el resto de CTAs de
// la app: banner del header, Crear cuenta...) con el nombre a la izquierda y un círculo de
// flecha a la derecha — el mismo lenguaje del botón circular que ya usamos en las cards de
// clubs y esenciales de la home, para que todo el sitio se sienta como un único producto.
const viewButtonStyle: CSSProperties = {
  marginTop: "14px", display: "flex", alignItems: "center", justifyContent: "space-between",
  borderRadius: "999px", background: "#7c5cff",
  padding: "6px 6px 6px 22px", fontSize: "13.5px", fontWeight: 800, color: "#fff",
  textDecoration: "none", letterSpacing: "0.01em",
  boxShadow: "0 14px 30px -12px rgba(124,92,255,0.6)",
}

const arrowCircleStyle: CSSProperties = {
  width: "34px", height: "34px", borderRadius: "50%", background: "rgba(255,255,255,0.22)",
  display: "flex", alignItems: "center", justifyContent: "center", fontSize: "15px", color: "#fff",
  border: "1px solid rgba(255,255,255,0.3)", flexShrink: 0,
}

const getImage = (item: Club | Event | Essential): string | null => {
  if ("image" in item) return (item as Club | Event).image
  return null
}

const SearchInput = ({ value, onChange, accent }: { value: string; onChange: (v: string) => void; accent?: string }) => {
  const { t } = useLanguage()
  return (
  <div style={{ position: "relative" }}>
    <input
      type="text"
      placeholder={`${t("common.search")}...`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => { e.currentTarget.style.borderColor = accent || "rgba(255,255,255,0.3)"; e.currentTarget.style.boxShadow = `0 0 0 3px ${accent || "rgba(255,255,255,0.1)"}22` }}
      onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.12)"; e.currentTarget.style.boxShadow = "none" }}
      style={{
        width: "100%", background: "rgba(255,255,255,0.06)",
        border: "1px solid rgba(255,255,255,0.12)", borderRadius: "12px",
        padding: "11px 36px 11px 14px", fontSize: "13px", color: "#fff",
        outline: "none", boxSizing: "border-box", transition: "border-color 0.2s ease, box-shadow 0.2s ease",
      }}
    />
    <svg style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} width="14" height="14" viewBox="0 0 24 24" fill="none">
      <circle cx="11" cy="11" r="7" stroke="rgba(255,255,255,0.3)" strokeWidth="2"/>
      <path d="M16.5 16.5L21 21" stroke="rgba(255,255,255,0.3)" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  </div>
  )
}

// Un <select> nativo se veía mal aquí: el desplegable de opciones lo pinta el sistema operativo
// en blanco, sin seguir el tema oscuro de la app, y en móvil tapaba la lista de resultados de
// forma rara. Este es un desplegable propio (botón + lista flotante) con el mismo estilo que el
// resto del mapa, para que combine igual en todos los navegadores.
const FilterSelect = ({ value, options, onChange, placeholder, accent, big = false }: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; placeholder: string; accent: string; big?: boolean }) => {
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)
  return (
    <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
      <button type="button" onClick={() => setOpen((o) => !o)}
        style={{ width: "100%", textAlign: "left", borderRadius: big ? "12px" : "10px", border: open ? `1px solid ${accent}` : "1px solid rgba(255,255,255,0.12)",
          background: "rgba(255,255,255,0.04)", color: "#fff", fontSize: big ? "15px" : "12px", fontWeight: 600,
          padding: big ? "13px 32px 13px 14px" : "7px 24px 7px 10px", cursor: "pointer", overflow: "hidden", textOverflow: "ellipsis",
          whiteSpace: "nowrap", position: "relative", boxSizing: "border-box" }}>
        {current ? current.label : placeholder}
        <span style={{ position: "absolute", right: "8px", top: "50%", transform: open ? "translateY(-50%) rotate(180deg)" : "translateY(-50%)", pointerEvents: "none", fontSize: "9px", color: "rgba(255,255,255,0.5)", transition: "transform 0.15s ease" }}>▾</span>
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 29 }} />
          <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 30, maxHeight: "240px", overflowY: "auto", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.14)", background: "rgba(13,10,28,0.98)", backdropFilter: "blur(16px)", boxShadow: "0 16px 40px -14px rgba(0,0,0,0.85)" }}>
            {options.map((o) => (
              <button key={o.value || "all"} type="button" onClick={() => { onChange(o.value); setOpen(false) }}
                style={{ display: "block", width: "100%", textAlign: "left", padding: "9px 12px", fontSize: "13px",
                  fontWeight: o.value === value ? 700 : 500, color: o.value === value ? "#fff" : "rgba(255,255,255,0.7)",
                  background: o.value === value ? `${accent}22` : "none", border: "none", cursor: "pointer" }}>
                {o.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// Búsqueda sin tildes ni mayúsculas para el buscador flotante del mapa.
const normQ = (v: string) =>
  (v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()

// Barrio de un club (la columna neighborhood ya viene normalizada). Vacío si no consta.
const barrioOf = (i: { neighborhood?: string | null }) => (typeof i.neighborhood === "string" ? i.neighborhood.trim() : "")

const getName = (item: Club | Event | Essential) => ("name" in item ? item.name : item.title)
const getSub = (item: Club | Event | Essential, t?: (key: string) => string) => {
  if ("music" in item) return item.neighborhood || ""
  if ("title" in item && "date" in item) return (item as Event).date || ""
  if ("category" in item) {
    // El nombre de la categoría en el idioma de la persona (antes salía la clave en inglés: «Gas Station»).
    const key = (item as Essential).category || ""
    if (!t || !key) return key
    const path = categoryNameKey(key)
    const name = t(path)
    return name && name !== path ? name : key
  }
  return ""
}

// Un dato breve y útil por tipo, en vez de los botones de Uber/Cabify/Free Now (quitados: no
// aportaban nada a la decisión de "¿voy o no voy?" y ocupaban media tarjeta). Un club enseña
// género musical y precio, un evento su precio, un esencial su horario — solo si el dato existe.
const getMeta = (item: Club | Event | Essential, filter: Filter): string | null => {
  if (filter === "clubs" && "music" in item) {
    const parts = [item.music, item.price].filter(Boolean)
    return parts.length ? parts.join(" · ") : null
  }
  if (filter === "events" && "price" in item) return item.price || null
  if (filter === "essentials" && "open_hours" in item) return item.open_hours || null
  return null
}

// Tarjeta de detalle compartida entre el panel de escritorio (siempre visible, a la izquierda
// del mapa) y la ficha flotante de móvil (aparece al pulsar un pin). Antes cada una tenía su
// propio JSX duplicado con la imagen y el texto apilados debajo, sin relación entre ambos. Ahora
// la foto es una "hero image": el nombre va superpuesto sobre ella con degradado de legibilidad,
// más un badge de categoría arriba — el mismo lenguaje editorial que ya usan las cards de eventos
// de la home, en vez de una imagen-banner seguida de texto plano.
const DetailCard = ({
  item, filter, walkingTime, onClose, showHandle, t, onPrev, onNext, nearInfo,
}: {
  item: Club | Event | Essential
  filter: Filter
  walkingTime: string | null
  onClose?: () => void
  showHandle?: boolean
  t: (key: string) => string
  // Pasar al sitio cercano anterior / siguiente (27/11/2026). También deslizando la ficha en el móvil.
  onPrev?: () => void
  onNext?: () => void
  nearInfo?: string | null
}) => {
  const color = COLORS[filter]
  const name = getName(item)
  const sub = getSub(item, t)
  const image = getImage(item)
  const address = "address" in item ? item.address : null
  const meta = getMeta(item, filter)
  // Esenciales: si el horario no está confirmado lo dice (en gris/amarillo, nunca en verde) y, si hay teléfono, se puede llamar.
  const essential = filter === "essentials" && "category" in item ? (item as Essential) : null
  const avail = essential ? availabilityOf(essential, t) : null
  const availColor = avail ? (avail.tone === "open" ? STATUS_COLORS.open : avail.tone === "warn" ? STATUS_COLORS.soon : avail.tone === "closed" ? STATUS_COLORS.closed : "#a19fad") : null
  const phone = essential?.phone ? essential.phone.trim() : ""
  const phoneHref = phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : ""

  return (
    <>
      {showHandle && (
        <div style={{ display: "flex", justifyContent: "center", marginBottom: "10px" }}>
          <div style={{ width: "36px", height: "4px", borderRadius: "999px", background: "rgba(255,255,255,0.2)" }} />
        </div>
      )}

      <div style={{ position: "relative", borderRadius: "18px", overflow: "hidden" }}>
        {image ? (
          <img src={image} alt={name} style={{ width: "100%", height: "160px", objectFit: "cover", display: "block" }} />
        ) : (
          <div style={{ width: "100%", height: "160px", background: `linear-gradient(135deg, ${color}55, #16141f)`, display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,0.4)" }}>
            <FilterIcon f={filter} size={40} />
          </div>
        )}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0) 38%, rgba(0,0,0,0.55) 75%, rgba(0,0,0,0.92) 100%)" }} />
        <div style={{
          position: "absolute", left: "12px", top: "12px", borderRadius: "999px", padding: "5px 12px",
          fontSize: "12px", fontWeight: 600, color: "#fff", background: "rgba(10,9,16,0.75)",
          border: "1px solid rgba(255,255,255,0.15)", display: "flex", alignItems: "center", gap: "6px",
        }}>
          <FilterIcon f={filter} size={12} /> {t(`nav.${filter}`)}
        </div>
        {onClose && (
          <button
            onClick={onClose}
            aria-label={t("clubPage.close")}
            style={{ position: "absolute", top: "10px", right: "10px", width: "32px", height: "32px", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "50%", color: "#fff", background: "rgba(10,9,16,0.75)", border: "1px solid rgba(255,255,255,0.15)", cursor: "pointer" }}
          >
            <X size={16} />
          </button>
        )}
        <div style={{ position: "absolute", left: "16px", right: "16px", bottom: "13px" }}>
          <p style={{ fontWeight: 900, color: "#fff", fontSize: "19px", letterSpacing: "-0.01em", textShadow: "0 2px 14px rgba(0,0,0,0.7)" }}>{name}</p>
          {sub && <p style={{ fontSize: "12.5px", color: "rgba(255,255,255,0.8)", marginTop: "3px", textShadow: "0 1px 10px rgba(0,0,0,0.7)" }}>{sub}</p>}
        </div>
      </div>

      {meta && (
        <p style={{ marginTop: "13px", fontSize: "13px", fontWeight: 600, color: "#d4d3dc" }}>
          {meta}
        </p>
      )}
      {avail && avail.label && (
        <p style={{ marginTop: meta ? "4px" : "13px", fontSize: "13px", fontWeight: 600, color: availColor || "#a19fad" }}>
          {avail.label}
        </p>
      )}
      {phoneHref && (
        <a href={phoneHref} style={{ marginTop: "10px", display: "inline-flex", alignItems: "center", gap: "6px", borderRadius: "999px", background: "#fff", color: "#0a0910", fontSize: "13px", fontWeight: 700, padding: "9px 16px", textDecoration: "none" }}>
          <Phone size={14} aria-hidden="true" /> {t("essentialsPage.call")} · {phone}
        </a>
      )}

      {(address || walkingTime) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "8px" }}>
          {address && (
            <span style={{ fontSize: "12px", color: "#a19fad", display: "flex", alignItems: "center", gap: "4px" }}>
              <MapPin size={12} /> {address}
            </span>
          )}
          {walkingTime && (
            <span style={{ fontSize: "12px", color: "#a08bff", fontWeight: 600, display: "flex", alignItems: "center", gap: "4px" }}>
              <Footprints size={12} /> {walkingTime}
            </span>
          )}
        </div>
      )}

      {/* «Llévame» (27/11/2026): ruta andando en Google Maps desde donde estés; y, en los clubs, el Nitbus para volver. */}
      {item.latitude && item.longitude ? (
        <a
          href={filter === "essentials" ? `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${item.latitude},${item.longitude}` : buildDirectionsUrl(item, { walking: true }) || undefined}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track(filter === "essentials" ? "essential_directions" : "filter_used", { itemType: filter === "essentials" ? "essential" : "map", itemName: filter === "essentials" ? name : `llevame:${name}` })}
          style={{ marginTop: "12px", display: "flex", alignItems: "center", justifyContent: "center", gap: "7px", borderRadius: "999px", background: "#fff", color: "#0a0910", fontSize: "14px", fontWeight: 800, padding: "11px 16px", textDecoration: "none" }}
        >
          <Navigation size={15} aria-hidden="true" /> {t("map.takeMe")}
        </a>
      ) : null}
      {"night_buses" in item && item.night_buses ? (
        <p style={{ marginTop: "9px", display: "flex", alignItems: "center", gap: "6px", fontSize: "12.5px", fontWeight: 600, color: "#7dd3fc" }}>
          <Bus size={13} aria-hidden="true" /> {t("map.backHome").replace("{lines}", item.night_buses)}
        </p>
      ) : null}

      {filter === "clubs" && (
        <Link href={`/clubs/${("slug" in item && item.slug) || createSlug(name)}`} style={viewButtonStyle}>
          {t("map.viewClub")}
          <span style={arrowCircleStyle}><ArrowIcon className="h-3.5 w-3.5" /></span>
        </Link>
      )}
      {filter === "events" && (
        <Link href={`/event/${("slug" in item && item.slug) || createSlug(name)}`} style={viewButtonStyle}>
          {t("map.viewEvent")}
          <span style={arrowCircleStyle}><ArrowIcon className="h-3.5 w-3.5" /></span>
        </Link>
      )}

      {(onPrev || onNext) && (
        <div style={{ marginTop: "12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
          <button type="button" onClick={onPrev} aria-label={t("map.nearPrev")} style={nearBtnStyle}>
            <ChevronLeft size={18} />
          </button>
          <span style={{ flex: 1, textAlign: "center", fontSize: "12px", fontWeight: 600, color: "#a19fad" }}>{nearInfo}</span>
          <button type="button" onClick={onNext} aria-label={t("map.nearNext")} style={nearBtnStyle}>
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </>
  )
}

const nearBtnStyle: CSSProperties = {
  width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "50%",
  color: "#fff", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.14)", cursor: "pointer",
}

export default function MapPage() {
  const { t } = useLanguage()
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<mapboxgl.Map | null>(null)
  const markersRef = useRef<mapboxgl.Marker[]>([])
  const userMarkerRef = useRef<mapboxgl.Marker | null>(null)
  const watchIdRef = useRef<number | null>(null)
  const routeLayerRef = useRef<boolean>(false)
  const urlHandledRef = useRef(false)
  // Otra ciudad en vista previa (solo el admin, lib/previewCity.ts): sus locales (también los ocultos) y su centro.
  const city = useSelectedCity()
  const mapCityRef = useRef<CityKey>("barcelona")
  const searchParams = useSearchParams()

  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null)
  const [clubs, setClubs] = useState<Club[]>([])
  const [events, setEvents] = useState<Event[]>([])
  const [essentials, setEssentials] = useState<Essential[]>([])
  const [filter, setFilter] = useState<Filter>("clubs")
  const [selected, setSelected] = useState<Club | Event | Essential | null>(null)
  const [mapReady, setMapReady] = useState(false)
  // Panel de la izquierda. En escritorio (lg+) arranca abierto, al lado del mapa. En móvil es un panel que TAPA
  // el mapa, así que arranca cerrado: quien abre el mapa tiene que ver el mapa (10/11/2026; antes salía el menú
  // abierto y, en Esenciales, los dos desplegables de área y categoría encima). Se abre con el botón «Lista».
  const [showList, setShowList] = useState(true)
  const [showMobileList, setShowMobileList] = useState(false)
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null)
  const [search, setSearch] = useState("")
  const [zone, setZone] = useState("")
  const [barrio, setBarrio] = useState("") // barrio dentro de la zona (solo en clubs)
  const [category, setCategory] = useState("")
  const [mapQuery, setMapQuery] = useState("")
  const [mapSearchOpen, setMapSearchOpen] = useState(false)
  const mapSearchRef = useRef<HTMLDivElement>(null)
  // Alto que queda entre el buscador y el teclado: la lista de resultados no pasa de ahí (hace scroll por dentro).
  const mapInputWrapRef = useRef<HTMLDivElement>(null)
  const mapListMax = useVisibleBelow(mapInputWrapRef, mapSearchOpen)
  useEffect(() => { setZone(""); setBarrio(""); setCategory("") }, [filter, city])
  // El buscador flotante se quedaba abierto para siempre: antes solo se cerraba al borrar el
  // texto o elegir un resultado, así que si lo abrías sin escribir nada (p. ej. para "usar mi
  // ubicación") no había forma de cerrarlo ni volviendo a pulsarlo (ya estaba enfocado, así que
  // el evento de foco no se repetía). Ahora un clic fuera lo cierra.
  useEffect(() => {
    if (!mapSearchOpen) return
    const onDocPointerDown = (e: PointerEvent) => {
      if (mapSearchRef.current && !mapSearchRef.current.contains(e.target as Node)) setMapSearchOpen(false)
    }
    document.addEventListener("pointerdown", onDocPointerDown)
    return () => document.removeEventListener("pointerdown", onDocPointerDown)
  }, [mapSearchOpen])
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null)
  const [trackingActive, setTrackingActive] = useState(false)
  const [walkingTime, setWalkingTime] = useState<string | null>(null)
  // «Abierto ahora» (27/11/2026): por defecto solo se ven los sitios abiertos, si hay unos cuantos abiertos (de noche).
  // null = aún sin decidir (se decide al cargar los datos).
  const [openOnly, setOpenOnly] = useState<boolean | null>(null)
  // Locales con historias de las últimas 24 h (28/11/2026, supabase/142): su pin lleva un anillo rosa, como en Instagram.
  const [storyIds, setStoryIds] = useState<Set<number>>(new Set())
  useEffect(() => {
    fetchStoryClubIds().then(setStoryIds)
  }, [])
  // Sitio desde el que se cuentan «los de al lado» al pasar con ‹ › por la ficha.
  const [anchor, setAnchor] = useState<Club | Event | Essential | null>(null)

  // Analítica de búsquedas: guarda lo que la gente busca en el mapa (con un pequeño debounce
  // para no insertar una fila por cada letra) para poder verlo luego en el admin.
  useEffect(() => {
    const query = search.trim()
    if (query.length < 2) return
    const timeout = setTimeout(() => {
      track("search", { itemType: filter, itemName: query.toLowerCase().slice(0, 80), meta: { from: "map" } })
    }, 1200)
    return () => clearTimeout(timeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  useEffect(() => {
    const start = Date.now()
    const duration = 300
    const interval = setInterval(() => {
      if (map.current) map.current.resize()
      if (Date.now() - start > duration) clearInterval(interval)
    }, 16)
    return () => clearInterval(interval)
  }, [showList])

  useEffect(() => {
    // El mapa está abierto a todo el mundo (29/10/2026; antes pedía cuenta y sin sesión salía
    // LoginWall). Las dos banderas se quedan por si algún día se vuelve a cerrar: bastaría con
    // volver a leer la sesión aquí. Mapbox cuenta cada carga del mapa, así que conviene mirar el
    // uso en el panel de Mapbox de vez en cuando.
    setLoggedIn(true)
    setIsLoggedIn(true)
  }, [])

  useEffect(() => {
    if (!loggedIn) return
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!mapContainer.current || map.current) return
        mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN!
        map.current = new mapboxgl.Map({
          container: mapContainer.current,
          style: "mapbox://styles/mapbox/dark-v11",
          center: [2.1734, 41.3851],
          zoom: 13,
        })
        map.current.on("load", () => {
          if (map.current) { map.current.resize(); setMapReady(true) }
        })
        window.addEventListener("resize", () => { if (map.current) map.current.resize() })
      })
    })
    return () => {
      if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current)
      map.current?.remove()
      map.current = null
    }
  }, [loggedIn])

  useEffect(() => {
    const fetchData = async () => {
      // Esenciales (también los de Madrid en vista previa, 14/11/2026): solo los de la ciudad que se ve, por sus coordenadas, y
      // solo las categorías del catálogo que llegan a su mínimo de sitios.
      const showEssentials = (rows: any[]) => {
        // Sin taxi ni VTC (16/11/2026): no hay paradas de taxi en el mapa de ninguna ciudad (essentialCategories.ts › NOT_ON_MAP).
        const shown = essentialsOfCity(rows.filter((r) => isShownEssential(r) && isOnMap(r.category)), city)
        const perCategory: Record<string, number> = {}
        for (const e of shown) perCategory[e.category] = (perCategory[e.category] || 0) + 1
        setEssentials(shown.filter((e) => perCategory[e.category] >= categoryInfo(e.category).minPlaces))
      }
      // Sin las paradas de Nitbus (más de mil chinchetas): tienen su propio mapa en Esenciales › Nitbus.
      const ESSENTIAL_FIELDS = "id, name, category, neighborhood, open_hours, latitude, longitude, address, phone, is_24h, verification_status, last_verified_at, attrs"
      // Otra ciudad: sus locales (los ocultos también, si está en vista previa) y sus esenciales. Los eventos son de Barcelona y no se mezclan.
      if (city !== "barcelona") {
        const [rows, { data: essentialsData }] = await Promise.all([
          fetchCityClubsFor(city, "id, name, slug, neighborhood, music, hours, open_days, price, latitude, longitude, address, image, city, night_buses"),
          scopeToCity(supabase.from("essentials").select(ESSENTIAL_FIELDS), city).neq("category", "Nitbus").limit(5000),
        ])
        setClubs(rows as unknown as Club[])
        setEvents([])
        showEssentials(essentialsData || [])
        return
      }
      const [{ data: clubsData }, { data: eventsData }, { data: essentialsData }] = await Promise.all([
        // Los de Barcelona solos: con Madrid abierta, sus locales no se cuelan en este mapa.
        fetchCityClubsFor("barcelona", "id, name, slug, neighborhood, music, hours, open_days, price, latitude, longitude, address, image, city, night_buses").then((data) => ({ data: data as unknown as Club[] })),
        // Eventos oculto (lib/featureFlags.ts): no salen en el mapa.
        EVENTS_HIDDEN ? Promise.resolve({ data: [] as any[] }) : supabase.from("events").select("id, title, slug, date, price, image, latitude, longitude, address").eq("hidden", false),
        supabase.from("essentials").select(ESSENTIAL_FIELDS).eq("hidden", false).neq("category", "Nitbus").limit(5000),
      ])
      if (clubsData) setClubs(clubsData)
      if (eventsData) setEvents(eventsData)
      if (essentialsData) showEssentials(essentialsData)
    }
    fetchData()
  }, [city])

  // «Abierto ahora» arranca encendido si hay al menos 5 clubs abiertos (de noche); de día, apagado.
  useEffect(() => {
    if (openOnly !== null || clubs.length === 0) return
    setOpenOnly(clubs.filter((c) => c.latitude && c.longitude && isOpenItem(c)).length >= 5)
  }, [clubs, openOnly])

  // Con otra ciudad en vista previa, el mapa se va a su centro (y vuelve a Barcelona al dejarla). Para el público la
  // ciudad nunca cambia, así que esto no hace nada.
  useEffect(() => {
    if (!mapReady || !map.current || mapCityRef.current === city) return
    mapCityRef.current = city
    const c = CITIES[city].center
    map.current.jumpTo({ center: [c.lng, c.lat], zoom: 12.5 })
  }, [mapReady, city])

  useEffect(() => {
    if (!mapReady || !map.current) return
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []
    setSelected(null)
    setWalkingTime(null)
    const color = COLORS[filter]
    // Antes los pines eran el marcador de Mapbox por defecto (una gota de color, todos
    // idénticos) — no había forma de saber qué club era cuál sin pulsarlo uno a uno. Ahora cada
    // pin muestra la foto del club/evento recortada en círculo, o sus iniciales sobre el color
    // de la categoría si no tiene foto.
    const addMarker = (lat: number, lng: number, item: Club | Event | Essential) => {
      const image = getImage(item)
      const isEssential = "category" in item

      // Clubs y esenciales: el color del pin dice si está abierto (verde), cierra en menos de una hora
      // (amarillo), ya está cerrado (rojo) o no se sabe su horario (gris). Los eventos, en lila.
      let pinColor = color
      let ring = "#fff"
      const state = pinStateOf(item)
      if (state) { pinColor = STATUS_COLORS[state]; ring = pinColor }
      // Semáforo más visible (27/11/2026): lo abierto, más grande y con halo; lo cerrado, más pequeño y apagado, para que de
      // un vistazo se vea dónde hay algo abierto. Antes todos los pines eran iguales y de día el mapa era un mar de rojo.
      const lit = state === "open" || state === "soon"
      const dim = state === "closed"
      const size = lit ? 40 : dim ? 28 : 32
      const halo = lit ? `0 0 0 4px ${pinColor}40, 0 0 18px ${pinColor}99,` : ""
      const story = filter === "clubs" && storyIds.has((item as Club).id) ? "0 0 0 2.5px #0b0a10, 0 0 0 5px #ff4fa3, 0 0 14px #ff4fa399," : ""
      const el = document.createElement("div")
      el.style.cssText = `width: ${size}px; height: ${size}px; border-radius: 50%; border: ${image ? (lit ? 3.5 : 2.5) : 2.5}px solid ${image ? ring : "#fff"}; box-shadow: ${story}${halo} 0 2px 10px rgba(0,0,0,0.5); cursor: pointer; overflow: hidden; display: flex; align-items: center; justify-content: center; background: ${pinColor}; font-size: 11px; font-weight: 800; color: #fff; font-family: inherit; opacity: ${dim ? 0.6 : 1}; filter: ${dim ? "saturate(0.5)" : "none"}; z-index: ${lit ? 3 : dim ? 1 : 2};`
      // Icono del pin sin foto: esencial → el de su categoría; club → copa; evento → confeti.
      const fillIcon = () => {
        const Icon = isEssential ? categoryInfo((item as Essential).category).icon : filter === "events" ? PartyPopper : Martini
        el.innerHTML = renderToStaticMarkup(<Icon size={17} color="#fff" strokeWidth={2.25} />)
      }
      if (image) {
        const img = document.createElement("img")
        img.referrerPolicy = "no-referrer"
        img.alt = "" // si la foto no carga no debe verse el nombre escrito dentro del círculo (parecían «letras»)
        img.style.cssText = "width: 100%; height: 100%; object-fit: cover;"
        // Foto que no carga (enlace roto o bloqueado, frecuente en los locales de Madrid): se pone el icono, como si no tuviera foto.
        img.onerror = () => {
          el.style.border = "2.5px solid #fff"
          fillIcon()
        }
        img.src = image
        el.appendChild(img)
      } else if (isEssential) {
        // Un esencial (farmacia, cajero, metro...) casi nunca tiene foto, así que antes esto era
        // lo que se veía casi siempre: las iniciales del nombre sobre un círculo lila, que no
        // decían nada de qué tipo de sitio era. Ahora usa el mismo icono de categoría que ya se
        // ve en /essentials (essentialCategories.ts) — de un vistazo se distingue una farmacia
        // de un cajero o una parada de metro.
        const Icon = categoryInfo((item as Essential).category).icon
        el.innerHTML = renderToStaticMarkup(<Icon size={17} color="#fff" strokeWidth={2.25} />)
      } else {
        // Club o evento sin foto: antes salían sus iniciales («LB», «NE»…), que parecían un fallo.
        // Ahora un icono (copa para clubs, confeti para eventos) sobre el color del pin.
        const Icon = filter === "events" ? PartyPopper : Martini
        el.innerHTML = renderToStaticMarkup(<Icon size={17} color="#fff" strokeWidth={2.25} />)
      }

      const marker = new mapboxgl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map.current!)
      // El z-index del pin no sirve si no lo lleva el contenedor del marcador (Mapbox lo envuelve).
      marker.getElement().style.zIndex = lit ? "3" : dim ? "1" : "2"
      el.addEventListener("click", () => {
        setSelected(item)
        setAnchor(item)
        map.current?.flyTo({ center: [lng, lat], zoom: 15, duration: 800 })
      })
      markersRef.current.push(marker)
    }
    const inZone = (i: Club | Event | Essential) => (!zone || areaOf(i, city) === zone) && (filter !== "clubs" || !barrio || barrioOf(i as { neighborhood?: string | null }) === barrio) && (!openOnly || filter === "events" || isOpenItem(i))
    if (filter === "clubs") clubs.filter((c) => c.latitude && c.longitude && inZone(c)).forEach((c) => addMarker(c.latitude!, c.longitude!, c))
    else if (filter === "events") events.filter((e) => e.latitude && e.longitude && inZone(e)).forEach((e) => addMarker(e.latitude!, e.longitude!, e))
    else if (filter === "essentials") {
      // No se dibuja todo de golpe (saturaba el mapa): una muestra de los más cercanos, o la categoría elegida.
      const c = map.current.getCenter()
      limitEssentialsForMap(essentials.filter((e) => inZone(e)), { category, center: { lat: c.lat, lng: c.lng } })
        .forEach((e) => addMarker(e.latitude!, e.longitude!, e))
    }

    // Al elegir un área o una categoría, el mapa se encuadra solo en lo que ha quedado (filtrar rápido, sin
    // tener que buscarlo a mano).
    if ((zone || barrio || category) && markersRef.current.length > 0) {
      const bounds = new mapboxgl.LngLatBounds()
      markersRef.current.forEach((m) => bounds.extend(m.getLngLat()))
      map.current.fitBounds(bounds, { padding: 70, maxZoom: 15, duration: 700 })
    }
  }, [filter, mapReady, clubs, events, essentials, zone, barrio, category, city, openOnly, storyIds])

  useEffect(() => {
    if (urlHandledRef.current || !mapReady) return
    const rawType = searchParams.get("type") as Filter | null
    // Un enlace antiguo a un evento en el mapa ya no lleva a una pantalla vacía mientras Eventos está oculto.
    const typeParam = rawType === "events" && EVENTS_HIDDEN ? null : rawType
    const idParam = searchParams.get("id")
    if (!typeParam || !idParam) { urlHandledRef.current = true; return }
    if (typeParam !== filter) { setFilter(typeParam); return }
    const list = typeParam === "clubs" ? clubs : typeParam === "events" ? events : essentials
    if (list.length === 0) return
    const match = list.find((i) => String(i.id) === idParam)
    if (!match) { urlHandledRef.current = true; return }
    urlHandledRef.current = true
    setSelected(match)
    setAnchor(match)
    if (match.latitude && match.longitude) {
      map.current?.flyTo({ center: [match.longitude, match.latitude], zoom: 15, duration: 800 })
    }
  }, [mapReady, filter, clubs, events, essentials, searchParams])

  useEffect(() => {
    if (!selected || !userLocation || !map.current || !mapReady) { setWalkingTime(null); return }
    const destLat = selected.latitude
    const destLng = selected.longitude
    if (!destLat || !destLng) return
    const fetchRoute = async () => {
      const [userLng, userLat] = userLocation
      const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${userLng},${userLat};${destLng},${destLat}?steps=false&geometries=geojson&access_token=${process.env.NEXT_PUBLIC_MAPBOX_TOKEN}`
      try {
        const res = await fetch(url)
        const data = await res.json()
        const route = data.routes?.[0]
        if (!route) return
        setWalkingTime(`${Math.ceil(route.duration / 60)} ${t("map.walkingSuffix")}`)
        const geojson = route.geometry
        if (map.current!.getSource("route")) {
          ;(map.current!.getSource("route") as mapboxgl.GeoJSONSource).setData(geojson)
        } else {
          map.current!.addSource("route", { type: "geojson", data: geojson })
          map.current!.addLayer({ id: "route", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#3b82f6", "line-width": 4, "line-opacity": 0.8 } })
          routeLayerRef.current = true
        }
      } catch (e) { logError("Route error:", e) }
    }
    fetchRoute()
  }, [selected, userLocation, mapReady])

  const startTracking = () => {
    if (!navigator.geolocation) return
    if (trackingActive) {
      if (watchIdRef.current !== null) { navigator.geolocation.clearWatch(watchIdRef.current); watchIdRef.current = null }
      userMarkerRef.current?.remove()
      userMarkerRef.current = null
      setUserLocation(null)
      setTrackingActive(false)
      setWalkingTime(null)
      if (map.current && routeLayerRef.current) {
        if (map.current.getLayer("route")) map.current.removeLayer("route")
        if (map.current.getSource("route")) map.current.removeSource("route")
        routeLayerRef.current = false
      }
      return
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        setUserLocation([longitude, latitude])
        if (!userMarkerRef.current) {
          const el = document.createElement("div")
          el.style.cssText = `width: 18px; height: 18px; border-radius: 50%; background: #3b82f6; border: 3px solid #fff; box-shadow: 0 0 0 4px rgba(59,130,246,0.3);`
          userMarkerRef.current = new mapboxgl.Marker({ element: el }).setLngLat([longitude, latitude]).addTo(map.current!)
          map.current?.flyTo({ center: [longitude, latitude], zoom: 15, duration: 800 })
        } else {
          userMarkerRef.current.setLngLat([longitude, latitude])
        }
      },
      (err) => logError("Geolocation error:", err),
      { enableHighAccuracy: true, maximumAge: 5000 }
    )
    watchIdRef.current = id
    setTrackingActive(true)
  }

  // Miniatura compartida para las filas de lista y el panel de detalle: foto recortada en
  // círculo si el club/evento tiene, o un círculo degradado con las iniciales si no — así nunca
  // se ve una fila vacía o un hueco gris, coherente con los pines del mapa.
  const renderAvatar = (item: Club | Event | Essential, size: number) => {
    const label = getName(item)
    const image = getImage(item)
    const color = COLORS[filter]
    return image ? (
      <img src={image} alt={label} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0, border: "1px solid rgba(255,255,255,0.15)" }} />
    ) : (
      <div style={{ width: size, height: size, borderRadius: "50%", background: `linear-gradient(135deg, ${color}, ${color}66)`, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", flexShrink: 0, border: "1px solid rgba(255,255,255,0.15)" }}>
        {"category" in item
          ? (() => { const Icon = categoryInfo((item as Essential).category).icon; return <Icon size={Math.round(size * 0.5)} strokeWidth={2.25} /> })()
          : filter === "events"
            ? <PartyPopper size={Math.round(size * 0.5)} strokeWidth={2.25} />
            : <Martini size={Math.round(size * 0.5)} strokeWidth={2.25} />}
      </div>
    )
  }

  const rawList = filter === "clubs" ? clubs : filter === "events" ? events : essentials

  // ‹ › en la ficha: los sitios visibles más cercanos al que se tocó primero (anchor), en orden de distancia.
  const nearList = (() => {
    const a = anchor || selected
    if (!a || !a.latitude || !a.longitude) return [] as (Club | Event | Essential)[]
    const pool = (rawList as (Club | Event | Essential)[]).filter(
      (i) => i.latitude && i.longitude && (!openOnly || filter === "events" || isOpenItem(i)) && (filter !== "essentials" || !category || (i as Essential).category === category),
    )
    return pool
      .map((i) => ({ i, d: distanceInMeters(a.latitude!, a.longitude!, i.latitude!, i.longitude!) }))
      .sort((x, y) => x.d - y.d)
      .slice(0, 12)
      .map((x) => x.i)
  })()
  const nearIdx = selected ? nearList.findIndex((i) => i.id === selected.id) : -1
  const goNear = (dir: 1 | -1) => {
    if (nearList.length < 2) return
    const next = nearList[((nearIdx < 0 ? 0 : nearIdx) + dir + nearList.length) % nearList.length]
    setSelected(next)
    if (next.latitude && next.longitude) map.current?.flyTo({ center: [next.longitude, next.latitude], zoom: 15, duration: 700 })
  }
  const nearInfo = nearList.length > 1 && nearIdx >= 0 ? t("map.nearCount").replace("{n}", String(nearIdx + 1)).replace("{total}", String(nearList.length)) : null
  // Deslizar la ficha en el móvil: a la izquierda, siguiente; a la derecha, anterior.
  const touchX = useRef<number | null>(null)
  const swipeHandlers = {
    onTouchStart: (e: TouchEvent<HTMLDivElement>) => { touchX.current = e.touches[0].clientX },
    onTouchEnd: (e: TouchEvent<HTMLDivElement>) => {
      if (touchX.current === null) return
      const dx = e.changedTouches[0].clientX - touchX.current
      touchX.current = null
      if (Math.abs(dx) > 50) goNear(dx < 0 ? 1 : -1)
    },
  }
  const openCount = (rawList as (Club | Event | Essential)[]).filter((i) => i.latitude && i.longitude && isOpenItem(i)).length
  // Área del selector: en Barcelona, el municipio; en Madrid (donde todo es «Madrid»), el barrio, con cuántos sitios tiene (lib/zones.ts).
  const areaList = areasPresent(rawList as { neighborhood?: string | null; address?: string | null }[], city)
  const zonesAvail = areaList.map((a) => a.name)
  const areaLabel = (z: string) => (city === "madrid" ? `${z} (${areaList.find((a) => a.name === z)?.n ?? 0})` : z.replace(" de Llobregat", "").replace(" de Besòs", "").replace(" de Gramenet", ""))
  // Barrios de la zona elegida (solo clubs): del más al menos locales; así se afina después de elegir el área.
  // En Madrid el área YA es el barrio, así que no hay un segundo desplegable.
  const barriosAvail: { name: string; n: number }[] = (() => {
    if (filter !== "clubs" || !zone || city === "madrid") return []
    const counts = new Map<string, number>()
    for (const c of clubs) {
      if (areaOf(c, city) !== zone) continue
      const b = barrioOf(c)
      if (b) counts.set(b, (counts.get(b) || 0) + 1)
    }
    return Array.from(counts, ([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "es"))
  })()
  const categoriesAvail = filter === "essentials"
    ? Array.from(new Set(essentials.map((e) => e.category))).sort((a, b) => categoryRank(a) - categoryRank(b))
    : []
  // En esenciales, con cuatro municipios y diez categorías a la vez, la fila de chips se volvía
  // larga e ilegible — dos desplegables (zona y categoría) son más compactos y claros para cruzar
  // ambos filtros. Clubs/eventos solo tienen zona, así que ahí se mantienen los chips de siempre.
  const filterChips = filter === "essentials" ? (
    (zonesAvail.length > 1 || categoriesAvail.length > 1) && (
      <div style={{ display: "flex", gap: "6px", paddingTop: "10px", paddingBottom: "2px" }}>
        {zonesAvail.length > 1 && (
          <FilterSelect
            accent={COLORS[filter]}
            placeholder={t("essentialsPage.allArea")}
            value={zone}
            onChange={setZone}
            options={[{ value: "", label: t("essentialsPage.allArea") }, ...zonesAvail.map((z) => ({ value: z, label: areaLabel(z) }))]}
          />
        )}
        {categoriesAvail.length > 1 && (
          <FilterSelect
            accent={COLORS[filter]}
            placeholder={t("essentialsPage.allCategories")}
            value={category}
            onChange={setCategory}
            options={[{ value: "", label: t("essentialsPage.allCategories") }, ...categoriesAvail.map((c) => ({ value: c, label: t(categoryNameKey(c)) }))]}
          />
        )}
      </div>
    )
  ) : (
    zonesAvail.length > 1 ? (
      <div style={{ paddingTop: "10px", paddingBottom: "2px" }}>
        <FilterSelect
          big
          accent={COLORS[filter]}
          placeholder={t("essentialsPage.allArea")}
          value={zone}
          onChange={(z) => { setZone(z); setBarrio("") }}
          options={[{ value: "", label: t("essentialsPage.allArea") }, ...zonesAvail.map((z) => ({ value: z, label: areaLabel(z) }))]}
        />
        {barriosAvail.length > 1 && (
          <div style={{ marginTop: "8px" }}>
            <FilterSelect
              big
              accent={COLORS[filter]}
              placeholder={t("map.allBarrios")}
              value={barrio}
              onChange={setBarrio}
              options={[{ value: "", label: t("map.allBarrios") }, ...barriosAvail.map((b) => ({ value: b.name, label: `${b.name} (${b.n})` }))]}
            />
          </div>
        )}
      </div>
    ) : null
  )
  // Esenciales: el panel no lista los miles de sitios (agobiaba). Solo deja elegir área y categoría; el mapa se
  // encuadra solo en lo que queda y los sitios se ven en el propio mapa o con el buscador flotante.
  const essentialsPanel = (mobile: boolean) => {
    const count = filter === "essentials" ? essentials.filter((e) => e.latitude && e.longitude && (!zone || areaOf(e, city) === zone) && (!category || e.category === category)).length : 0
    // Lo que de verdad se dibuja en el mapa (una muestra si no hay categoría): el botón dice la cifra real.
    const ctr = map.current?.getCenter()
    const shownCount = filter === "essentials"
      ? limitEssentialsForMap(essentials.filter((e) => !zone || areaOf(e, city) === zone), { category, center: { lat: ctr?.lat ?? CITIES[city].center.lat, lng: ctr?.lng ?? CITIES[city].center.lng } }).length
      : 0
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {zonesAvail.length > 1 && (
          <div>
            <FilterSelect
              big
              accent={COLORS[filter]}
              placeholder={t("essentialsPage.allArea")}
              value={zone}
              onChange={setZone}
              options={[{ value: "", label: t("essentialsPage.allArea") }, ...zonesAvail.map((z) => ({ value: z, label: areaLabel(z) }))]}
            />
          </div>
        )}
        {categoriesAvail.length > 1 && (
          <div>
            <FilterSelect
              big
              accent={COLORS[filter]}
              placeholder={t("essentialsPage.allCategories")}
              value={category}
              onChange={setCategory}
              options={[{ value: "", label: t("essentialsPage.allCategories") }, ...categoriesAvail.map((c) => ({ value: c, label: t(categoryNameKey(c)) }))]}
            />
          </div>
        )}
        <p style={{ fontSize: "12px", color: "#a19fad" }}>{count} {t("map.results")}</p>
        {!category && (
          <p style={{ fontSize: "12px", color: "#a19fad" }}>{t("map.essentialsSampleHint").replace("{n}", String(PER_CATEGORY))}</p>
        )}
        {mobile && (
          <button type="button" onClick={() => setShowMobileList(false)}
            style={{ width: "100%", borderRadius: "999px", border: "none", background: COLORS[filter], color: "#fff", fontSize: "14px", fontWeight: 800, padding: "13px 16px", cursor: "pointer", boxShadow: `0 14px 30px -12px ${COLORS[filter]}99` }}>
            {t("map.showOnMap").replace("{n}", String(shownCount))}
          </button>
        )}
      </div>
    )
  }

  const currentList = rawList.filter((item) => {
    if (openOnly && filter !== "events" && !isOpenItem(item)) return false
    if (zone && areaOf(item as { neighborhood?: string | null; address?: string | null }, city) !== zone) return false
    if (filter === "clubs" && barrio && barrioOf(item as Club) !== barrio) return false
    if (filter === "essentials" && category && (item as Essential).category !== category) return false
    if (!search) return true
    const name = getName(item).toLowerCase()
    const sub = getSub(item, t).toLowerCase()
    return name.includes(search.toLowerCase()) || sub.includes(search.toLowerCase())
  })

  // Resultados del buscador flotante: por relevancia con lo escrito, y si tienes la ubicación
  // activada, los más cercanos primero (sin texto: los 5 más cercanos a ti).
  const mapQ = normQ(mapQuery)
  const mapDist = (item: Club | Event | Essential): number | null =>
    userLocation && item.latitude && item.longitude
      ? distanceInMeters(userLocation[1], userLocation[0], Number(item.latitude), Number(item.longitude))
      : null
  const mapResults = (() => {
    const base = (rawList as (Club | Event | Essential)[]).filter(
      (i) => i.latitude && i.longitude
        && (!zone || areaOf(i as { neighborhood?: string | null; address?: string | null }, city) === zone)
        && (filter !== "clubs" || !barrio || barrioOf(i as Club) === barrio)
        && (filter !== "essentials" || !category || (i as Essential).category === category)
    )
    if (!mapQ) {
      if (!userLocation) return []
      return base
        .map((i) => ({ i, d: mapDist(i) as number }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 5)
    }
    return base
      .map((i) => {
        const name = normQ(getName(i))
        const sub = normQ(getSub(i, t))
        let score = 0
        if (name === mapQ) score = 100
        else if (name.startsWith(mapQ)) score = 80
        else if (name.split(" ").some((w) => w.startsWith(mapQ))) score = 60
        else if (mapQ.length >= 3 && name.includes(mapQ)) score = 40
        else if (sub.split(" ").some((w) => w.startsWith(mapQ))) score = 20
        else if (mapQ.length >= 3 && sub.includes(mapQ)) score = 10
        return { i, score, d: mapDist(i) }
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || (a.d ?? Infinity) - (b.d ?? Infinity))
      .slice(0, 6)
  })()

  const pickFromMapSearch = (item: Club | Event | Essential) => {
    setSelected(item)
    setAnchor(item)
    setMapQuery("")
    setMapSearchOpen(false)
    setShowList(false)
    setShowMobileList(false)
    map.current?.flyTo({ center: [item.longitude!, item.latitude!], zoom: 15, duration: 800 })
  }

  if (isLoggedIn === null) {
    return (
      <main style={{ display: "flex", minHeight: "100dvh", flexDirection: "column", gap: "14px", alignItems: "center", justifyContent: "center", background: "#0a0910", color: "#fff" }}>
        <div style={{ width: "44px", height: "44px", borderRadius: "50%", border: "3px solid rgba(124,92,255,0.2)", borderTopColor: "#7c5cff", animation: "spin 0.8s linear infinite" }} />
        <p style={{ fontSize: "13px", textTransform: "uppercase", letterSpacing: "0.3em", color: "rgba(255,255,255,0.4)" }}>{t("common.loading")}</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </main>
    )
  }

  if (!isLoggedIn) {
    return (
      <>
        <LoginWall titleKey="map.title" subtitleKey="map.subtitle" pose="mapa" />
        <BottomNav />
      </>
    )
  }

  return (
    <div style={{ height: "100dvh", background: "#0a0910", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{ borderBottom: `1px solid ${COLORS[filter]}33`, padding: "12px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", zIndex: 10, background: "linear-gradient(180deg, rgba(10,6,16,0.92), rgba(0,0,0,0.75))", backdropFilter: "blur(16px)", gap: "8px", flexShrink: 0, minWidth: 0, transition: "border-color 0.3s ease" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexShrink: 0 }}>
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: "6px", borderRadius: "999px", padding: "7px 14px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)", fontSize: "13px", fontWeight: 700, color: "#fff", textDecoration: "none", whiteSpace: "nowrap" }}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M10 3L5 8L10 13" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            {t("common.back")}
          </Link>
          <span className="hidden sm:inline" style={{ fontSize: "15px", fontWeight: 900, color: "#fff", whiteSpace: "nowrap", letterSpacing: "-0.01em" }}>
            {t("nav.map")} <span style={{ fontWeight: 500, color: "rgba(255,255,255,0.5)" }}>· Barcelona</span>
          </span>
        </div>
        {/* Antes este grupo de botones (clubs/eventos/esenciales) no tenía forma de encoger ni
            de hacer scroll: en pantallas estrechas el bar de arriba se desbordaba y "esenciales"
            (el último botón) quedaba fuera de la pantalla, sin poder pulsarlo. Ahora hace scroll
            horizontal y el contenedor puede encogerse (minWidth:0) en vez de desbordar. */}
        <div style={{ display: "flex", gap: "6px", flexWrap: "nowrap", overflowX: "auto", WebkitOverflowScrolling: "touch", minWidth: 0 }}>
          {MAP_FILTERS.map((f) => (
            <button key={f} onClick={() => { setFilter(f); setSearch("") }}
              style={{
                padding: "7px 13px", borderRadius: "999px",
                border: filter === f ? `1px solid ${COLORS[f]}` : "1px solid rgba(255,255,255,0.1)",
                background: filter === f ? `linear-gradient(135deg, ${COLORS[f]}33, ${COLORS[f]}11)` : "rgba(255,255,255,0.03)",
                boxShadow: filter === f ? `0 0 18px ${COLORS[f]}40` : "none",
                color: filter === f ? "#fff" : "rgba(255,255,255,0.78)",
                fontSize: "13px", fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: "6px",
                whiteSpace: "nowrap", flexShrink: 0, transition: "all 0.2s ease",
              }}>
              <FilterIcon f={f} /> {t(`nav.${f}`)}
            </button>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, display: "flex", overflow: "hidden", minHeight: 0, minWidth: 0 }}>
      <aside className="hidden lg:flex" style={{ width: showList === false ? "0px" : "320px", borderRight: showList === false ? "none" : "1px solid rgba(255,255,255,0.1)", background: "#0a0910", flexDirection: "column", overflow: "hidden", flexShrink: 0, transition: "width 0.3s ease", minWidth: 0 }}>
          {filter === "essentials" ? (
            <div style={{ padding: "14px" }}>{essentialsPanel(false)}</div>
          ) : (<>
          <div style={{ padding: "14px 14px 0" }}>
            <SearchInput value={search} onChange={setSearch} accent={COLORS[filter]} />
            {filterChips}
            <p style={{ marginTop: "10px", fontSize: "12px", color: "#a19fad" }}>
              {currentList.filter((i) => i.latitude && i.longitude).length} {t("map.results")}
            </p>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: "12px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {(currentList as (Club | Event | Essential)[]).filter((item) => item.latitude && item.longitude).map((item) => {
                const isSelected = !!(selected && "id" in selected && selected.id === item.id)
                return (
                  <button key={item.id}
                    onClick={() => { setSelected(item); setAnchor(item); map.current?.flyTo({ center: [item.longitude!, item.latitude!], zoom: 15, duration: 800 }) }}
                    style={{ display: "flex", alignItems: "center", gap: "11px", textAlign: "left", borderRadius: "16px", border: isSelected ? `1px solid ${COLORS[filter]}88` : "1px solid rgba(255,255,255,0.08)", background: isSelected ? `linear-gradient(135deg, ${COLORS[filter]}22, ${COLORS[filter]}08)` : "rgba(255,255,255,0.03)", boxShadow: isSelected ? `0 0 14px ${COLORS[filter]}25` : "none", padding: "10px 13px", cursor: "pointer", width: "100%", transition: "all 0.2s" }}>
                    {renderAvatar(item, 38)}
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontWeight: 700, color: "#fff", fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{getName(item)}</p>
                      <p style={{ marginTop: "2px", fontSize: "12px", color: "rgba(255,255,255,0.62)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{getSub(item, t)}</p>
                    </div>
                  </button>
                )
              })}
              {currentList.filter(i => i.latitude && i.longitude).length === 0 && (
                <p style={{ fontSize: "13px", color: "rgba(255,255,255,0.3)", padding: "16px", textAlign: "center" }}>{t("map.noResults")}</p>
              )}
            </div>
          </div>
          </>)}
        </aside>

        <div style={{ flex: 1, position: "relative", minWidth: 0, minHeight: 0 }}>
          <div ref={mapContainer} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          {(filter === "essentials" || filter === "clubs") && (
            <div
              aria-label="Leyenda"
              style={{ position: "absolute", left: "12px", bottom: "96px", zIndex: 10, display: "flex", gap: "10px", padding: "7px 11px", borderRadius: "999px", background: "rgba(10,9,16,0.85)", border: "1px solid rgba(255,255,255,0.1)", backdropFilter: "blur(8px)", fontSize: "11px", fontWeight: 600, color: "#d4d4d8" }}
            >
              {([["open", t("map.legendOpen")], ["soon", t("map.legendSoon")], ["closed", t("map.legendClosed")], ["unknown", t("map.legendUnknown")]] as const).map(([k, label]) => (
                <span key={k} style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                  <span style={{ width: "9px", height: "9px", borderRadius: "50%", background: STATUS_COLORS[k] }} />
                  {label}
                </span>
              ))}
            </div>
          )}
          {/* Controles de arriba (04/11/2026): Lista · Mi ubicación y, debajo, el buscador, en UN solo bloque
              que se apila solo. Antes cada uno estaba colocado a mano (buscador a 58 px) y con la letra
              del móvil grande o el botón en dos líneas se solapaban. */}
          <div style={{ position: "absolute", top: "12px", left: "12px", right: "12px", zIndex: 15, display: "flex", flexDirection: "column", gap: "10px", pointerEvents: "none" }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "8px" }}>
          <button className="lg:hidden" onClick={() => setShowMobileList((v) => !v)}
            style={{ pointerEvents: "auto", flexShrink: 0, whiteSpace: "nowrap", borderRadius: "999px", background: "rgba(0,0,0,0.75)", border: "1px solid rgba(255,255,255,0.2)", padding: "9px 16px", fontSize: "13px", fontWeight: 700, color: "#fff", cursor: "pointer", backdropFilter: "blur(12px)" }}>
            <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>{showMobileList ? <X size={14} /> : <List size={14} />} {showMobileList ? t("map.close") : t("map.list")}</span>
          </button>
          {/* Solo en ordenador (abre y cierra la lista lateral, que en el móvil no existe). 11/11/2026: antes llevaba
              «hidden lg:block» pero también display:flex en el estilo, y el estilo en línea gana a la clase, así que
              en el móvil se veía como un botón redondo con una X al lado de «Lista» que no hacía nada. El display
              va ahora en la clase (lg:flex) y no en el estilo. */}
          <button className="hidden lg:flex" onClick={() => setShowList(showList === false ? true : false)} aria-label={showList === false ? t("map.list") : t("map.close")}
            style={{ pointerEvents: "auto", flexShrink: 0, borderRadius: "999px", background: "rgba(0,0,0,0.75)", border: "1px solid rgba(255,255,255,0.2)", padding: "6px 10px", fontSize: "13px", fontWeight: 700, color: "#fff", cursor: "pointer", backdropFilter: "blur(12px)", width: "36px", height: "36px", alignItems: "center", justifyContent: "center" }}>
            {showList === false ? <List size={16} /> : <X size={16} />}
          </button>
          {filter !== "events" && (
            <button type="button" onClick={() => setOpenOnly((v) => !v)} aria-pressed={!!openOnly}
              style={{ pointerEvents: "auto", flexShrink: 0, whiteSpace: "nowrap", borderRadius: "999px", background: openOnly ? "rgba(22,163,74,0.92)" : "rgba(0,0,0,0.75)", border: openOnly ? "1px solid #22c55e" : "1px solid rgba(255,255,255,0.2)", padding: "9px 14px", fontSize: "13px", fontWeight: 700, color: "#fff", cursor: "pointer", backdropFilter: "blur(12px)", boxShadow: openOnly ? "0 8px 22px -10px #16a34a" : "none" }}>
              <span style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: openOnly ? "#fff" : STATUS_COLORS.open }} />
                {t("map.openNowChip")} · {openCount}
              </span>
            </button>
          )}
          {/* En el móvil (28/11/2026) solo el icono: con «Lista», «Abierto ahora» y «Mi ubicación» con texto no cabían los
              tres en 390 px y el último quedaba cortado fuera de la pantalla. El texto vuelve a partir de 640 px. */}
          <button onClick={startTracking} aria-label={trackingActive ? t("map.following") : t("map.myLocation")} className="map-locate"
            style={{ pointerEvents: "auto", flexShrink: 0, whiteSpace: "nowrap", marginLeft: "auto", borderRadius: "999px", background: trackingActive ? "rgba(59,130,246,0.9)" : "rgba(0,0,0,0.75)", border: trackingActive ? "1px solid #3b82f6" : "1px solid rgba(255,255,255,0.2)", fontSize: "13px", fontWeight: 700, color: "#fff", cursor: "pointer", backdropFilter: "blur(12px)" }}>
            <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}><LocateFixed size={15} /> <span className="hidden sm:inline">{trackingActive ? t("map.following") : t("map.myLocation")}</span></span>
          </button>
          </div>

          {/* Buscador flotante: escribe un nombre y salta directo a ese sitio; con tu ubicación
              activada ordena por cercanía y la ruta a pie se dibuja al seleccionarlo. */}
          <div ref={mapSearchRef} style={{ pointerEvents: "auto", width: "100%", maxWidth: "420px" }}>
            <div ref={mapInputWrapRef} style={{ position: "relative" }}>
              <input
                value={mapQuery}
                onChange={(e) => { setMapQuery(e.target.value); setMapSearchOpen(true) }}
                onClick={() => setMapSearchOpen((o) => !o)}
                placeholder={t("map.searchPlaceholder").replace("{type}", t(`nav.${filter}`).toLowerCase())}
                aria-label={t("map.searchPlaceholder").replace("{type}", t(`nav.${filter}`).toLowerCase())}
                style={{ width: "100%", boxSizing: "border-box", borderRadius: "9999px", border: `1px solid ${COLORS[filter]}66`, background: "rgba(22,16,41,0.92)", color: "#fff", padding: "12px 44px 12px 18px", fontSize: "16px", outline: "none", backdropFilter: "blur(14px)", boxShadow: `0 10px 30px -12px ${COLORS[filter]}99` }}
              />
              {mapQuery ? (
                <button onClick={() => { setMapQuery(""); setMapSearchOpen(false) }} aria-label={t("explorer.clearSearch")} style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "rgba(255,255,255,0.6)", cursor: "pointer", display: "flex" }}><X size={16} /></button>
              ) : (
                <span style={{ position: "absolute", right: "16px", top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,0.5)", pointerEvents: "none", display: "flex" }}><Search size={16} /></span>
              )}
            </div>
            {mapSearchOpen && (
              <div style={{ marginTop: "8px", borderRadius: "18px", border: "1px solid rgba(255,255,255,0.12)", background: "rgba(13,10,28,0.97)", backdropFilter: "blur(16px)", overflowY: "auto", overflowX: "hidden", maxHeight: mapListMax ?? undefined, overscrollBehavior: "contain", boxShadow: "0 20px 50px -20px rgba(0,0,0,0.8)" }}>
                {!mapQ && !userLocation && (
                  <button onClick={startTracking} style={{ display: "block", width: "100%", textAlign: "left", padding: "13px 16px", background: "none", border: "none", color: "#fff", fontSize: "14px", cursor: "pointer" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "8px" }}><LocateFixed size={16} /> {t("map.useLocation")}</span>
                  </button>
                )}
                {!mapQ && userLocation && mapResults.length > 0 && (
                  <p style={{ padding: "10px 16px 4px", fontSize: "12px", fontWeight: 600, color: "#a19fad" }}>{t("essentialsPage.nearTitle")}</p>
                )}
                {mapQ && mapResults.length === 0 && (
                  <p style={{ padding: "14px 16px", fontSize: "13px", color: "#a19fad" }}>{t("map.noResultsFor").replace("{q}", mapQuery)}</p>
                )}
                {(mapResults as { i: Club | Event | Essential; d?: number | null }[]).map(({ i, d }) => {
                  const dist = typeof d === "number" ? d : mapDist(i)
                  return (
                    <button key={i.id} onClick={() => pickFromMapSearch(i)}
                      style={{ display: "flex", alignItems: "center", gap: "11px", width: "100%", textAlign: "left", padding: "10px 16px", background: "none", border: "none", borderTop: "1px solid rgba(255,255,255,0.06)", cursor: "pointer" }}>
                      {renderAvatar(i, 34)}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <p style={{ fontWeight: 700, color: "#fff", fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{getName(i)}</p>
                        <p style={{ fontSize: "12px", color: "rgba(255,255,255,0.62)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{getSub(i, t)}</p>
                      </div>
                      {dist !== null && <span style={{ fontSize: "12px", fontWeight: 700, color: COLORS[filter], flexShrink: 0 }}>{formatDistance(dist)}</span>}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          </div>

          {showMobileList && (
            <div className="lg:hidden" style={{ position: "absolute", top: 0, left: 0, bottom: 0, width: "85%", maxWidth: "320px", background: "#0a0910", zIndex: 20, overflowY: "auto", borderRight: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ padding: "14px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                  <p style={{ fontWeight: 600, color: "#fff", fontSize: "14px", display: "flex", alignItems: "center", gap: "6px" }}><FilterIcon f={filter} /> {t(`nav.${filter}`)}</p>
                  <button onClick={() => setShowMobileList(false)} aria-label={t("clubPage.close")} style={{ color: "rgba(255,255,255,0.7)", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", padding: "6px 8px", cursor: "pointer", display: "flex" }}><X size={16} /></button>
                </div>
                {filter === "essentials" ? essentialsPanel(true) : (<>
                <div style={{ marginBottom: "10px" }}><SearchInput value={search} onChange={setSearch} accent={COLORS[filter]} />{filterChips}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {(currentList as (Club | Event | Essential)[]).filter((item) => item.latitude && item.longitude).map((item) => (
                    <button key={item.id}
                      onClick={() => { setSelected(item); setAnchor(item); setShowMobileList(false); map.current?.flyTo({ center: [item.longitude!, item.latitude!], zoom: 15, duration: 800 }) }}
                      style={{ display: "flex", alignItems: "center", gap: "11px", textAlign: "left", borderRadius: "16px", border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)", padding: "10px 13px", cursor: "pointer", width: "100%" }}>
                      {renderAvatar(item, 38)}
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontWeight: 700, color: "#fff", fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{getName(item)}</p>
                        <p style={{ marginTop: "2px", fontSize: "12px", color: "rgba(255,255,255,0.62)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{getSub(item, t)}</p>
                      </div>
                    </button>
                  ))}
                  {currentList.filter(i => i.latitude && i.longitude).length === 0 && (
                    <p style={{ fontSize: "13px", color: "rgba(255,255,255,0.3)", padding: "16px", textAlign: "center" }}>{t("map.noResults")}</p>
                  )}
                </div>
                </>)}
              </div>
            </div>
          )}

          {/* Antes esta ficha flotante no tenía ninguna clase responsive, así que se mostraba
              también en escritorio — a la vez que el panel de la izquierda (aside), que enseñaba
              lo mismo. Ahora en móvil/tablet sigue siendo esta ficha ancha pegada abajo; en
              escritorio la ficha vive flotando sobre el mapa, en la esquina inferior derecha, con
              el mismo tamaño compacto que antes tenía dentro de la barra lateral (justo debajo). */}
          {selected && (
            <div className="lg:hidden" {...swipeHandlers} style={{ position: "absolute", bottom: "80px", left: "16px", right: "16px", zIndex: 10, maxHeight: "calc(100% - 150px)", overflowY: "auto", overscrollBehavior: "contain", borderRadius: "26px", border: `1px solid ${COLORS[filter]}35`, background: "linear-gradient(180deg, rgba(15,12,20,0.97), rgba(0,0,0,0.96))", padding: "14px 16px 16px", backdropFilter: "blur(20px)", boxShadow: `0 24px 60px -20px rgba(0,0,0,0.7), 0 0 40px -12px ${COLORS[filter]}35` }}>
              <DetailCard
                item={selected}
                filter={filter}
                walkingTime={walkingTime}
                onClose={() => { setSelected(null); setWalkingTime(null) }}
                showHandle
                t={t}
                onPrev={nearList.length > 1 ? () => goNear(-1) : undefined}
                onNext={nearList.length > 1 ? () => goNear(1) : undefined}
                nearInfo={nearInfo}
              />
            </div>
          )}

          {selected && (
            <div className="hidden lg:block" style={{ position: "absolute", bottom: "20px", right: "20px", zIndex: 10, width: "300px", maxHeight: "calc(100% - 40px)", overflowY: "auto", borderRadius: "22px", border: `1px solid ${COLORS[filter]}35`, background: "linear-gradient(180deg, rgba(15,12,20,0.97), rgba(0,0,0,0.96))", padding: "14px 16px 16px", backdropFilter: "blur(20px)", boxShadow: `0 24px 60px -20px rgba(0,0,0,0.7), 0 0 40px -12px ${COLORS[filter]}35` }}>
              <DetailCard
                item={selected}
                filter={filter}
                walkingTime={walkingTime}
                onClose={() => { setSelected(null); setWalkingTime(null) }}
                t={t}
                onPrev={nearList.length > 1 ? () => goNear(-1) : undefined}
                onNext={nearList.length > 1 ? () => goNear(1) : undefined}
                nearInfo={nearInfo}
              />
            </div>
          )}
        </div>
      </div>
      <BottomNav />
    </div>
  )
}