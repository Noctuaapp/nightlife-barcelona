"use client"

import type { CSSProperties } from "react"
import Link from "../system/CityLink"
import { ChevronRight, LocateFixed } from "lucide-react"
import { NIGHT_SIGNS } from "./NightSigns"
import { categoryInfo, GROUP_ACCENT, type EssentialGroup } from "../../lib/essentialCategories"
import { formatDistance, walkingMinutes } from "../../lib/geo"

// Piezas de la portada de Esenciales (rediseño del 27/11/2026). Antes la portada era una rejilla de tarjetas iguales con un
// icono de marca de agua: se veía como una versión beta y no se sabía qué había en cada sitio. Ahora tiene tres partes:
//   · «Ahora mismo»: las cuatro cosas que más se buscan de noche, cada una con su rótulo de la calle (NightSigns) y, en
//     grande, cuántos sitios hay abiertos en este momento; con ubicación, además, el más cercano.
//   · «Cerca de ti»: un radar con lo que tienes alrededor (tú en el centro y cada sitio en su dirección y distancia real) y
//     la lista al lado. Sin ubicación, el radar invita a activarla.
//   · «Todas las categorías»: un directorio por grupos (salud, moverse, comer y comprar…) en filas claras, con lo abierto
//     ahora en verde, como los ajustes de un móvil: se ve de un vistazo qué hay y cuánto.

type T = (k: string) => string

// Color de cada rótulo (el mismo que su luz).
export const LIVE_ACCENT: Record<string, string> = {
  Pharmacy: "#22e07a",
  ATM: "#38bdf8",
  Food: "#ff9f1c",
  Supermarket: "#ff5a3c",
}

// Color de un sitio en el radar y en su lista: el de su rótulo si lo tiene (farmacia verde, cajero azul…) y si no, el de su grupo.
export const accentOf = (cat: string) => LIVE_ACCENT[cat] ?? GROUP_ACCENT[categoryInfo(cat).group]

export type LiveCard = {
  cat: keyof typeof NIGHT_SIGNS
  title: string
  href: string
  open: number
  total: number
  nearest?: { name: string; dist: number; open: boolean } | null
  /** Solo la pieza grande: hasta tres sitios abiertos, cada uno con su enlace. */
  picks?: { id: number | string; name: string; sub: string; href: string }[]
}

// Disposición (27/11/2026): el súper es la pieza grande (en el móvil, todo el ancho arriba; en PC, el bloque de la izquierda);
// la farmacia, la ancha de arriba a la derecha (en el móvil, todo el ancho al final); cajero y comida, las dos pequeñas.
const LIVE_LAYOUT: Record<string, string> = {
  Supermarket: "col-span-2 lg:row-span-2 ess-live-hero",
  Pharmacy: "col-span-2 order-last lg:order-none",
  ATM: "",
  Food: "",
}

