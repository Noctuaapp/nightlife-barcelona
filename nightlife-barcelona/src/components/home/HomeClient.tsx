"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "../system/CityLink"
import { MapPin } from "lucide-react"
import Image from "../ui/SafeImage" // <Image> que nunca deja una foto rota
import Header from "../layout/Header"
import BottomNav from "../layout/BottomNav"
import Footer from "../layout/Footer"
import FavoriteButton from "../favorites/FavoriteButton"
import AutoScrollRow from "./AutoScrollRow"
import SurpriseMe from "./SurpriseMe"
import HomeMessages from "./HomeMessages"
import ReferralBanner from "./ReferralBanner"
import WelcomeChallenge from "../nightlife/WelcomeChallenge"
import TopPicks from "./TopPicks"
import type { ActivePicks } from "../../lib/picks"
import AreasSection from "./AreasSection"
import ExploreDoors from "./ExploreDoors"
import HomeGetHome from "./HomeGetHome"
import StylesSection from "./StylesSection"
import TonightTile from "./TonightTile"
import Icon from "../ui/Icon"
import { SECTION_ICONS } from "../../lib/sectionIcons"
import { useLanguage } from "../../context/LanguageContext"
import { useClubText } from "../../lib/useClubText"
import { homeSeed, weightedOrder } from "../../lib/rotation"
import { createSlug } from "../../lib/slug"
import { areaHref } from "../../lib/zonePages"
import { homeStyleCards } from "../../lib/homeStyles"
import { FALLBACK_IMAGE } from "../../lib/fallbackImage"
import { cityPath, otherCityName } from "../../lib/cities"
import { HOME_CLUB_FIELDS } from "../../lib/clubQueries"
import { usePreviewClubs, useSelectedCity } from "../../lib/previewCity"
import { CITIES } from "../../lib/cities"
import { useCityT } from "../../lib/useCityT"
import { useGeolocation } from "../../lib/useGeolocation"
import { distanceInMeters, formatDistance } from "../../lib/geo"
import { effectiveOpenNow, isClosedTonight } from "../../lib/scheduleNotices"
import { matchesQuery, matchScore } from "../../lib/textSearch"
import { EVENTS_HIDDEN } from "../../lib/featureFlags"
import { homeZoneChips, inZone } from "../../lib/homeZones"
import { featureLevels, useActiveFeatures, type FeatureLevel } from "../../lib/featured"
import { track } from "../../lib/track"
import { useVisibleBelow } from "../../lib/useVisibleBelow"
import NocOwl from "../mascot/NocOwl"
import StoriesRow from "../stories/StoriesRow"

// Portada. Rediseñada tras la auditoría de octubre 2026:
// - Antes el titular, un subtítulo de 7 líneas, tres cifras y una cinta animada ocupaban la
//   primera pantalla entera, y el primer local aparecía a 2,5 pantallas de scroll. Ahora la
//   primera pantalla ya enseña qué está abierto esta noche (cerca de ti si das tu ubicación).
// - Fuera las manchas de color animadas, la cuadrícula, el ruido, el foco que seguía al ratón,
//   los contadores y la aparición escalonada de cada tarjeta: costaban batería y no ayudaban a decidir.
// - "Para ti" era un orden aleatorio: ahora es "Todos" y prioriza locales con foto y buena nota.

type Club = Record<string, any>

const TABS = [
  { key: "all", label: "home.tabAll" },
  { key: "near", label: "home.tabNear" },
  { key: "open", label: "home.tabOpen" },
  { key: "top", label: "home.tabTop" },
  { key: "lgtbi", label: "home.tabLgtbi" },
  { key: "free", label: "home.tabFree" },
] as const

// Redondea hacia abajo para que la cifra sea siempre "aproximada por debajo" (nunca promete más
// locales de los que realmente hay): a la decena por debajo de 200, a la media centena a partir
// de ahí.
function roughly(n: number, fixedStep?: number): number {
  if (n <= 0) return 0
  const step = fixedStep ?? (n < 200 ? 10 : 50)
  return Math.floor(n / step) * step
}

function quality(c: Club): number {
  const rating = Number(c.google_rating || c.rating || 0)
  return (c.image ? 2 : 0) + (rating >= 4 ? rating : rating / 2) + (c.trending ? 1 : 0)
}

