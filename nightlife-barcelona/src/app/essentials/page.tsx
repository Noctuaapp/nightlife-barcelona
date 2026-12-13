"use client"

import { useEffect, useState } from "react"
import Link from "../../components/system/CityLink"
import { Search, X, LocateFixed, Plus } from "lucide-react"
import { ESSENTIAL_SUGGESTION_XP } from "../../lib/xp"
import Header from "../../components/layout/Header"
import BottomNav from "../../components/layout/BottomNav"
import ExploreSwitch from "../../components/nightlife/ExploreSwitch"
import SectionHero from "../../components/ui/SectionHero"
import EssentialPhoto from "../../components/essentials/EssentialPhoto"
import HomeGetHome from "../../components/home/HomeGetHome"
import { LiveNowGrid, NearRadar, CategoryDirectory, CategoryChips, type LiveCard, type DirGroup } from "../../components/essentials/EssentialsSections"
import EmergencyBar from "../../components/essentials/EmergencyBar"
import { supabase } from "../../lib/supabase"
import { fetchEssentialsList } from "../../lib/essentialsFetch"
import { cleanEssential, isShownEssential } from "../../lib/essentials"
import { essentialsOfCity } from "../../lib/cityEssentials"
import { useSelectedCity } from "../../lib/previewCity"
import { suggestHref } from "../../lib/essentialSuggestions"
import { useCityT } from "../../lib/useCityT"
import { useLanguage } from "../../context/LanguageContext"
import { distanceInMeters, formatDistance, walkingMinutes } from "../../lib/geo"
import { availabilityOf, availabilityClass } from "../../lib/availability"
import { categoryInfo, categoryRank, categoryNameKey, categoryDescKey, groupNameKey, usesOwnPhoto, essentialEntryHref, ESSENTIAL_GROUPS } from "../../lib/essentialCategories"
import ScrollRow from "../../components/ui/ScrollRow"

// Portada de Esenciales. Rediseñada el 27/11/2026 (la anterior, de tarjetas iguales con un icono de marca de agua, parecía
// una versión beta): buscador; «Ahora mismo» con el rótulo de la calle de farmacia, cajero, comida y súper y cuántos hay
// abiertos; «Cerca de ti» con un radar; «Cómo volver a casa» (el mismo bloque del plano de metro de la portada de la web) y
// un directorio por grupos con lo abierto ahora. Las piezas están en components/essentials/EssentialsSections.tsx.

