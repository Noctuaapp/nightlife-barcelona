"use client"

import Link from "../system/CityLink"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import ClubCard from "./ClubCard"
import { useLanguage } from "../../context/LanguageContext"
import { useCityT } from "../../lib/useCityT"
import type { DbRow } from "../../lib/clubQueries"
import type { AreaLink } from "../../lib/areas"
import { areaHref } from "../../lib/zonePages"
import type { AreaFacts } from "../../lib/areaFacts"
import NightBackdrop from "../ui/NightBackdrop"
import { effectiveOpenNow } from "../../lib/scheduleNotices"
import { featureLevels, featuredFirst, useActiveFeatures } from "../../lib/featured"
import { freshLiveStatus, useRecentLiveStatuses } from "../../lib/liveStatus"

// Listado de una página de barrio (/barrio/[slug]), de zona (/zona/[slug]) o de estilo musical
// (/musica/[slug]). El servidor ya filtra y ordena los locales; aquí solo se pinta con los textos
// traducidos. Desde el 29/10/2026 lleva además un bloque «Datos de…» con lo que sabemos de los
// locales de la zona (entrada, horario, metro...), porque Search Console marcaba estas páginas como
// poco útiles: una frase de introducción y una lista de nombres.

type Props = {
  kind: "barrio" | "musica" | "zona"
  slug: string
  name: string
  clubs: DbRow[]
  neighborhoods: AreaLink[]
  styles: AreaLink[]
  zones?: AreaLink[]
  facts?: AreaFacts | null
}