export function LiveNowGrid({ cards, t }: { cards: LiveCard[]; t: T }) {
  if (cards.length === 0) return null
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:grid-rows-[repeat(2,minmax(13.5rem,auto))]">
      {cards.map((c, idx) => {
        const Sign = NIGHT_SIGNS[c.cat]
        const lit = c.open > 0
        const picks = lit && c.picks && c.picks.length > 0 ? c.picks : null
        return (
          // La tarjeta entera lleva a la categoría (enlace estirado) y, en la grande, cada sitio de la lista lleva a su ficha.
          <div
            key={c.cat}
            className={`ess-live group ${lit ? "is-lit" : ""} ${LIVE_LAYOUT[c.cat] ?? ""}`}
            style={{ "--acc": LIVE_ACCENT[c.cat], "--d": `${idx * 140}ms` } as CSSProperties}
          >
            <Link href={c.href} className="ess-live-link" aria-label={c.title} />
            <Sign className="ess-live-sign" dim={!lit} />
            <span className="pointer-events-none relative z-10 mt-auto block min-w-0">
              <span className="block text-[15px] font-semibold text-zinc-100">{c.title}</span>
              <span className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="ess-live-num font-display leading-none text-white">{lit ? c.open : c.total}</span>
                <span className={`flex items-center gap-1.5 text-sm font-semibold ${lit ? "text-open" : "text-zinc-400"}`}>
                  {lit && <span aria-hidden="true" className="live-dot h-2 w-2 rounded-full bg-open" />}
                  {lit
                    ? c.open === 1
                      ? t("essentialsPage.openLabelOne")
                      : t("essentialsPage.openLabelMany")
                    : c.total === 1
                      ? t("essentialsPage.placesLabelOne")
                      : t("essentialsPage.placesLabelMany")}
                </span>
              </span>
              {picks ? (
                <span className="ess-picks">
                  {picks.map((p) => (
                    <Link key={p.id} href={p.href} className="ess-pick">
                      <span className="min-w-0 flex-1 truncate font-semibold text-ink">{p.name}</span>
                      {p.sub && <span className="shrink-0 text-xs text-open">{p.sub}</span>}
                    </Link>
                  ))}
                </span>
              ) : c.nearest ? (
                <span className="mt-2 block min-w-0 text-xs text-zinc-300">
                  <span className="block truncate font-semibold text-ink">{c.nearest.name}</span>
                  <span className={c.nearest.open ? "text-open" : "text-zinc-400"}>
                    {formatDistance(c.nearest.dist)} · {t("essentialsPage.walkMin").replace("{n}", String(walkingMinutes(c.nearest.dist)))}
                  </span>
                </span>
              ) : (
                !lit && <span className="mt-2 block text-xs text-zinc-400">{t("essentialsPage.noneOpen")}</span>
              )}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ------------------------------------------------------------------------------------------------------------------------
// RADAR «Cerca de ti»
// ------------------------------------------------------------------------------------------------------------------------

export type NearItem = { id: number | string; name: string; category: string; neighborhood?: string | null; latitude: number; longitude: number; _dist: number; href: string; status?: { label: string; cls: string } }

// Sitios de muestra del radar apagado (sin ubicación): solo decoran, en posiciones fijas.
const GHOST_PINS: [number, number, string][] = [
  [30, 34, "Pharmacy"],
  [68, 28, "ATM"],
  [74, 64, "Food"],
  [36, 70, "Supermarket"],
  [60, 82, "Toilets"],
]

function Radar({ center, items, ringLabels }: { center: { lat: number; lng: number } | null; items: NearItem[]; ringLabels: string[] | null }) {
  // Dirección y distancia reales: x hacia el este, y hacia el norte. La distancia se escala al sitio más lejano que se enseña.
  const maxD = Math.max(300, ...items.map((i) => i._dist))
  const pins = center
    ? items.map((i) => {
        const dx = (Number(i.longitude) - center.lng) * 111320 * Math.cos((center.lat * Math.PI) / 180)
        const dy = (Number(i.latitude) - center.lat) * 110540
        const d = Math.hypot(dx, dy) || 1
        const r = Math.min(1, i._dist / maxD) * 44 // % del radio (44 de 50: los pines no se salen)
        return { i, x: 50 + (dx / d) * r, y: 50 - (dy / d) * r }
      })
    : []
  return (
    <div className="ess-radar">
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" className="absolute inset-0 h-full w-full">
        {[16, 32, 48].map((r) => (
          <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="rgba(160,139,255,.22)" strokeWidth=".4" strokeDasharray={r === 48 ? "0" : "1 1.4"} />
        ))}
        <path d="M50 2v96M2 50h96" stroke="rgba(160,139,255,.12)" strokeWidth=".3" />
      </svg>
      <span aria-hidden="true" className="ess-radar-sweep" />
      {ringLabels &&
        ringLabels.map((l, k) => (
          <span key={k} aria-hidden="true" className="absolute -translate-x-full whitespace-nowrap pr-1 text-[10px] font-semibold leading-none text-zinc-500" style={{ left: `${50 + [16, 32, 48][k]}%`, top: "52.5%" }}>
            {l}
          </span>
        ))}
      {/* Tú */}
      <span aria-hidden="true" className="ess-radar-you" />
      {center
        ? pins.map(({ i, x, y }) => {
            const info = categoryInfo(i.category)
            const Icon = info.icon
            const acc = accentOf(i.category)
            return (
              <Link
                key={i.id}
                href={i.href}
                className="ess-pin"
                style={{ left: `${x}%`, top: `${y}%`, "--acc": acc } as CSSProperties}
                aria-label={`${i.name} · ${formatDistance(i._dist)}`}
                title={`${i.name} · ${formatDistance(i._dist)}`}
              >
                <Icon size={13} strokeWidth={2.4} aria-hidden="true" />
              </Link>
            )
          })
        : GHOST_PINS.map(([x, y, cat]) => {
            const info = categoryInfo(cat)
            const Icon = info.icon
            return (
              <span key={cat} aria-hidden="true" className="ess-pin is-ghost" style={{ left: `${x}%`, top: `${y}%`, "--acc": accentOf(cat) } as CSSProperties}>
                <Icon size={13} strokeWidth={2.4} />
              </span>
            )
          })}
    </div>
  )
}

export function NearRadar({
  center,
  items,
  t,
  catName,
  onLocate,
  locating,
  denied,
}: {
  center: { lat: number; lng: number } | null
  items: NearItem[]
  t: T
  catName: (cat: string) => string
  onLocate: () => void
  locating: boolean
  denied: boolean
}) {
  const maxD = Math.max(300, ...items.map((i) => i._dist))
  const ringLabels = center && items.length > 0 ? [1 / 3, 2 / 3, 1].map((f) => formatDistance(Math.round((maxD * f * 48) / 44 / 10) * 10)) : null
  return (
    <div className="ess-near">
      <Radar center={center} items={center ? items : []} ringLabels={ringLabels} />
      {center && items.length > 0 ? (
        <ul className="grid min-w-0 grid-cols-1 gap-1.5 self-center sm:grid-cols-2">
          {items.map((i) => {
            const info = categoryInfo(i.category)
            const Icon = info.icon
            const acc = accentOf(i.category)
            return (
              <li key={i.id} className="min-w-0">
                <Link href={i.href} className="flex min-w-0 items-center gap-3 rounded-2xl px-2.5 py-2 transition hover:bg-white/[0.06]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: `${acc}26`, color: acc, boxShadow: `inset 0 0 0 1px ${acc}55` }}>
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{i.name}</span>
                    <span className="block truncate text-xs text-zinc-400">
                      {catName(i.category)}
                      {i.status?.label ? <span className={i.status.cls}> · {i.status.label}</span> : null}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-bold text-ink">{formatDistance(i._dist)}</span>
                    <span className="block text-[11px] text-zinc-400">{t("essentialsPage.walkMin").replace("{n}", String(walkingMinutes(i._dist)))}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="self-center">
          <p className="font-display text-2xl leading-tight text-white sm:text-3xl">{t("essentialsPage.nearCtaTitle")}</p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-300">{t("essentialsPage.nearCtaText")}</p>
          <button type="button" onClick={onLocate} disabled={locating} className="btn-pill btn-primary mt-5 inline-flex items-center gap-2 px-5 py-3 text-sm">
            <LocateFixed size={16} aria-hidden="true" />
            {locating ? t("explorer.locating") : t("essentialsPage.nearCtaButton")}
          </button>
          {denied && <p className="mt-3 text-sm text-warn" aria-live="polite">{t("geo.denied")}</p>}
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------------------------------------------------------------
// DIRECTORIO «Todas las categorías»
// ------------------------------------------------------------------------------------------------------------------------

export type DirRow = { cat: string; name: string; desc: string; href: string; total: number; open: number | null }
export type DirGroup = { group: EssentialGroup; name: string; rows: DirRow[] }

export function CategoryDirectory({ groups, t }: { groups: DirGroup[]; t: T }) {
  return (
    <div className="columns-1 gap-4 lg:columns-2">
      {groups.map((g) => {
        const acc = GROUP_ACCENT[g.group]
        return (
          <section key={g.group} className="ess-dir" style={{ "--acc": acc } as CSSProperties} aria-label={g.name}>
            <h3 className="ess-dir-title">{g.name}</h3>
            <ul>
              {g.rows.map((r) => {
                const Icon = categoryInfo(r.cat).icon
                return (
                  <li key={r.cat}>
                    <Link href={r.href} className="ess-dir-row group">
                      <span className="ess-dir-icon">
                        <Icon size={19} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold leading-tight text-ink">{r.name}</span>
                        <span className="mt-0.5 block truncate text-xs text-zinc-400">{r.desc}</span>
                      </span>
                      {r.open != null && r.open > 0 ? (
                        <span className="ess-dir-open">
                          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-open" />
                          {t(r.open === 1 ? "essentialsPage.openShortOne" : "essentialsPage.openShort").replace("{n}", String(r.open))}
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs font-semibold text-zinc-400">{(r.total === 1 ? t("essentialsPage.placesOne") : t("essentialsPage.placesCount")).replace("{n}", String(r.total))}</span>
                      )}
                      <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

// ------------------------------------------------------------------------------------------------------------------------
// ATAJOS debajo del buscador: una pastilla por categoría, con su icono en su color.
// ------------------------------------------------------------------------------------------------------------------------

export function CategoryChips({ items }: { items: { cat: string; name: string; href: string }[] }) {
  if (items.length === 0) return null
  return (
    <nav className="ess-chips" aria-label="Categorías">
      {items.map((c) => {
        const Icon = categoryInfo(c.cat).icon
        return (
          <Link key={c.cat} href={c.href} className="ess-chip" style={{ "--acc": accentOf(c.cat) } as CSSProperties}>
            <Icon size={15} strokeWidth={2.3} aria-hidden="true" />
            {c.name}
          </Link>
        )
      })}
    </nav>
  )
}