export default function EssentialsPage() {
  const [essentials, setEssentials] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [nearMe, setNearMe] = useState(false)
  // Filtro por categoría dentro de "cerca de mí": antes mezclaba cualquier tipo de esencial en
  // los resultados ordenados por distancia, sin forma de pedir "solo cajeros cerca" o similar.
  const [nearMeCategory, setNearMeCategory] = useState("All")
  const [locating, setLocating] = useState(false)
  const [locationDenied, setLocationDenied] = useState(false)
  const { t } = useLanguage()
  // Madrid (vista previa del admin, 14/11/2026): sus esenciales se piden por su rectángulo, ocultos incluidos, y los textos que
  // nombran la ciudad cambian (lib/cityText.ts). En Barcelona todo sigue igual que antes.
  const city = useSelectedCity()
  const tc = useCityT()

  useEffect(() => {
    let alive = true
    setLoading(true)
    // Por páginas: con las paradas de Nitbus hay más de 1.000 esenciales (ver lib/fetchAll).
    // De 4 en 4 páginas a la vez (lib/fetchAll): la tabla pasa de las 3.000 filas.
    // Solo las columnas que usa la portada (lib/essentialsFetch.ts): antes `select=*` arrastraba descripciones, enlaces y notas de 3.000+ filas.
    fetchEssentialsList(supabase, city).then((data) => {
      if (!alive) return
      setEssentials(essentialsOfCity(data.map(cleanEssential).filter(isShownEssential), city))
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [city])

  useEffect(() => {
    // Solo se usa la ubicación sin preguntar si el usuario ya la había permitido antes.
    if (navigator.geolocation && navigator.permissions) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((r) => {
          if (r.state === "granted") {
            navigator.geolocation.getCurrentPosition(
              (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
              () => {},
              { timeout: 6000 }
            )
          }
        })
        .catch(() => {})
    }
  }, [])

  // Solo las categorías del catálogo (lib/essentialCategories.ts): Hotel y Transport ya no salen aunque
  // queden filas en la base, y de Taxi se descartan las oficinas de Uber/Cabify (isShownEssential).
  const categories = Array.from(new Set(essentials.map((e) => e.category))).sort((a, b) => categoryRank(a) - categoryRank(b))
  const itemsByCategory = (cat: string) => essentials.filter((e) => e.category === cat)
  // «Cerca de ti» (2/11/2026): no sugiere Metro ni Nitbus. Una parada o estación se busca en su propia
  // página o en Maps, y con cientos de paradas llenaban la lista y tapaban farmacias, súper, comida…
  // Siguen en su sección «Transporte» y en la búsqueda por nombre.
  // Bicing tiene cientos de estaciones y llenaban "Cerca de ti" (06/11/2026); sigue en su propia categoría.
  const NEAR_EXCLUDED = new Set(["Metro", "Nitbus", "Bicing", "BiciMAD"])
  const nearCategories = categories.filter((c) => !NEAR_EXCLUDED.has(c))
  const openCount = (cat: string) => itemsByCategory(cat).filter((e) => availabilityOf(e).counts).length

  const nearby = userLocation
    ? essentials
        .filter((e) => e.latitude && e.longitude && !NEAR_EXCLUDED.has(e.category))
        .map((e) => ({ ...e, _dist: distanceInMeters(userLocation.lat, userLocation.lng, Number(e.latitude), Number(e.longitude)) }))
        .sort((a, b) => a._dist - b._dist)
        .slice(0, 8)
    : []

  // Lo más cercano de cada categoría de uso diario (04/11/2026): con tu ubicación, cada tarjeta de
  // «Ahora» enseña el sitio abierto más cercano (o, si no hay ninguno abierto, el más cercano) en vez
  // de un recuento. Es lo que se usa entre semana: farmacia, cajero, comida, súper.
  const closestOf = (cat: string) => {
    if (!userLocation) return null
    const list = itemsByCategory(cat)
      .filter((e) => e.latitude && e.longitude)
      .map((e) => ({ ...e, _dist: distanceInMeters(userLocation.lat, userLocation.lng, Number(e.latitude), Number(e.longitude)), _open: availabilityOf(e).counts }))
      .sort((a, b) => a._dist - b._dist)
    return list.find((e) => e._open) || list[0] || null
  }

  const toggleNearMe = () => {
    if (nearMe) {
      setNearMe(false)
      return
    }
    setNearMe(true)
    setLocationDenied(false)
    if (userLocation) return
    if (!navigator.geolocation) {
      setLocationDenied(true)
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setLocating(false)
      },
      () => {
        setLocationDenied(true)
        setLocating(false)
      },
      { timeout: 8000 }
    )
  }

  const showResults = !!search.trim() || nearMe
  const q = search.trim().toLowerCase()
  const textMatches = q
    ? essentials.filter((e) =>
        [e.name, e.category, t(categoryNameKey(e.category || "")), e.neighborhood, e.address].some((v) => typeof v === "string" && v.toLowerCase().includes(q))
      )
    : essentials

  const searchResults: any[] = nearMe
    ? userLocation
      ? textMatches
          .filter((e) => e.latitude && e.longitude)
          .filter((e) => !NEAR_EXCLUDED.has(e.category))
          .filter((e) => nearMeCategory === "All" || e.category === nearMeCategory)
          .map((e) => ({ ...e, _dist: distanceInMeters(userLocation.lat, userLocation.lng, Number(e.latitude), Number(e.longitude)) }))
          .sort((a, b) => a._dist - b._dist)
          .slice(0, 30)
      : []
    : q
    ? textMatches.slice(0, 60)
    : []

  // Sitios publicados por categoría: el botón «Me ha pasado algo» solo ofrece atajos con datos, y la lista
  // de categorías solo enseña las que llegan a su mínimo (no se enseñan categorías de relleno).
  const countsByCategory: Record<string, number> = {}
  for (const e of essentials) countsByCategory[e.category] = (countsByCategory[e.category] || 0) + 1
  const listedCategories = categories.filter((c) => (countsByCategory[c] || 0) >= categoryInfo(c).minPlaces)

  // Pide la ubicación sin pasar a la lista de resultados (botón del radar «Cerca de ti»).
  const locate = () => {
    setLocationDenied(false)
    if (!navigator.geolocation) {
      setLocationDenied(true)
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setLocating(false)
      },
      () => {
        setLocationDenied(true)
        setLocating(false)
      },
      { timeout: 8000 }
    )
  }

  // «Ahora mismo»: las cuatro que más se buscan de noche, con cuántos hay abiertos y, con ubicación, el más cercano.
  // Hasta `n` sitios abiertos de una categoría: con ubicación, los más cercanos; sin ella, unos cuantos que cambian cada día.
  const openPicks = (cat: string, n: number): any[] => {
    const open = itemsByCategory(cat).filter((e) => availabilityOf(e).counts)
    if (userLocation) {
      return open
        .filter((e) => e.latitude && e.longitude)
        .map((e) => ({ ...e, _dist: distanceInMeters(userLocation.lat, userLocation.lng, Number(e.latitude), Number(e.longitude)) }))
        .sort((a, b) => a._dist - b._dist)
        .slice(0, n)
    }
    const day = new Date().toISOString().slice(0, 10)
    const hash = (x: string) => [...x].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)
    return [...open].sort((a, b) => hash(day + a.id) - hash(day + b.id)).slice(0, n)
  }

  // El súper es la pieza grande (27/11/2026, a petición de Jordi) y enseña hasta tres abiertos: los más cercanos si hay
  // ubicación y, si no, tres al azar del día (siempre los mismos durante el día, para que no bailen al recargar).
  const liveCards: LiveCard[] = (["Supermarket", "Pharmacy", "ATM", "Food"] as const)
    .filter((cat) => itemsByCategory(cat).length > 0)
    .map((cat) => {
      const info = categoryInfo(cat)
      const close = closestOf(cat)
      return {
        cat,
        title: t(categoryNameKey(cat)),
        href: close ? `/essentials/${info.slug}?id=${close.id}` : `/essentials/${info.slug}`,
        open: openCount(cat),
        total: itemsByCategory(cat).length,
        nearest: close ? { name: close.name, dist: close._dist, open: close._open } : null,
        picks: cat === "Supermarket" ? openPicks(cat, 3).map((e) => ({ id: e.id, name: e.name, sub: e._dist != null ? `${formatDistance(e._dist)} · ${t("essentialsPage.walkMin").replace("{n}", String(walkingMinutes(e._dist)))}` : e.neighborhood || "", href: `/essentials/${info.slug}?id=${e.id}` })) : undefined,
      }
    })

  // Directorio por grupos. «Abiertos ahora» solo en las categorías con horario (en las de siempre abiertas, como parkings o
  // Bicing, sería el total y no diría nada).
  const NO_OPEN_COUNT = new Set(["Metro", "Nitbus"])
  const dirGroups: DirGroup[] = ESSENTIAL_GROUPS.map((g) => ({
    group: g,
    name: t(groupNameKey(g)),
    rows: listedCategories
      .filter((c) => categoryInfo(c).group === g)
      .map((cat) => {
        const info = categoryInfo(cat)
        return {
          cat,
          name: t(categoryNameKey(cat)),
          desc: tc(categoryDescKey(cat)),
          href: essentialEntryHref(info.slug, city),
          total: itemsByCategory(cat).length,
          // Metro y Nitbus son estaciones y paradas: «1 abierto» no dice nada (27/11/2026). Se enseña cuántas hay.
          open: info.availability === "schedule" && !NO_OPEN_COUNT.has(cat) ? openCount(cat) : null,
        }
      }),
  })).filter((g) => g.rows.length > 0)

  const sectionTitle = "mb-4 text-lg font-semibold text-ink"

  return (
    <>
      <Header />
      <main className="min-h-screen bg-night pb-40 text-ink">
        {/* PORTADA con la foto de la web (03/11/2026), igual que Clubs y Eventos. */}
        <SectionHero
          section="essentials"
          title={tc("essentials.subtitle")}
          subtitle={tc("essentialsPage.intro")}
          pill={tc("home.liveTonight")}
          switcher={<ExploreSwitch active="essentials" />}
        >
          {/* 13/12/2026: buscador y «Cerca de mí» en la misma fila también en el móvil (antes, uno debajo del otro). */}
          <div className="mt-4 flex max-w-2xl gap-2 sm:mt-6 sm:gap-3">
            <div className="group flex min-w-0 flex-1 items-center gap-3 rounded-full border border-white/20 bg-black/40 px-4 py-3 backdrop-blur-md transition focus-within:border-brand sm:px-5">
              <Search size={18} className="shrink-0 text-zinc-300 group-focus-within:text-brand-soft" />
              <input
                type="search"
                placeholder={t("essentialsPage.searchPlaceholder")}
                aria-label={t("essentialsPage.searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-transparent text-base text-ink outline-none focus-visible:outline-none placeholder:text-zinc-300"
              />
              {search && (
                <button onClick={() => setSearch("")} className="text-zinc-300 hover:text-ink" aria-label={t("explorer.clearSearch")}>
                  <X size={16} />
                </button>
              )}
            </div>
            <button
              onClick={toggleNearMe}
              aria-pressed={nearMe}
              className={`flex shrink-0 items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold transition sm:px-5 ${
                nearMe ? "bg-white text-[#0a0910]" : "border border-white/20 bg-black/40 text-zinc-100 backdrop-blur-md hover:bg-white/10"
              }`}
            >
              <LocateFixed size={16} /> {t("explorer.near")}
            </button>
          </div>
          {/* Atajos a cada categoría (27/11/2026) */}
          {!loading && (
            <div className="max-w-4xl">
              <CategoryChips items={listedCategories.map((cat) => ({ cat, name: t(categoryNameKey(cat)), href: essentialEntryHref(categoryInfo(cat).slug, city) }))} />
            </div>
          )}
        </SectionHero>

        {showResults ? (
          <section className="mx-auto mt-8 max-w-7xl px-4">
            {nearMe && userLocation && (
              <ScrollRow className="mb-4" innerClassName="gap-2.5 pb-1">
                {["All", ...nearCategories].map((c) => (
                  <button
                    key={c}
                    onClick={() => setNearMeCategory(c)}
                    className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                      nearMeCategory === c ? "bg-white text-[#0a0910]" : "border border-transparent bg-[#23202d] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[#2c2937]"
                    }`}
                  >
                    {c === "All" ? t("essentialsPage.allSubcategories") : t(categoryNameKey(c))}
                  </button>
                ))}
              </ScrollRow>
            )}
            <p className="mb-4 text-sm text-zinc-400" aria-live="polite">
              {nearMe && !userLocation
                ? locating
                  ? t("explorer.locating")
                  : locationDenied
                  ? t("geo.denied")
                  : t("essentialsPage.allowLocation")
                : (searchResults.length === 1 ? t("essentialsPage.resultOne") : t("essentialsPage.resultMany")).replace("{n}", String(searchResults.length)) +
                  (nearMe ? ` · ${t("essentialsPage.byDistance")}` : "")}
            </p>
            {nearMe && !userLocation ? null : searchResults.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-lg font-semibold text-zinc-200">{t("essentialsPage.noResults")}</p>
                <p className="mt-2 text-sm text-zinc-400">{t("essentialsPage.noResultsHint")}</p>
                <Link href={suggestHref(city)} className="mt-4 inline-block text-sm font-semibold text-brand-soft underline underline-offset-4 hover:text-ink">
                  {t("essentialsSuggest.noResultsLink")}
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {searchResults.map((item) => {
                  const info = categoryInfo(item.category)
                  const CatIcon = info.icon
                  const st = availabilityOf(item, t)
                  return (
                    <Link
                      key={item.id}
                      href={essentialEntryHref(info.slug, city)}
                      className="flex items-start gap-4 rounded-card border border-white/10 bg-surface p-4 transition hover:border-white/25"
                    >
                      <EssentialPhoto src={usesOwnPhoto(item.category) ? item.image : null} alt={item.name} icon={<CatIcon size={26} />} color="#7c5cff" className="h-16 w-16 shrink-0 rounded-ctl" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{item.name}</p>
                        <p className="mt-0.5 truncate text-sm text-zinc-400">
                          {[t(categoryNameKey(item.category)), item.neighborhood].filter(Boolean).join(" · ")}
                        </p>
                        {item._dist != null && (
                          <p className="mt-1 text-sm font-semibold text-ink">
                            {formatDistance(item._dist)} · {t("essentialsPage.walkMin").replace("{n}", String(walkingMinutes(item._dist)))}
                          </p>
                        )}
                        {st.label && <p className={`mt-1 text-xs font-semibold ${availabilityClass(st)}`}>{st.label}</p>}
                        {item.highFee && <p className="mt-1 text-xs font-semibold text-warn">{t("essentialsPage.highFee")}</p>}
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* «¿Nos faltan esenciales? ¡Ayúdanos!» (31/10/2026; arriba del todo desde el 27/11/2026): formulario para proponer
                uno nuevo. Si se comprueba y es correcto, da XP (supabase/62). */}
            <section className="mx-auto mt-8 max-w-7xl px-4">
              <Link href={suggestHref(city)} className="ess-suggest group">
                <span className="ess-suggest-plus">
                  <Plus size={22} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-snug text-ink sm:text-base">{t("essentialsSuggest.boxTitle")}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-zinc-300">
                    {t("essentialsSuggest.boxBody").replace("{xp}", String(ESSENTIAL_SUGGESTION_XP))}
                  </span>
                </span>
                <span className="ess-suggest-xp" aria-hidden="true">+{ESSENTIAL_SUGGESTION_XP} XP</span>
                <span className="btn-pill btn-primary hidden shrink-0 px-4 py-2.5 text-sm sm:block">{t("essentialsSuggest.boxButton")}</span>
              </Link>
            </section>

            {/* AHORA MISMO: rótulos de la calle y lo abierto en este momento */}
            <section className="mx-auto mt-8 max-w-7xl px-4">
              <h2 className={sectionTitle}>{t("essentialsPage.nowTitle")}</h2>
              {loading ? (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-52 animate-pulse rounded-card bg-surface" />
                  ))}
                </div>
              ) : (
                <LiveNowGrid cards={liveCards} t={t} />
              )}
            </section>

            {/* CERCA DE TI: radar con lo que hay alrededor (o la invitación a activar la ubicación) */}
            {!loading && essentials.length > 0 && (!userLocation || nearby.length > 0) && (
              <section className="mx-auto mt-10 max-w-7xl px-4">
                <h2 className={sectionTitle}>{t("essentialsPage.nearTitle")}</h2>
                <NearRadar
                  center={userLocation}
                  items={nearby.map((e) => {
                    const st = availabilityOf(e, t)
                    return {
                      id: e.id,
                      name: e.name,
                      category: e.category,
                      neighborhood: e.neighborhood,
                      latitude: Number(e.latitude),
                      longitude: Number(e.longitude),
                      _dist: e._dist,
                      href: `/essentials/${categoryInfo(e.category).slug}?id=${e.id}`,
                      status: st.label ? { label: st.label, cls: availabilityClass(st) } : undefined,
                    }
                  })}
                  t={t}
                  catName={(c) => t(categoryNameKey(c))}
                  onLocate={locate}
                  locating={locating}
                  denied={locationDenied}
                />
              </section>
            )}

            {/* CÓMO VOLVER A CASA: el mismo bloque de la portada de la web (plano de metro, NitBus y taxi) */}
            <HomeGetHome />


            <section className="mx-auto mt-10 max-w-7xl px-4 pb-24">
              <h2 className={sectionTitle}>{t("essentialsPage.allTitle")}</h2>
              {loading ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-64 animate-pulse rounded-card bg-surface" />
                  ))}
                </div>
              ) : dirGroups.length === 0 ? (
                <p className="py-12 text-center text-zinc-400">{t("essentialsPage.empty")}</p>
              ) : (
                <CategoryDirectory groups={dirGroups} t={t} />
              )}
            </section>
          </>
        )}

        {/* «Me ha pasado algo» va abajo del todo (06/11/2026): arriba descolocaba la portada. */}
        <EmergencyBar counts={countsByCategory} />
      </main>
      <BottomNav />
    </>
  )
}