function ClubTile({ club, openNow, distance, section }: { club: Club; openNow: boolean | null; distance?: string | null; section: "featured" }) {
  const { t } = useLanguage()
  const ct = useClubText()
  const rating = club.google_rating || club.rating
  // El corazón va fuera del enlace (un botón dentro de un <a> no es válido): guardar un local desde
  // el listado es el momento natural para pedir la cuenta (si no hay sesión, sale el aviso de registro).
  return (
    <div className="relative h-60 sm:h-64">
    <Link
      href={`/clubs/${club.slug || createSlug(club.name)}`}
      onClick={() => track("home_tile_click", { itemType: "club", itemId: club.id, itemName: club.name, meta: { section } })}
      className="group relative flex h-full w-full flex-col justify-end overflow-hidden rounded-card border border-white/10 bg-surface"
    >
      <Image
        src={club.image || FALLBACK_IMAGE}
        alt={club.name}
        fill
        sizes="(max-width: 768px) 50vw, 33vw"
        unoptimized={!club.image}
        className="object-cover transition duration-500 group-hover:scale-[1.03]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-night via-night/50 to-transparent" />
      {openNow !== null && (
        <span
          className={`absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold sm:left-3 sm:top-3 sm:px-2.5 sm:py-1 sm:text-xs ${
            openNow ? "bg-night/80 text-open" : "bg-night/70 text-zinc-300"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${openNow ? "live-dot bg-open" : "bg-off"}`} />
          {openNow ? t("clubPage.openNow") : t("home.closed")}
        </span>
      )}
      <div className="relative p-3 sm:p-4">
        <p className="truncate text-base font-semibold text-ink sm:text-lg">{club.name}</p>
        <p className="mt-0.5 truncate text-xs text-zinc-300 sm:text-sm">
          {[club.neighborhood || otherCityName(club) || "Barcelona", distance, ct.music(club.music)].filter(Boolean).join(" · ")}
        </p>
        {(rating || club.price) && (
          <p className="mt-1 flex items-center gap-2 text-xs text-zinc-300">
            {rating && (
              <span className="flex items-center gap-1 font-semibold text-ink">
                <Icon name="star" className="h-3 w-3 text-warn" /> {Number(rating).toFixed(1)}
              </span>
            )}
            {club.price && <span className="truncate">{ct.price(club.price)}</span>}
          </p>
        )}
      </div>
    </Link>
    <div className="absolute right-2 top-2 z-10 sm:right-3 sm:top-3">
      <FavoriteButton itemType="club" itemId={club.id} variant="overlay" />
    </div>
    </div>
  )
}

