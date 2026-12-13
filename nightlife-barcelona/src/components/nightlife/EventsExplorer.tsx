"use client"

import { zoneOf, zonesPresent } from "../../lib/zones"
import { useEffect, useMemo, useState } from "react"
import { track } from "../../lib/track"
import Image from "../ui/SafeImage" // <Image> que nunca deja una foto rota
import PosterImage from "../ui/PosterImage"
import Link from "next/link"
import { useLanguage } from "../../context/LanguageContext"
import { createSlug } from "../../lib/slug"
import { SearchIcon, CloseIcon, LocationIcon, CalendarIcon } from "../ui/FilterIcons"
import ScrollRow from "../ui/ScrollRow"
import ExploreSwitch from "./ExploreSwitch"
import SectionHero from "../ui/SectionHero"
import Icon from "../ui/Icon"
import { toDateLocale } from "../../lib/dateLocale"
import { optionsWithData } from "../../lib/filterOptions"
import { classifyEvent, EVENT_CATEGORIES, type EventCategory } from "../../lib/eventCategories"
import NocOwl from "../mascot/NocOwl"
import { CITIES } from "../../lib/cities"
import { cityTextKey } from "../../lib/cityText"
import { useSelectedCity } from "../../lib/previewCity"

// Un evento de varios días (date_end) no se considera terminado hasta que pasa el último día,
// no el primero.
// "2026-11-14" se lee a mediodía para que ninguna zona horaria lo mueva de día.
const dateOnly = (value: string) => new Date(value.length <= 10 ? `${value}T12:00:00` : value)

const isEventPast = (date: string, dateEnd?: string | null): boolean => {
  if (!date) return false
  const eventDate = dateOnly(dateEnd || date)
  eventDate.setHours(23, 59, 59, 0)
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  return eventDate < now
}

// "Próximamente": el evento cae dentro de los próximos 7 días (incluyendo hoy), pero no es hoy
// mismo (eso ya se nota por la fecha) ni ya ha pasado.
const isUpcomingSoon = (date: string): boolean => {
  if (!date) return false
  const eventDate = dateOnly(date)
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  const inOneWeek = new Date(now)
  inOneWeek.setDate(inOneWeek.getDate() + 7)
  return eventDate >= now && eventDate <= inOneWeek
}

function toggleInSet(set: Set<string>, value: string): Set<string> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

// 12 (05/12/2026, filas de agenda): caben más por pantalla que las tarjetas grandes de antes.
const PAGE_SIZE = 12

// «Cuándo» (05/12/2026): hoy, este finde (de viernes a domingo), los próximos 7 días o lo que queda de mes. Un evento entra si
// alguno de sus días cae dentro (los de varios días también).
type When = "" | "today" | "weekend" | "week" | "month"
const ymdOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
function whenRange(w: When): [string, string] | null {
  if (!w) return null
  const now = new Date()
  now.setHours(12, 0, 0, 0)
  const plus = (n: number) => {
    const x = new Date(now)
    x.setDate(x.getDate() + n)
    return x
  }
  if (w === "today") return [ymdOf(now), ymdOf(now)]
  if (w === "week") return [ymdOf(now), ymdOf(plus(6))]
  if (w === "month") return [ymdOf(now), ymdOf(new Date(now.getFullYear(), now.getMonth() + 1, 0, 12))]
  const dow = now.getDay() // 0 domingo … 6 sábado
  if (dow === 0) return [ymdOf(now), ymdOf(now)]
  return [ymdOf(dow >= 5 ? now : plus(5 - dow)), ymdOf(plus(7 - dow))]
}
function inRange(event: any, range: [string, string]): boolean {
  if (!event.date) return false
  const start = String(event.date).slice(0, 10)
  const end = String(event.date_end || event.date).slice(0, 10)
  return start <= range[1] && (end < start ? start : end) >= range[0]
}