export default function AreaListing({ kind, slug, name, clubs, neighborhoods, styles, zones = [], facts = null }: Props) {
  const { t, locale } = useLanguage()
  // Estado que marca el dueño, pedido al día (la página está en caché; 04/12/2026).
  const liveNow = useRecentLiveStatuses()
  // Textos que nombran la ciudad (títulos, introducciones, cifras): en Madrid salen los de Madrid (lib/cityText.ts).
  const tc = useCityT()
  const translated = (key: string, fallback: string) => {
    const v = tc(key)
    return v === key ? fallback : v
  }
  const styleName = (s: string, fallback: string) => {
    const v = translated(`areas.style.${s}`, fallback)
    return v.charAt(0).toUpperCase() + v.slice(1)
  }
  const fill = (key: string, vars: Record<string, string | number>) =>
    Object.entries(vars).reduce((text, [k, v]) => text.split(`{${k}}`).join(String(v)), tc(key))
  const euros = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 1 })

  const displayName = kind === "musica" ? translated(`areas.style.${slug}`, name) : name
  const rawTitle = (kind === "barrio" ? t("areas.titleBarrio") : kind === "zona" ? t("areas.titleZona") : tc("areas.titleStyle")).replace("{name}", displayName)
  const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1)
  const intro =
    kind === "zona"
      ? t("areas.genericZona").replace("{name}", displayName)
      : translated(`areas.intro.${slug}`, (kind === "barrio" ? tc("areas.genericBarrio") : tc("areas.genericStyle")).replace("{name}", displayName))

  const otherBarrios = neighborhoods.filter((n) => !(kind === "barrio" && n.slug === slug)).slice(0, 14)
  const otherStyles = styles.filter((s) => !(kind === "musica" && s.slug === slug))
  const otherZones = zones.filter((z) => !(kind === "zona" && z.slug === slug))

  const chip = "btn-pill btn-secondary px-3.5 py-2 text-sm"

  // «Abiertos ahora» (14/11/2026). La portada enseña «3 abiertos» en cada estilo, pero al entrar no había forma de
  // quedarse solo con esos. Ahora hay un filtro, y la portada enlaza con ?open=1 para llegar ya filtrado. Depende de la
  // hora, así que se calcula tras montar (el HTML del servidor lleva siempre la lista entera) y se refresca cada minuto.
  const [mounted, setMounted] = useState(false)
  const [openOnly, setOpenOnly] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    setMounted(true)
    try {
      if (new URLSearchParams(window.location.search).get("open") === "1") setOpenOnly(true)
    } catch {
      /* sin acceso a la URL: la lista sale entera */
    }
    const id = window.setInterval(() => setTick((n) => n + 1), 60000)
    return () => window.clearInterval(id)
  }, [])
  const openIds = useMemo(() => {
    if (!mounted) return null
    const ids = new Set<unknown>()
    for (const c of clubs) {
      if (effectiveOpenNow({ hours: c.hours, open_days: c.open_days, schedule_notices: c.schedule_notices, temporarily_closed: c.temporarily_closed }) === true) ids.add(c.id)
    }
    return ids
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubs, mounted, tick])
  const openCount = openIds?.size ?? 0
  const filtering = openOnly && openIds !== null
  // Destacados de pago (29/11/2026, lib/featured.ts): los de toda la ciudad y los de esta zona o este barrio, los primeros.
  const activeFeatures = useActiveFeatures()
  const featured = useMemo(
    () => featureLevels(activeFeatures, kind === "zona" ? { zones: [name] } : kind === "barrio" ? { barrios: [name] } : {}),
    [activeFeatures, kind, name]
  )
  const shown = featuredFirst(filtering ? clubs.filter((c) => openIds.has(c.id)) : clubs, featured)

  // Líneas del bloque de datos. Solo salen las que tienen dato; nunca se rellena con algo inventado.
  // Metro, Nitbus y estilos solo en barrios y zonas: en una página de estilo (toda Barcelona) no dicen nada.
  const local = kind !== "musica"
  const facing: ReactNode[] = []
  if (facts) {
    facing.push(
      kind === "musica"
        ? fill("areas.facts.countStyle", { n: clubs.length, name: displayName })
        : fill("areas.facts.count", { n: clubs.length, name: displayName })
    )
    if (facts.price && facts.price.max > 0) {
      facing.push(
        facts.price.min === 0
          ? fill("areas.facts.priceFree", { max: euros(facts.price.max) })
          : fill("areas.facts.price", { min: euros(facts.price.min), max: euros(facts.price.max) })
      )
    }
    if (facts.hours) facing.push(fill("areas.facts.hours", { open: facts.hours.open, close: facts.hours.close }))
    if (facts.late && facts.late.n > 0) facing.push(fill("areas.facts.late", { n: facts.late.n, of: facts.late.of }))
    if (local && facts.styles.length > 0) {
      facing.push(fill("areas.facts.styles", { list: facts.styles.map((s) => translated(`areas.style.${s}`, s)).join(", ") }))
    }
    if (local && facts.metro.length > 0) facing.push(fill("areas.facts.metro", { list: facts.metro.join(", ") }))
    if (local && facts.nitbus.length > 0) facing.push(fill("areas.facts.nitbus", { list: facts.nitbus.join(", ") }))
    if (facts.top.length > 0) {
      // Los mejor valorados son enlaces a su ficha: la frase se parte por {list} y los enlaces van en medio.
      const [before, after = ""] = t("areas.facts.top").split("{list}")
      facing.push(
        <>
          {before}
          {facts.top.map((c, i) => (
            <span key={c.slug}>
              {i > 0 ? ", " : ""}
              <Link href={`/clubs/${c.slug}`} className="font-semibold text-ink underline-offset-2 hover:underline">
                {c.name}
              </Link>{" "}
              ({c.rating.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })})
            </span>
          ))}
          {after}
        </>
      )
    }
  }

  return (
    <main className="relative isolate min-h-screen bg-night pb-32 text-ink">
        <NightBackdrop tone={kind === "musica" ? "pink" : kind === "zona" ? "blue" : "violet"} />
      <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
        <nav aria-label="breadcrumb" className="text-sm text-zinc-400">
          <Link href="/" className="hover:text-ink">Noctua</Link>
          <span className="mx-2">/</span>
          <Link href="/clubs" className="hover:text-ink">{t("areas.allClubs")}</Link>
          <span className="mx-2">/</span>
          <span className="text-zinc-200">{displayName}</span>
        </nav>

        <h1 className="font-display mt-4 max-w-3xl text-[2rem] leading-[1.08] sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-zinc-300">{intro}</p>
        <p className="mt-3 text-sm text-zinc-400">
          {filtering
            ? t("areas.openOf").replace("{n}", String(shown.length)).replace("{total}", String(clubs.length))
            : t("areas.count").replace("{n}", String(clubs.length))}
        </p>
        {/* El botón sale cuando ya se sabe cuántos hay abiertos (y sigue si está puesto, para poder quitarlo). */}
        {(openCount > 0 || openOnly) && openIds !== null && (
          <button
            type="button"
            onClick={() => setOpenOnly((v) => !v)}
            aria-pressed={openOnly}
            className={`mt-4 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition active:scale-95 ${
              openOnly ? "border-open/40 bg-open/15 text-open" : "border-transparent bg-[#23202d] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[#2c2937]"
            }`}
          >
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${openOnly ? "live-dot bg-open" : "bg-zinc-500"}`} />
            {t("areas.openNow")} · {openCount}
          </button>
        )}
      </section>

      {filtering && shown.length === 0 && (
        <section className="mx-auto mt-8 max-w-6xl px-4 sm:px-6">
          <div className="max-w-xl rounded-card border border-white/10 bg-surface p-5">
            <p className="text-sm text-zinc-300">{t("areas.openNone")}</p>
            <button type="button" onClick={() => setOpenOnly(false)} className="btn-pill btn-secondary mt-3 px-4 py-2 text-sm">
              {t("areas.showAll")}
            </button>
          </div>
        </section>
      )}

      {shown.some((c) => featured.has(Number(c.id))) && (
        <p className="mx-auto mt-6 max-w-6xl px-4 text-xs text-zinc-500 sm:px-6">{t("featured.disclosure")}</p>
      )}

      <section className="mx-auto mt-8 grid grid-cols-1 max-w-6xl gap-5 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        {shown.map((club) => (
          <ClubCard
            featured={featured.get(Number(club.id)) ?? null}
            key={club.id}
            id={club.id}
            name={club.name}
            slug={club.slug}
            music={club.music}
            area={club.neighborhood}
            price={club.price}
            hours={club.hours}
            openDays={club.open_days}
            image={club.image}
            rating={club.google_rating || club.rating}
            lgtbi_friendly={club.lgtbi_friendly}
            verified={club.verified}
            discountInfo={club.discount_info}
            freeEntryInfo={club.free_entry_info}
            liveStatus={freshLiveStatus(liveNow, club).live_status}
            liveStatusUpdatedAt={freshLiveStatus(liveNow, club).live_status_updated_at}
            temporarilyClosed={club.temporarily_closed === true}
            scheduleNotices={club.schedule_notices}
            showHours
          />
        ))}
      </section>

      {/* Los datos de la zona van DEBAJO de los locales y plegados (04/11/2026): quien llega desde el
          buscador quiere ver discotecas, no una lista larga de datos. El texto sigue en el HTML. */}
      {facing.length > 0 && (
        <section aria-labelledby="area-facts-title" className="mx-auto mt-10 max-w-6xl px-4 sm:px-6">
          <details className="group max-w-3xl rounded-card border border-white/10 bg-surface">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
              <h2 id="area-facts-title" className="text-base font-semibold">
                {t("areas.facts.title").replace("{name}", displayName)}
              </h2>
              <span className="shrink-0 text-xl leading-none text-zinc-400 transition-transform group-open:rotate-45">+</span>
            </summary>
            <ul className="list-disc space-y-2 px-5 pb-5 pl-10 pr-5 text-sm leading-relaxed text-zinc-300 marker:text-zinc-600 sm:pl-11">
              {facing.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </details>
        </section>
      )}

      <section className="mx-auto mt-14 max-w-6xl space-y-8 px-4 sm:px-6">
        {otherStyles.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold">{t("areas.byStyle")}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {otherStyles.map((s) => (
                <Link key={s.slug} href={`/musica/${s.slug}`} className={chip}>
                  {styleName(s.slug, s.name)}
                </Link>
              ))}
            </div>
          </div>
        )}
        {kind !== "zona" && otherBarrios.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold">{kind === "barrio" ? t("areas.otherBarrios") : t("areas.byBarrio")}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {otherBarrios.map((n) => (
                <Link key={n.slug} href={areaHref(n.name)} className={chip}>
                  {n.name}
                </Link>
              ))}
            </div>
          </div>
        )}
        {otherZones.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold">{t("areas.otherZones")}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {otherZones.map((z) => (
                <Link key={z.slug} href={`/zona/${z.slug}`} className={chip}>
                  {z.name}
                </Link>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/clubs" className="btn-pill btn-primary px-5 py-3 text-sm">
            {t("areas.seeAll")}
          </Link>
          <Link href="/map" className="btn-pill btn-secondary px-5 py-3 text-sm">
            {t("areas.seeMap")}
          </Link>
        </div>
      </section>
    </main>
  )
}