export default function HomeClient({
  initialClubs,
  eventsCount = 0,
  essentialsCount = 0,
  picks = null,
}: {
  initialClubs: Club[]
  eventsCount?: number
  essentialsCount?: number
  picks?: ActivePicks | null
}) {
  const { t, locale } = useLanguage()
  const ct = useClubText()
  // Vista previa de otra ciudad (solo el admin, lib/previewCity.ts): salen los locales de esa ciudad y se esconde lo
  // que es solo de Barcelona (destacados, cifras de eventos y esenciales, cómo volver a casa).
  const city = useSelectedCity()
  const previewing = city !== "barcelona"
  // Textos que nombran la ciudad (portada, cifras…): en Madrid salen los de Madrid (lib/cityText.ts).
  const tc = useCityT()
  const clubs = usePreviewClubs<Club>(initialClubs, HOME_CLUB_FIELDS)
  const geo = useGeolocation()
  const [mounted, setMounted] = useState(false)
  // Semilla de la rotación de «Abierto ahora» (lib/rotation.ts). 0 hasta montar: el servidor y el
  // primer pintado salen en orden fijo y no hay desajuste de hidratación.
  const [seed, setSeed] = useState(0)
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]["key"]>("all")
  // Zona elegida en «Esta noche» (slug del barrio) o null = toda Barcelona / cerca de mí.
  const [zone, setZone] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  // Sugerencias en directo mientras se escribe (antes no pasaba nada hasta pulsar Enter, y al
  // pulsarlo el listado de /clubs ni siquiera filtraba por lo escrito).
  const [suggestOpen, setSuggestOpen] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const searchBoxRef = useRef<HTMLDivElement>(null)
  // Estado "abierto" calculado tras montar: depende de la hora y así el HTML coincide con el servidor.
  const [openMap, setOpenMap] = useState<Record<string, boolean | null>>({})

  useEffect(() => {
    setMounted(true)
    setSeed(homeSeed())
    const compute = () => {
      const m: Record<string, boolean | null> = {}
      // Cerrado temporalmente, «hoy cerramos» y horario especial del dueño (lib/scheduleNotices.ts).
      for (const c of clubs) m[c.id] = effectiveOpenNow(c)
      setOpenMap(m)
    }
    compute()
    const id = setInterval(compute, 60000)
    return () => clearInterval(id)
  }, [clubs])

  const isOpen = (c: Club) => (mounted ? openMap[c.id] ?? null : null)
  // Locales abiertos ahora (para el indicador en directo de la portada).
  const openCount = mounted ? Object.values(openMap).filter((v) => v === true).length : 0
  const dist = (c: Club) =>
    geo.pos && c.latitude && c.longitude ? distanceInMeters(geo.pos.lat, geo.pos.lng, Number(c.latitude), Number(c.longitude)) : null

  // Orden estable en el servidor; variedad (entre los mejores) solo tras montar.
  const ranked = useMemo(() => {
    // Los cerrados temporalmente no se recomiendan en la portada (siguen en el buscador y en /clubs).
    // Tampoco los que avisan de que esta noche cierran (solo tras montar: depende de la hora).
    const base = clubs
      .filter((c) => !c.temporarily_closed && !(mounted && isClosedTonight(c.schedule_notices)))
      .sort((a, b) => quality(b) - quality(a))
    if (!mounted) return base
    const top = base.slice(0, 24).sort(() => Math.random() - 0.5)
    return [...top, ...base.slice(24)]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubs, mounted])

  // Zonas para elegir en la primera pantalla (los barrios con más locales).
  const zoneChips = useMemo(() => homeZoneChips(clubs), [clubs])
  const zoneName = zone ? zoneChips.find((z) => z.slug === zone)?.name ?? null : null
  // «Prueba con…» al tocar el buscador sin escribir nada: los estilos y los barrios con más locales.
  const tryStyles = useMemo(() => homeStyleCards(clubs, 5), [clubs])

  // Primera pantalla: abiertos ahora (los más cercanos si hay ubicación). Si no hay ninguno
  // abierto (de día), los mejor valorados para esta noche.
  // 30/10/2026: antes salían siempre los mismos, porque solo se barajaban los 24 mejor puntuados.
  // Ahora se baraja TODO lo que está abierto, dando más opciones a los mejor puntuados pero sin
  // cerrar la puerta al resto (ver lib/rotation.ts). Con ubicación sigue mandando la distancia.
  // 01/11/2026: con una zona elegida solo salen los locales de ese barrio: primero los abiertos
  // ahora y, detrás, el resto del barrio (así nunca queda vacío).
  // «Muy destacados» de pago (29/11/2026, lib/featured.ts): salen los primeros del carrusel, con su etiqueta. Con una zona
  // elegida, solo los de esa zona. Los «Destacados» normales no salen aquí (solo en /clubs y en zonas y barrios).
  const activeFeatures = useActiveFeatures()
  const featured = useMemo(
    () => featureLevels(activeFeatures, zoneName ? { zones: [zoneName], barrios: [zoneName] } : {}),
    [activeFeatures, zoneName]
  )
  const topFeatured = (list: Club[]): Club[] => {
    const tops = ranked.filter((c) => featured.get(Number(c.id)) === "top" && (!zone || inZone(c, zone)))
    if (tops.length === 0) return list
    const ids = new Set(tops.map((c) => c.id))
    return [...tops, ...list.filter((c) => !ids.has(c.id))].slice(0, 10)
  }
  const featureOf = (c: Club): FeatureLevel | null => (featured.get(Number(c.id)) === "top" ? "top" : null)

  const tonight = useMemo(() => {
    const byDistance = (arr: Club[]) =>
      geo.pos ? [...arr].filter((c) => dist(c) !== null).sort((a, b) => (dist(a) as number) - (dist(b) as number)) : arr
    const weighted = (arr: Club[]) => weightedOrder(arr, { seed, id: (c) => c.id, weight: (c) => Math.max(1, quality(c)) ** 1.5 })

    if (zoneName && zone) {
      const inside = ranked.filter((c) => inZone(c, zone))
      const open = inside.filter((c) => isOpen(c) === true)
      const rest = inside.filter((c) => isOpen(c) !== true)
      return { anyOpen: open.length > 0, list: topFeatured([...byDistance(weighted(open)), ...byDistance(rest)].slice(0, 10)) }
    }

    const open = ranked.filter((c) => isOpen(c) === true)
    const anyOpen = open.length >= 3
    // 27/11/2026: de día (sin abiertos) también se baraja TODO con pesos; antes salían solo los 24 mejor puntuados
    // y la portada enseñaba casi siempre los mismos.
    const pool = anyOpen ? weighted(open) : weighted(ranked)
    return { anyOpen, list: topFeatured(byDistance(pool).slice(0, 10)) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ranked, openMap, geo.pos, seed, zone, zoneName, featured])

  const pickZone = (slug: string, name: string) => {
    const next = zone === slug ? null : slug
    setZone(next)
    if (next) track("zone_pick", { itemType: "zone", itemName: name })
  }
  const pickNear = () => {
    setZone(null)
    if (!geo.pos && !geo.locating) geo.request()
    track("zone_pick", { itemType: "zone", itemName: "near" })
  }

  const displayed = useMemo(() => {
    let list = ranked
    if (activeTab === "top") list = clubs.filter((c) => !c.temporarily_closed).sort((a, b) => Number(b.google_rating || b.rating || 0) - Number(a.google_rating || a.rating || 0))
    else if (activeTab === "lgtbi") list = ranked.filter((c) => c.lgtbi_friendly)
    else if (activeTab === "free") list = ranked.filter((c) => String(c.price || "").toLowerCase().includes("gratis"))
    else if (activeTab === "open") list = ranked.filter((c) => isOpen(c) === true)
    else if (activeTab === "near")
      list = geo.pos ? ranked.filter((c) => dist(c) !== null).sort((a, b) => (dist(a) as number) - (dist(b) as number)) : ranked
    return list.slice(0, 6)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, ranked, clubs, openMap, geo.pos])

  const selectTab = (key: (typeof TABS)[number]["key"]) => {
    setActiveTab(key)
    if (key === "near" && !geo.pos && !geo.locating) geo.request()
  }

  const matches = useMemo(() => {
    const q = search.trim()
    if (!q) return []
    return clubs
      .filter((c) => matchesQuery(q, [c.name, c.neighborhood, c.music, c.address, c.city]))
      .sort((a, b) => matchScore(q, b.name) - matchScore(q, a.name) || quality(b) - quality(a))
  }, [search, clubs])
  const suggestions = matches.slice(0, 6)

  useEffect(() => setActiveIdx(-1), [search])

  useEffect(() => {
    if (!suggestOpen) return
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) setSuggestOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("touchstart", onDown)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("touchstart", onDown)
    }
  }, [suggestOpen])

  // Las sugerencias no pasan del alto que queda entre el buscador y el teclado (04/11/2026): en el móvil el
  // teclado tapaba la mitad de la lista. Si hay más, la lista hace scroll por dentro.
  const suggestMax = useVisibleBelow(searchBoxRef, suggestOpen)

  const clubHref = (c: Club) => `/clubs/${c.slug || createSlug(c.name)}`
  const allResultsHref = `/clubs${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ""}`

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    // Enter con una sugerencia marcada (flechas) abre ese club; si no, el listado ya filtrado.
    // Si lo escrito solo coincide con un club, se va directo a su ficha.
    if (activeIdx >= 0 && suggestions[activeIdx]) {
      window.location.href = clubHref(suggestions[activeIdx])
      return
    }
    if (matches.length === 1) {
      window.location.href = clubHref(matches[0])
      return
    }
    window.location.href = cityPath(allResultsHref, city)
  }

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && suggestions.length) {
      e.preventDefault()
      setSuggestOpen(true)
      setActiveIdx((i) => (i + 1) % suggestions.length)
    } else if (e.key === "ArrowUp" && suggestions.length) {
      e.preventDefault()
      setActiveIdx((i) => (i <= 0 ? suggestions.length - 1 : i - 1))
    } else if (e.key === "Escape") {
      setSuggestOpen(false)
    }
  }

  const sx = locale === "ca"
    ? { none: "Cap local coincideix amb", all: "Veure tots els resultats", one: "resultat", many: "resultats" }
    : locale === "es"
    ? { none: "Ningún local coincide con", all: "Ver todos los resultados", one: "resultado", many: "resultados" }
    : { none: "No venues match", all: "See all results", one: "result", many: "results" }

  // Esenciales y Eventos llevan el mismo icono que en la barra inferior y en el mapa (lib/sectionIcons.ts).
  const quickLinks: { href: string; icon?: string; Glyph?: (typeof SECTION_ICONS)[keyof typeof SECTION_ICONS]; label: string; soon?: boolean }[] = [
    { href: "/map", icon: "map", label: t("home.quickMap") },
    { href: "/essentials", Glyph: SECTION_ICONS.essentials, label: t("home.quickEssentials") },
    { href: "/plan", icon: "calendar", label: t("home.quickPlan") },
    // Con Eventos cerrado (lib/featureFlags.ts) el acceso sigue, con la etiqueta «Próximamente», y lleva al aviso.
    { href: "/events", Glyph: SECTION_ICONS.events, label: t("home.quickEvents"), soon: EVENTS_HIDDEN },
  ]

  // Accesos rápidos: solo en escritorio, arriba en la portada. En el móvil los sustituye el bloque
  // «Explora Noctua» (ExploreDoors), que va debajo del carrusel de «Esta noche».
  const renderQuickLinks = (cls: string) => (
    <nav aria-label={t("home.quickTitle")} className={cls}>
      {quickLinks.map((q) => (
        <Link
          key={q.href}
          href={q.href}
          className="flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-black/30 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-black/45"
        >
          {q.Glyph ? <q.Glyph className="h-4 w-4 text-cyan-300" aria-hidden="true" /> : <Icon name={q.icon ?? ""} className="h-4 w-4 text-cyan-300" />} {q.label}
          {q.soon && <span className="rounded-full bg-warn px-1.5 py-px text-[10px] font-bold leading-tight text-night">{t("nav.soon")}</span>}
        </Link>
      ))}
    </nav>
  )

  return (
    <>
      <Header />

      <main className="min-h-screen bg-night pb-28 text-ink md:pb-16">
        {/* PORTADA: la ciudad de noche a sangre (la foto del skyline de cada ciudad, public/hero, con los mismos violetas y azules
            del header), un indicador en directo con los locales abiertos ahora, el titular grande
            con la segunda línea en el degradado de neón de la marca, y el buscador en cristal. */}
        <section className="relative z-20 isolate overflow-x-clip">
          <Image
            src={CITIES[city].heroImage}
            alt={tc("home.heroImageAlt")}
            fill
            priority
            sizes="100vw"
            className="-z-20 object-cover object-[38%_45%] sm:object-center"
          />
          {/* Lectura del texto: oscurece la izquierda en pantallas grandes y funde con la página abajo */}
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10"
            style={{ background: "linear-gradient(180deg, rgba(7,8,20,0.55) 0%, rgba(7,8,20,0.35) 35%, rgba(10,9,16,0.85) 78%, #0a0910 100%)" }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 hidden md:block"
            style={{ background: "linear-gradient(90deg, rgba(7,8,20,0.88) 0%, rgba(7,8,20,0.55) 45%, rgba(7,8,20,0) 75%)" }}
          />

          <div className="relative mx-auto max-w-7xl px-4 pb-5 pt-4 sm:px-6 sm:pb-16 sm:pt-20 lg:pb-20 lg:pt-28">
            {/* Mensajes: consejos, y en el futuro publi, mesas VIP y avisos (ver lib/homeMessages.ts). 12/11/2026: arriba a la derecha de la
                portada. En pantalla grande va en la esquina y en tableta, el primero de la portada a la derecha. En el móvil ocupaba demasiado sobre la
                foto: ahí va más abajo, entre las puertas de Explora y los ambientes (el mismo componente, pintado dos veces; solo se ve uno). */}
            <HomeMessages className="hidden bg-night/75! backdrop-blur-xl sm:mb-3 sm:ml-auto sm:block sm:max-w-md lg:absolute lg:right-8 lg:top-8 lg:z-10 lg:mb-0 lg:ml-0 lg:w-[28rem] lg:max-w-none" />
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/35 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md sm:text-sm">
              <span aria-hidden="true" className="live-dot h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
              {openCount > 0
                ? (openCount === 1 ? t("home.liveOpenOne") : t("home.liveOpenMany")).replace("{n}", String(openCount))
                : tc("home.liveTonight")}
            </p>

            <h1 className="mt-3 max-w-4xl font-display text-[2.15rem] leading-[0.98] tracking-tight text-white [text-shadow:0_2px_30px_rgba(0,0,0,0.45)] sm:mt-5 sm:text-6xl lg:text-[5.25rem]">
              {tc("home.hero")}
              <span
                className="block bg-clip-text pb-1 text-transparent"
                style={{ backgroundImage: "linear-gradient(90deg, #6cf2f2 0%, #3b82ff 35%, #a855f7 68%, #ec4899 100%)" }}
              >
                {t("home.hero_accent")}
              </span>
            </h1>
            <p className="mt-5 hidden max-w-xl text-lg leading-relaxed text-zinc-200 sm:block">{tc("home.subtitle")}</p>

            <form onSubmit={handleSearch} role="search" className="relative z-20 mt-3 max-w-2xl sm:mt-7">
              <div ref={searchBoxRef} className="scroll-mt-24">
              <div className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 p-1.5 pl-5 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl transition focus-within:border-cyan-300/60 focus-within:bg-white/[0.14]">
                <Icon name="search" className="h-5 w-5 shrink-0 text-white/70" />
                <label htmlFor="home-search" className="sr-only">
                  {t("home.searchLabel")}
                </label>
                <input
                  id="home-search"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setSuggestOpen(true) }}
                  onFocus={() => {
                    setSuggestOpen(true)
                    // En el móvil se sube el buscador hasta debajo de la cabecera (cuando el teclado ya ha
                    // salido), para que las sugerencias quepan entre él y el teclado.
                    if (window.matchMedia("(max-width: 767px)").matches) {
                      window.setTimeout(() => searchBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 350)
                    }
                  }}
                  onKeyDown={onSearchKey}
                  role="combobox"
                  aria-expanded={suggestOpen && search.trim().length > 0}
                  aria-controls="home-search-suggestions"
                  aria-autocomplete="list"
                  aria-activedescendant={activeIdx >= 0 ? `home-sugg-${activeIdx}` : undefined}
                  autoComplete="off"
                  enterKeyHint="search"
                  style={{ outline: "none" }}
                  placeholder={t("home.searchPlaceholder")}
                  className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-white outline-none focus-visible:outline-none placeholder:text-white/60"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-full px-5 py-3 text-sm font-bold text-white shadow-[0_8px_24px_-8px_rgba(236,72,153,0.7)] transition hover:opacity-90 sm:px-7"
                  style={{ background: "linear-gradient(135deg, #a855f7 0%, #ec4899 100%)" }}
                >
                  {t("home.search")}
                </button>
              </div>

              {suggestOpen && !search.trim() && (tryStyles.length > 0 || zoneChips.length > 0) && (
                <div
                  id="home-search-try"
                  role="group"
                  aria-label={t("home.searchTry")}
                  className="absolute inset-x-0 top-full mt-2 overflow-y-auto overscroll-contain rounded-card border border-white/10 bg-surface/95 p-4 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl"
                  style={{ maxHeight: suggestMax ?? undefined }}
                >
                  <p className="flex items-center gap-2 text-xs font-semibold text-zinc-400">
                    <NocOwl size={30} pose="lupa" mood="open" seasonal={false} />
                    {t("home.searchTry")}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {tryStyles.map((st) => (
                      <Link
                        key={st.slug}
                        href={`/musica/${st.slug}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-2 text-sm font-semibold capitalize text-ink transition hover:border-cyan-300/50 hover:bg-white/10"
                      >
                        <Icon name="music" className="h-3.5 w-3.5 text-cyan-300" />
                        {t(`areas.style.${st.slug}`)}
                      </Link>
                    ))}
                    {zoneChips.slice(0, 5).map((z) => (
                      <Link
                        key={z.slug}
                        href={areaHref(z.name)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-2 text-sm font-semibold text-ink transition hover:border-pink-300/50 hover:bg-white/10"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#ff86bf]" aria-hidden="true" />
                        {z.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {suggestOpen && search.trim() && (
                <div
                  id="home-search-suggestions"
                  role="listbox"
                  className="absolute inset-x-0 top-full mt-2 overflow-y-auto overscroll-contain rounded-card border border-white/10 bg-surface/95 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl"
                  style={{ maxHeight: suggestMax ?? undefined }}
                >
                  {suggestions.length === 0 ? (
                    <p className="px-5 py-4 text-sm text-zinc-400">
                      {sx.none} «{search.trim()}»
                    </p>
                  ) : (
                    <>
                      <ul>
                        {suggestions.map((c, i) => (
                          <li key={c.id} id={`home-sugg-${i}`} role="option" aria-selected={i === activeIdx}>
                            <Link
                              href={clubHref(c)}
                              onMouseEnter={() => setActiveIdx(i)}
                              className={`flex items-center gap-3 px-3 py-2.5 transition ${i === activeIdx ? "bg-white/[0.08]" : "hover:bg-white/[0.05]"}`}
                            >
                              <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-ctl bg-white/5">
                                <Image src={c.image || FALLBACK_IMAGE} alt="" fill sizes="44px" unoptimized={!c.image} className="object-cover" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-ink">{c.name}</span>
                                <span className="block truncate text-xs text-zinc-400">{[c.neighborhood || otherCityName(c) || "Barcelona", ct.music(c.music)].filter(Boolean).join(" · ")}</span>
                              </span>
                              {openMap[c.id] && <span className="shrink-0 text-xs font-semibold text-open">{t("clubPage.openNow")}</span>}
                            </Link>
                          </li>
                        ))}
                      </ul>
                      <Link
                        href={allResultsHref}
                        className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3 text-sm font-semibold text-brand-soft hover:bg-white/[0.05]"
                      >
                        <span>{sx.all}</span>
                        <span className="text-xs font-normal text-zinc-400">{matches.length} {matches.length === 1 ? sx.one : sx.many}</span>
                      </Link>
                    </>
                  )}
                </div>
              )}
              </div>
            </form>

            {/* Cifras de la app: estáticas (sin animación ni contador que suba), solo para dar
               una idea rápida de tamaño antes de los accesos rápidos. */}
            <div className="mt-6 hidden flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-200 sm:flex">
              <span>
                <strong className="font-display text-base text-white">{roughly(clubs.length, 10)}+</strong> {tc("home.statsClubs")}
              </span>
              {/* Solo eventos que aún no han pasado, y la cifra exacta mientras sean pocos (con
                  "+90" se prometía mucho más de lo que había). Sin eventos, no se enseña. */}
              {!previewing && eventsCount > 0 && (
                <span>
                  <strong className="font-display text-base text-white">{eventsCount < 20 ? eventsCount : `${roughly(eventsCount)}+`}</strong> {t("home.statsEvents")}
                </span>
              )}
              {essentialsCount > 0 && (
                <span>
                  <strong className="font-display text-base text-white">{roughly(essentialsCount)}+</strong> {t("home.statsEssentials")}
                </span>
              )}
            </div>

            {renderQuickLinks("scrollbar-none -mx-4 mt-5 hidden gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex sm:flex-wrap sm:px-0")}
          </div>
        </section>

        {/* PRIMER RETO: solo para quien acaba de crear la cuenta y aún tiene pocos sitios guardados */}
        <WelcomeChallenge wide />

        {/* TOP 3 DE NOCTUA: solo si lo habéis puesto desde /admin/recomendados */}
        <TopPicks data={previewing ? null : picks} />

        {/* AHORA EN LOS LOCALES (28/11/2026): historias de 24 h que suben los locales. No sale nada si no hay ninguna. */}
        <StoriesRow />

        {/* ESTA NOCHE: carrusel en la primera pantalla */}
        <section className="mx-auto max-w-7xl px-4 pt-2 sm:px-6" aria-labelledby="tonight-title">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 id="tonight-title" className="text-lg font-semibold sm:text-xl">
                {zoneName
                  ? (tonight.anyOpen ? t("home.openNowIn") : t("home.tonightIn")).replace("{zone}", zoneName)
                  : tonight.anyOpen
                    ? geo.pos ? t("home.openNearYou") : t("home.openNow")
                    : t("home.forTonight")}
              </h2>
              {geo.error && <p className="mt-1 text-sm text-warn">{geo.error}</p>}
            </div>
            <Link
              href={zone ? (zoneName ? areaHref(zoneName) : `/barrio/${zone}`) : tonight.anyOpen ? "/clubs?open=1" : "/clubs"}
              className="shrink-0 text-sm font-semibold text-zinc-300 hover:text-ink"
            >
              {t("home.seeAll")}
            </Link>
          </div>

          {/* ZONA: «Cerca de mí» y los barrios con más locales. Al pulsar uno, el carrusel de abajo
             enseña solo ese barrio (primero lo abierto ahora). */}
          {zoneChips.length > 0 && (
            <div role="group" aria-label={t("home.zonesLabel")} className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              <button
                type="button"
                onClick={pickNear}
                aria-pressed={!zone && !!geo.pos}
                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                  !zone && geo.pos ? "bg-ink text-night" : "border border-transparent bg-[#23202d] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[#2c2937]"
                }`}
              >
                {geo.locating ? t("home.locating") : t("home.tabNear")}
              </button>
              {zoneChips.map((z) => (
                <button
                  key={z.slug}
                  type="button"
                  onClick={() => pickZone(z.slug, z.name)}
                  aria-pressed={zone === z.slug}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                    zone === z.slug ? "bg-ink text-night" : "border border-transparent bg-[#23202d] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[#2c2937]"
                  }`}
                >
                  {z.name}
                </button>
              ))}
            </div>
          )}
          <div className="relative -mx-4 mt-4 sm:mx-0">
            {/* Se desliza solo, despacio, hacia la izquierda (se para al tocarlo o con el ratón encima) */}
            <AutoScrollRow resetKey={zone ?? (geo.pos ? "near" : "all")} className="scroll-x-thin flex gap-3 overflow-x-auto px-4 pb-2 sm:px-0">
              {tonight.list.map((club) => {
                const d = dist(club)
                return <TonightTile key={club.id} club={club} openNow={isOpen(club)} distance={d !== null ? formatDistance(d) : null} featured={featureOf(club)} />
              })}
            </AutoScrollRow>
            {/* Pista visual de que hay más locales deslizando a la derecha (el móvil no siempre
               deja ver la barra de scroll). */}
            {tonight.list.length > 2 && (
              <div className="pointer-events-none absolute right-0 top-0 bottom-2 w-10 bg-gradient-to-l from-night to-transparent sm:hidden" />
            )}
          </div>
        </section>

        {/* SORPRÉNDEME (15/11/2026): justo debajo del carrusel de «Esta noche» (antes iba tras las puertas de Explora y los ambientes,
            casi al final del primer tramo de la portada), con su tarjeta con borde de neón. */}
        <section className="mx-auto mt-6 max-w-7xl px-4 sm:mt-8 sm:px-6">
          <SurpriseMe clubs={clubs} />
        </section>

        {/* CÓMO VOLVER A CASA: estado del metro de esta noche, NitBus (en Madrid, búhos) y taxi; en Madrid, con su metro y sus búhos (15/11/2026) */}
        <HomeGetHome />

        {/* EXPLORA NOCTUA: puertas a mapa, plan y esenciales */}
        <ExploreDoors />

        {/* MENSAJES en el móvil (16/11/2026): antes iban justo debajo del carrusel de «Esta noche», pegados a la tarjeta de Sorpréndeme.
            Ahora van aquí, entre las puertas de Explora y los ambientes (con el metro y Explora de por medio). En pantalla grande no se ve: ahí
            el mismo componente va arriba a la derecha de la portada. Si no hay mensaje (o se cerró con la X) el contenedor queda
            vacío y `empty:hidden` lo quita con su margen. */}
        <div className="mx-auto mt-12 max-w-7xl px-4 empty:hidden sm:hidden">
          <HomeMessages />
        </div>

        {/* ¿QUÉ TE APETECE? un ambiente = una puerta a los locales donde suena */}
        <StylesSection clubs={clubs} openMap={openMap} mounted={mounted} />

        <section className="mx-auto mt-10 max-w-7xl px-4 sm:px-6">
          <ReferralBanner />
        </section>

        {/* DESTACADOS con filtros */}
        <section className="mx-auto mt-14 max-w-7xl px-4 sm:px-6" aria-labelledby="featured-title">
          <h2 id="featured-title" className="font-display text-3xl sm:text-4xl">
            {t("home.featured")}
          </h2>
          <div role="tablist" className="scrollbar-none -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                role="tab"
                aria-selected={activeTab === tab.key}
                onClick={() => selectTab(tab.key)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  activeTab === tab.key ? "bg-ink text-night" : "border border-transparent bg-[#23202d] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[#2c2937]"
                }`}
              >
                {t(tab.label)}
              </button>
            ))}
          </div>

          {activeTab === "near" && geo.error && <p className="mt-4 text-sm text-warn">{geo.error}</p>}

          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {displayed.length === 0 ? (
              <p className="col-span-full py-12 text-center text-zinc-400">{t("home.noResults")}</p>
            ) : (
              displayed.map((club) => {
                const d = dist(club)
                return <ClubTile key={club.id} club={club} openNow={isOpen(club)} distance={activeTab === "near" && d !== null ? formatDistance(d) : null} section="featured" />
              })
            )}
          </div>

          <div className="mt-8 text-center">
            <Link
              href="/clubs"
              className="btn-pill btn-secondary inline-flex items-center gap-2 px-6 py-3 text-sm"
            >
              {t("home.exploreAll").replace("{n}", String(clubs.length))} <Icon name="arrow" className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <AreasSection />

        {/* Qué es Noctua — visible (antes estaba oculto solo para la verificación de Google) */}
        <section className="mx-auto mt-16 max-w-7xl px-4 sm:px-6" aria-labelledby="about-title">
          <div className="relative overflow-hidden rounded-card border border-white/10 bg-surface p-6 sm:p-8">
            <span aria-hidden="true" className="pointer-events-none absolute -left-12 -top-16 h-40 w-40 rounded-full bg-[#a855f7]/20 blur-3xl" />
            <span aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-10 h-40 w-40 rounded-full bg-[#3b82ff]/20 blur-3xl" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px"
              style={{ background: "linear-gradient(90deg, transparent, #6cf2f2 25%, #3b82ff 50%, #a855f7 75%, transparent)" }}
            />
            <h2 id="about-title" className="relative font-display text-2xl sm:text-3xl">{t("home.about_title")}</h2>
            <p className="relative mt-3 max-w-prose text-[15px] leading-relaxed text-zinc-300">{tc("home.about_text")}</p>
          </div>
        </section>
      </main>

      <Footer />
      <BottomNav />
    </>
  )
}
