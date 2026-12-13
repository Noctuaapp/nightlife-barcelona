"use client"

import { useState } from "react"
import { useLanguage } from "../../../context/LanguageContext"
import { groupPrices, priceLabel, type PriceItem } from "../../../lib/priceList"

// Precios del local en la ficha (04/12/2026, supabase/156): los que escribe el dueño en «Mi club». Como una carta: el
// nombre a la izquierda, el precio a la derecha y una línea de puntos entre los dos. Un grupo por tipo.

const LOCALE: Record<string, string> = { es: "es-ES", ca: "ca-ES", en: "en-GB", de: "de-DE", fr: "fr-FR", it: "it-IT", nl: "nl-NL", pt: "pt-PT" }

export default function ClubPriceList({ items, variant = "default" }: { items: PriceItem[]; variant?: "default" | "tabs" }) {
  const { t, locale } = useLanguage()
  const groups = groupPrices(items)
  const [tab, setTab] = useState(0)
  if (groups.length === 0) return null
  const loc = LOCALE[locale] || "es-ES"

  // «La carta» de la ficha «cine» (11/12/2026): una pestaña por tipo y, debajo, las filas con el precio a la derecha.
  if (variant === "tabs") {
    const g = groups[Math.min(tab, groups.length - 1)]
    return (
      <div>
        {groups.length > 1 && (
          <div className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:flex-wrap lg:px-0" role="group" aria-label={t("cine.menu")}>
            {groups.map((x, i) => (
              <button key={x.cat} type="button" onClick={() => setTab(i)} aria-pressed={i === tab} className="cine-chip shrink-0">
                {t(`clubPage.priceCat_${x.cat}`)}
              </button>
            ))}
          </div>
        )}
        <ul className={`grid lg:grid-cols-2 lg:gap-x-10 ${groups.length > 1 ? "mt-3.5" : ""}`} aria-label={t(`clubPage.priceCat_${g.cat}`)}>
          {g.items.map((it, i) => (
            <li key={i} className={`flex items-baseline gap-3 border-t border-white/[0.07] py-3.5 ${i === 0 ? "border-t-0" : ""} ${i === 1 ? "lg:border-t-0" : ""}`}>
              <span className="min-w-0 flex-1 text-[15px] font-bold text-[#f6f4fa]">{it.name}</span>
              <span className="font-display shrink-0 text-[15px] font-semibold tabular-nums text-[#f6f4fa]">{priceLabel(it, t("cine.from"), loc)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-[#8f8a9f]">{t("clubPage.pricesNote")}</p>
      </div>
    )
  }

  return (
    <div>
      <div className={`grid gap-x-10 gap-y-6 ${groups.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {groups.map((g) => (
          <section key={g.cat} aria-label={t(`clubPage.priceCat_${g.cat}`)}>
            <h3 className="text-xs font-semibold text-zinc-400">{t(`clubPage.priceCat_${g.cat}`)}</h3>
            <ul className="mt-2 space-y-2">
              {g.items.map((it, i) => (
                <li key={i} className="flex items-baseline gap-2 text-[15px]">
                  <span className="min-w-0 text-zinc-100">{it.name}</span>
                  <span aria-hidden="true" className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-white/20" />
                  <span className="shrink-0 font-bold tabular-nums text-ink">{priceLabel(it, t("cine.from"), loc)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-5 text-xs text-zinc-500">{t("clubPage.pricesNote")}</p>
    </div>
  )
}