// Búsqueda sin tildes ni mayúsculas y con puntuación de relevancia (ver ClubsExplorer): el
// título exacto primero, luego los que empiezan por la búsqueda, luego una palabra que empieza
// así, luego contiene en el título, y por último dirección y descripción.
const norm = (s: string) =>
  (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()

function searchScore(event: any, rawQuery: string): number {
  const q = norm(rawQuery)
  if (!q) return 1
  const title = norm(event.title)
  const address = norm(event.address)
  const desc = norm(event.description)
  const short = q.length < 3
  if (title === q) return 100
  if (title.startsWith(q)) return 80
  if (title.split(" ").some((w) => w.startsWith(q))) return 60
  if (!short && title.includes(q)) return 40
  if (address.split(" ").some((w) => w.startsWith(q))) return 20
  if (!short && address.includes(q)) return 15
  if (!short && desc.includes(q)) return 5
  return 0
}

export default function EventsExplorer({ initialEvents }: { initialEvents: any[] }) {
  // Cada evento lleva su categoría (Conciertos · Festivales · Fiestas de barrio, ver lib/eventCategories.ts).
  // Las «fiestas mayores» de barrios que no son de las principales no se enseñan.
  const [events] = useState<any[]>(() =>
    initialEvents.map((e) => ({ ...e, _cls: classifyEvent(e) })).filter((e) => !e._cls.hidden)
  )
  // 17/11/2026: nueva opción «Todos» (por defecto): conciertos, festivales y fiestas de barrio mezclados y por fecha, para no tener que ir
  // categoría por categoría. Las tres categorías siguen ahí para quien quiera filtrar.
  const [cat, setCat] = useState<EventCategory | "all">("all")
  const [selectedFilters, setSelectedFilters] = useState<Set<string>>(new Set())
  const [selectedZones, setSelectedZones] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState("")
  const [nearMe, setNearMe] = useState(false)
  const [userLat, setUserLat] = useState<number | null>(null)
  const [userLng, setUserLng] = useState<number | null>(null)
  const [nearMeLoading, setNearMeLoading] = useState(false)
  const [nearMeError, setNearMeError] = useState("")
  // 18/11/2026: «Solo próximos» ya NO viene activado al entrar: se ven todos los eventos y el chip «Solo próximos» los filtra
  // cuando la persona lo pulsa. (Entre el 04/11 y el 18/11 venía activado por defecto.)
  const [hidePast, setHidePast] = useState(false)
  const [when, setWhen] = useState<When>("")
  // 16/11/2026: se quitó el desplegable «Próximos primero» (orden por fecha / más lejanos / destacados): casi repetía «Solo próximos»
  // y se veía mal. Se ordena siempre por fecha, y con una búsqueda activa primero lo más relevante.
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const { t, locale } = useLanguage()
  const cityNow = useSelectedCity() // Barcelona o Madrid: los eventos que llegan ya son de esa ciudad (lib/cityEvents.ts)
  const cityName = CITIES[cityNow].name

  const availableZones = zonesPresent(events)

  const filters = [
    { key: "free", label: t("events.free") },
    { key: "featured", label: t("events.featured") },
  ]

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [cat, selectedFilters, selectedZones, search, nearMe, hidePast, when])

  const getDistance = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const R = 6371
    const dLat = ((lat2 - lat1) * Math.PI) / 180
    const dLng = ((lng2 - lng1) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  }

  const filterMatch = (event: any, key: string) => {
    if (key === "free") return event.price?.toLowerCase() === "gratis"
    if (key === "featured") return event.featured === true
    return false
  }

  // Solo se enseñan los filtros que algún evento cumple (lib/filterOptions.ts); el ya elegido se queda.
  const shownFilters = filters.filter((f) => selectedFilters.has(f.key) || optionsWithData([f.key], events, filterMatch).length > 0)

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      if (cat !== "all" && event._cls.category !== cat) return false
      const matchesFilters = selectedFilters.size === 0 || Array.from(selectedFilters).every((key) => filterMatch(event, key))

      const matchesSearch = searchScore(event, search) > 0

      const matchesNearMe =
        !nearMe ||
        !userLat ||
        !userLng ||
        (event.latitude && event.longitude && getDistance(userLat, userLng, event.latitude, event.longitude) <= 5)

      const matchesPast = !hidePast || !isEventPast(event.date, event.date_end)

      const matchesZone = selectedZones.size === 0 || selectedZones.has(zoneOf(event))

      const range = whenRange(when)
      if (range && !inRange(event, range)) return false

      return matchesFilters && matchesZone && matchesSearch && matchesNearMe && matchesPast
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, cat, selectedFilters, selectedZones, search, nearMe, userLat, userLng, hidePast, when])

  const sortedEvents = useMemo(() => {
    const arr = [...filteredEvents]
    // Por fecha, de más cerca a más lejos (05/12/2026: también dentro de cada categoría, para que la agenda se agrupe por meses).
    arr.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    if (search.trim()) {
      // Con búsqueda activa: primero lo más relevante, y a igual relevancia, por fecha.
      arr.sort((a, b) => searchScore(b, search) - searchScore(a, search) || new Date(a.date).getTime() - new Date(b.date).getTime())
      return arr
    }
    // 18/11/2026: con «Solo próximos» desactivado, primero salen los eventos que aún no han pasado (por fecha, el más cercano
    // arriba) y detrás los pasados (el más reciente primero). Dentro de cada grupo se respeta el orden de antes.
    const upcoming = arr.filter((e) => !isEventPast(e.date, e.date_end))
    const past = arr.filter((e) => isEventPast(e.date, e.date_end))
    past.reverse()
    return [...upcoming, ...past]
  }, [filteredEvents, search, cat])

  const visibleEvents = sortedEvents.slice(0, visibleCount)

  // Analítica de búsquedas del listado: qué se busca y cuántos resultados da (0 = demanda sin cubrir).
  useEffect(() => {
    const q = search.trim()
    if (q.length < 2) return
    const timeout = setTimeout(() => {
      track("search", { itemType: "event", itemName: q.toLowerCase().slice(0, 80), resultsCount: sortedEvents.length })
    }, 1500)
    return () => clearTimeout(timeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const activeFilters: { label: string; onRemove: () => void }[] = filters
    .filter((f) => selectedFilters.has(f.key))
    .map((f) => ({ label: f.label, onRemove: () => setSelectedFilters((s) => toggleInSet(s, f.key)) }))
  selectedZones.forEach((z) => activeFilters.push({ label: z, onRemove: () => setSelectedZones((s) => toggleInSet(s, z)) }))
  if (nearMe)
    activeFilters.push({
      label: t("explorer.near"),
      onRemove: () => {
        setNearMe(false)
        setUserLat(null)
        setUserLng(null)
      },
    })
  if (hidePast) activeFilters.push({ label: t("eventsExplorer.onlyUpcoming"), onRemove: () => setHidePast(false) })
  const whenOptions: { key: Exclude<When, "">; label: string }[] = [
    { key: "today", label: t("eventsExplorer.whenToday") },
    { key: "weekend", label: t("eventsExplorer.whenWeekend") },
    { key: "week", label: t("eventsExplorer.whenWeek") },
    { key: "month", label: t("eventsExplorer.whenMonth") },
  ]
  if (when) activeFilters.push({ label: whenOptions.find((o) => o.key === when)?.label || "", onRemove: () => setWhen("") })
  if (search) activeFilters.push({ label: `"${search}"`, onRemove: () => setSearch("") })

  const clearAll = () => {
    setSelectedFilters(new Set())
    setSelectedZones(new Set())
    setSearch("")
    setNearMe(false)
    setUserLat(null)
    setUserLng(null)
    setHidePast(false)
    setWhen("")
  }

  // Mismo arreglo que en ClubsExplorer: sin callback de error ni loading, el botón "Cerca"
  // parecía no hacer nada si el móvil denegaba el permiso o tardaba en conseguir el GPS.
  const requestNearMe = () => {
    setNearMeError("")
    if (!navigator.geolocation) {
      setNearMeError(t("geo.unsupported"))
      return
    }
    setNearMeLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLat(pos.coords.latitude)
        setUserLng(pos.coords.longitude)
        setNearMe(true)
        setNearMeLoading(false)
      },
      (err) => {
        setNearMeLoading(false)
        if (err.code === err.PERMISSION_DENIED) setNearMeError(t("geo.denied"))
        else if (err.code === err.TIMEOUT) setNearMeError(t("geo.timeout"))
        else setNearMeError(t("geo.error"))
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    )
  }

  // Cuántos eventos próximos hay en cada categoría (para los números de las pestañas).
  const catCounts = useMemo(() => {
    const c: Record<EventCategory | "all", number> = { all: 0, concert: 0, festival: 0, neighborhood: 0 }
    events.forEach((e) => {
      if (!isEventPast(e.date, e.date_end)) {
        c[e._cls.category as EventCategory]++
        c.all++
      }
    })
    return c
  }, [events])
  const catMeta: Record<EventCategory | "all", { label: string; sub: string; icon: string }> = {
    all: { label: t("events.catAll"), sub: t("events.catAllSub"), icon: "calendar" },
    concert: { label: t("events.catConcert"), sub: t("events.catConcertSub"), icon: "mic" },
    festival: { label: t("events.catFestival"), sub: t("events.catFestivalSub"), icon: "ticket" },
    neighborhood: { label: t("events.catNeighborhood"), sub: t("events.catNeighborhoodSub"), icon: "users" },
  }

  const quick = (active: boolean) =>
    `flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition active:scale-95 disabled:opacity-60 ${
      active ? "bg-white text-[#0a0910]" : "border border-transparent bg-[#23202d] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[#2c2937]"
    }`

  // AGENDA (05/12/2026, «no me convence, lo veo poco agradable»): en vez de tarjetas grandes con la foto recortada, una agenda
  // por meses. Cada evento es una fila con su cartel a la izquierda (entero, en vertical, que es como vienen casi todos), la
  // fecha en color arriba y el resto debajo. Los que ya han empezado y siguen (festivales, fiestas de varios días) van primero,
  // en «En curso»; los terminados, al final. Con una búsqueda, sin meses: primero lo más relevante.
  const dl = toDateLocale(locale)
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
  const monthOf = (d: Date) => d.toLocaleDateString(dl, { month: "short" }).replace(".", "")
  const todayNoon = new Date()
  todayNoon.setHours(12, 0, 0, 0)
  const infoOf = (event: any) => {
    const past = isEventPast(event.date, event.date_end)
    const start = event.date ? dateOnly(event.date) : null
    const end = event.date_end && event.date_end !== event.date ? dateOnly(event.date_end) : null
    const ongoing = !past && !!start && !!end && start < todayNoon
    const soon = !past && !ongoing && isUpcomingSoon(event.date)
    return { past, start, end, ongoing, soon }
  }
  const groupKeyOf = (event: any): string => {
    const { past, start, ongoing } = infoOf(event)
    if (past) return "past"
    if (ongoing) return "ongoing"
    if (!start) return "nodate"
    return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`
  }
  const groupLabel = (key: string): string => {
    if (key === "past") return t("eventsExplorer.pastGroup")
    if (key === "ongoing") return t("eventsExplorer.ongoing")
    const [y, m] = key.split("-").map(Number)
    const label = cap(new Date(y, m - 1, 15, 12).toLocaleDateString(dl, { month: "long" }))
    return y === new Date().getFullYear() ? label : `${label} ${y}`
  }
  const grouped = !search.trim()
  const groupCounts: Record<string, number> = {}
  if (grouped) sortedEvents.forEach((e) => (groupCounts[groupKeyOf(e)] = (groupCounts[groupKeyOf(e)] || 0) + 1))
  const groups: { key: string; items: any[] }[] = []
  visibleEvents.forEach((e) => {
    const key = grouped ? groupKeyOf(e) : "all"
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(e)
    else groups.push({ key, items: [e] })
  })

  // DESTACADOS (05/12/2026): los eventos marcados como destacados que aún no han pasado, en grande y con su cartel, arriba de la
  // agenda. Solo sin búsqueda ni filtros (con filtros, la lista ya es lo que se busca). Llevan siempre la etiqueta «Destacado».
  // Destacados solo sin búsqueda ni filtros (13/12/2026: al buscar, el resultado quedaba debajo del carrusel de destacados).
  const featuredUpcoming =
    cat === "all" && activeFilters.length === 0 && !search.trim()
      ? events
          .filter((e) => e.featured && !isEventPast(e.date, e.date_end))
          .sort((a, b) => String(a.date).localeCompare(String(b.date)))
          .slice(0, 8)
      : []

  const renderRow = (event: any) => {
    const { past, start, end, ongoing, soon } = infoOf(event)
    const sameMonth = !!start && !!end && start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()
    // La fecha en una línea: «Jue, 11 dic · 20:00», «27 nov – 8 dic», «27–30 nov» o, si ya ha empezado, «Hasta 15 dic».
    let dateLine = ""
    if (ongoing && end) dateLine = `${t("eventsExplorer.until")} ${end.getDate()} ${monthOf(end)}`
    else if (start && end) dateLine = sameMonth ? `${start.getDate()}–${end.getDate()} ${monthOf(end)}` : `${start.getDate()} ${monthOf(start)} – ${end.getDate()} ${monthOf(end)}`
    else if (start) {
      // «Hoy» y «Mañana» en vez de la fecha (05/12/2026): se lee antes.
      const diff = Math.round((start.getTime() - todayNoon.getTime()) / 86_400_000)
      dateLine =
        diff === 0
          ? t("eventsExplorer.whenToday")
          : diff === 1
          ? t("eventsExplorer.tomorrow")
          : cap(start.toLocaleDateString(dl, { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, ""))
    }
    if (event.start_time && !ongoing) dateLine += ` · ${event.start_time}`
    const isHood = event._cls.category === "neighborhood"
    const title = isHood ? event._cls.barrio || event.title : event.title
    const sub = isHood ? (event._cls.barrio ? event.title : event.club_name || cityName) : [event.club_name || cityName, event.music].filter(Boolean).join(" · ")
    const href = `/event/${event.slug || createSlug(event.title)}`
    return (
      <Link
        key={event.id}
        href={href}
        className={`group flex gap-3.5 rounded-2xl border bg-surface p-2.5 pr-3.5 transition hover:border-white/20 hover:bg-surface-2 sm:gap-4 ${past ? "border-white/5 opacity-60" : "border-white/[0.08]"}`}
      >
        <div className="relative h-[124px] w-[94px] shrink-0 overflow-hidden rounded-xl bg-[#141220] sm:h-[138px] sm:w-[104px]">
          {event.image ? (
            <Image src={event.image} alt="" fill sizes="110px" className="object-cover transition duration-500 group-hover:scale-[1.04]" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand/30 via-surface to-night">
              <Icon name={isHood ? "users" : "calendar"} className="h-8 w-8 text-white/25" />
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col py-1">
          <p className={`truncate text-[13px] font-semibold ${ongoing ? "text-open" : past ? "text-zinc-400" : "text-brand-soft"}`}>{dateLine}</p>
          <h3 className="mt-1 line-clamp-2 text-base font-bold leading-snug text-ink sm:text-[17px]">{title}</h3>
          {sub && <p className="mt-1 truncate text-[13px] text-zinc-400">{sub}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2.5 text-[11.5px] font-semibold">
            {ongoing && !grouped && <span className="rounded-full bg-open/15 px-2 py-0.5 text-open">{t("eventsExplorer.ongoing")}</span>}
            {soon && <span className="rounded-full bg-white px-2 py-0.5 text-[#0a0910]">{t("eventsExplorer.thisWeek")}</span>}
            {past && !grouped && <span className="rounded-full border border-white/10 px-2 py-0.5 text-zinc-300">{t("event.finishedValue")}</span>}
            {event.sold_out && !past && <span className="rounded-full bg-red-500/85 px-2 py-0.5 text-white">{t("event.soldOut")}</span>}
            {event.featured && !past && (
              <span className="inline-flex items-center gap-1 rounded-full border border-warn/40 px-2 py-0.5 text-warn">
                <Icon name="star" className="h-3 w-3" />
                {t("events.featured")}
              </span>
            )}
            {event.price && <span className="max-w-[9rem] truncate rounded-full bg-white/[0.07] px-2 py-0.5 text-zinc-200">{event.price}</span>}
            {cat === "all" && <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-zinc-300">{catMeta[event._cls.category as EventCategory].label}</span>}
          </div>
        </div>
      </Link>
    )
  }

  return (
    <>
      <main className="relative min-h-screen bg-night pb-40 text-ink">

        {/* PORTADA con la foto de la web (03/11/2026), igual que Clubs y Esenciales. */}
        <SectionHero section="events" title={t(cityTextKey("events.subtitle", cityNow))} pill={t("home.liveTonight")} switcher={<ExploreSwitch active="events" />} mascot={<NocOwl size={96} pose="festival" mood="party" className="h-[72px] w-[72px] sm:h-[104px] sm:w-[104px]" />} />

        {/* CATEGORÍAS (04/11/2026): lo primero que eliges es qué tipo de plan buscas. 05/12/2026: pestañas con su número en vez de
            cuatro tarjetas grandes, que pesaban más que los propios eventos. */}
        <nav aria-label={t("events.title")} className="mx-auto max-w-7xl px-4 pt-5">
          <div className="-mx-4 flex gap-1 overflow-x-auto border-b border-white/10 px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
            {(["all", ...EVENT_CATEGORIES] as (EventCategory | "all")[]).map((c) => {
              const on = cat === c
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  aria-pressed={on}
                  className={`relative flex shrink-0 items-center gap-2 px-3 pb-3.5 pt-2 text-[15px] font-semibold transition ${on ? "text-ink" : "text-zinc-400 hover:text-zinc-200"}`}
                >
                  <Icon name={catMeta[c].icon} className="h-4 w-4" />
                  {catMeta[c].label}
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${on ? "bg-brand text-white" : "bg-white/10 text-zinc-300"}`}>{catCounts[c]}</span>
                  {on && <span aria-hidden="true" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-soft" />}
                </button>
              )
            })}
          </div>
        </nav>

        {/* Fija solo en pantallas grandes (lg+); en móvil se va con el scroll para no tapar los resultados. */}
        <div className="relative z-30 border-b border-white/10 bg-night/90 py-3 backdrop-blur-xl lg:sticky lg:top-20">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 lg:flex-row lg:items-center">
            {/* 11/12/2026: en el ordenador el buscador tiene un ancho fijo. Antes, con muchos filtros al lado, se encogía hasta quedar
                un círculo con la lupa descentrada. */}
            <div className="group flex min-w-0 flex-1 items-center gap-3 rounded-full border border-white/15 bg-surface px-5 py-3 transition focus-within:border-brand lg:w-80 lg:flex-none">
              <SearchIcon className="h-5 w-5 shrink-0 text-zinc-400 transition group-focus-within:text-brand-soft" />
              <input
                type="search"
                placeholder={t("events.search")}
                aria-label={t("events.search")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-transparent text-base text-ink outline-none focus-visible:outline-none placeholder:text-zinc-400"
              />
              {search && (
                <button onClick={() => setSearch("")} className="text-zinc-400 transition hover:text-ink" aria-label={t("explorer.clearSearch")}>
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Fila de filtros que se desliza: el borde se desvanece donde hay más y, con ratón, hay flechas (components/ui/ScrollRow). */}
            <ScrollRow className="-mx-4 min-w-0 lg:mx-0 lg:flex-1" innerClassName="gap-2 px-4 pb-0.5 lg:px-0">
              {whenOptions.map((o) => (
                <button key={o.key} onClick={() => setWhen(when === o.key ? "" : o.key)} aria-pressed={when === o.key} className={quick(when === o.key)}>
                  {o.label}
                </button>
              ))}
              <span aria-hidden="true" className="mx-1 w-px shrink-0 self-stretch bg-white/10" />
              <button
                onClick={nearMe ? () => { setNearMe(false); setUserLat(null); setUserLng(null) } : requestNearMe}
                disabled={nearMeLoading}
                aria-pressed={nearMe}
                className={quick(nearMe)}
              >
                <LocationIcon className="h-4 w-4" />
                {nearMeLoading ? t("explorer.locating") : t("explorer.near")}
              </button>
              {shownFilters.map((f) => (
                <button key={f.key} onClick={() => setSelectedFilters((s) => toggleInSet(s, f.key))} aria-pressed={selectedFilters.has(f.key)} className={quick(selectedFilters.has(f.key))}>
                  {f.label}
                </button>
              ))}
              <button onClick={() => setHidePast(!hidePast)} aria-pressed={hidePast} className={quick(hidePast)}>
                <CalendarIcon className="h-4 w-4" />
                {t("eventsExplorer.onlyUpcoming")}
              </button>
              {availableZones.length > 1 &&
                availableZones.map((z) => (
                  <button key={z} onClick={() => setSelectedZones((s) => toggleInSet(s, z))} aria-pressed={selectedZones.has(z)} className={quick(selectedZones.has(z))}>
                    {z}
                  </button>
                ))}
            </ScrollRow>
          </div>

          {nearMeError && <p className="mx-auto mt-3 max-w-7xl px-4 text-sm font-semibold text-red-300">{nearMeError}</p>}

          {activeFilters.length > 0 && (
            <div className="mx-auto mt-3 flex max-w-7xl flex-wrap items-center gap-2 px-4">
              {activeFilters.map((f, i) => (
                <button
                  key={`${f.label}-${i}`}
                  onClick={f.onRemove}
                  className="flex items-center gap-1.5 rounded-full bg-brand/15 px-3 py-1.5 text-xs font-semibold text-brand-soft transition hover:bg-brand/25"
                >
                  {f.label} <CloseIcon className="h-3 w-3" />
                </button>
              ))}
              <button onClick={clearAll} className="text-xs font-semibold text-zinc-400 underline-offset-2 hover:text-ink hover:underline">
                {t("explorer.clearAll")}
              </button>
            </div>
          )}
        </div>

        {featuredUpcoming.length > 0 && (
          <section aria-labelledby="ev-featured" className="mx-auto max-w-7xl pt-6">
            <h2 id="ev-featured" className="px-4 font-display text-xl text-ink sm:text-2xl">{t("eventsExplorer.featuredTitle")}</h2>
            <div className="mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              {featuredUpcoming.map((event) => {
                const { start, end, ongoing } = infoOf(event)
                const line = ongoing && end
                  ? `${t("eventsExplorer.until")} ${end.getDate()} ${monthOf(end)}`
                  : start
                  ? cap(start.toLocaleDateString(dl, { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "")) + (event.start_time ? ` · ${event.start_time}` : "")
                  : ""
                return (
                  <Link
                    key={event.id}
                    href={`/event/${event.slug || createSlug(event.title)}`}
                    className="group relative block w-[230px] shrink-0 snap-start overflow-hidden rounded-2xl border border-white/10 bg-[#141220] sm:w-[260px]"
                  >
                    <div className="relative aspect-[4/5]">
                      {event.image ? (
                        <PosterImage src={event.image} alt={event.title} sizes="260px" className="transition duration-500 group-hover:scale-[1.03]" />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-br from-brand/40 via-surface to-night" />
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[#0a0910] via-[#0a0910]/75 to-transparent" />
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#0a0910]/80 px-2.5 py-1 text-[11px] font-bold text-warn backdrop-blur">
                        <Icon name="star" className="h-3 w-3" /> {t("events.featured")}
                      </span>
                      <div className="absolute inset-x-0 bottom-0 p-3.5">
                        <p className={`text-[13px] font-semibold ${ongoing ? "text-open" : "text-brand-soft"}`}>{line}</p>
                        <h3 className="mt-1 line-clamp-2 text-[17px] font-bold leading-snug text-white">{event.title}</h3>
                        {(event.club_name || event.price) && (
                          <p className="mt-1 truncate text-[13px] text-zinc-300">{[event.club_name, event.price].filter(Boolean).join(" · ")}</p>
                        )}
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          </section>
        )}

        <section className="mx-auto max-w-7xl px-4 pt-6">
          <p className="text-sm text-zinc-400" aria-live="polite">
            {(sortedEvents.length === 1 ? t("eventsExplorer.countOne") : t("eventsExplorer.countMany")).replace("{n}", String(sortedEvents.length))}
          </p>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-2">
          {visibleEvents.length === 0 ? (
            <div className="py-20 text-center">
              <div className="mx-auto mb-4 w-fit"><NocOwl size={80} mood="resaca" /></div>
              <p className="text-lg font-semibold text-zinc-200">{t("eventsExplorer.emptyTitle")}</p>
              <p className="mt-2 text-sm text-zinc-400">{t("eventsExplorer.emptyBody")}</p>
              {activeFilters.length > 0 && (
                <button onClick={clearAll} className="btn-pill btn-secondary mt-6 px-6 py-3 text-sm">
                  {t("explorer.clearFilters")}
                </button>
              )}
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.key} className="mt-7 first:mt-4">
                {grouped && g.key !== "nodate" && (
                  <div className="mb-3 flex items-baseline gap-3">
                    <h2 className={`flex items-center gap-2 font-display text-xl sm:text-2xl ${g.key === "past" ? "text-zinc-400" : "text-ink"}`}>
                      {g.key === "ongoing" && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-open" />}
                      {groupLabel(g.key)}
                    </h2>
                    <span className="text-sm text-zinc-500">
                      {((groupCounts[g.key] || 0) === 1 ? t("eventsExplorer.countOne") : t("eventsExplorer.countMany")).replace("{n}", String(groupCounts[g.key] || 0))}
                    </span>
                  </div>
                )}
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{g.items.map(renderRow)}</div>
              </div>
            ))
          )}
        </section>

        {visibleCount < sortedEvents.length && (
          <div className="mt-10 text-center">
            <button
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              className="btn-pill btn-secondary px-8 py-3.5 text-sm"
            >
              {t("explorer.showMore").replace("{n}", String(Math.min(PAGE_SIZE, sortedEvents.length - visibleCount)))}
            </button>
          </div>
        )}
      </main>
    </>
  )
}
