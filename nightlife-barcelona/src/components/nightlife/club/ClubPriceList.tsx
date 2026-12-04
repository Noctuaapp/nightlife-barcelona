"use client"

import { useLanguage } from "../../../context/LanguageContext"
import { formatPrice, groupPrices, type PriceItem } from "../../../lib/priceList"

// Precios del local en la ficha (04/12/2026, supabase/156): los que escribe el dueño en «Mi club». Como una carta: el
// nombre a la izquierda, el precio a la derecha y una línea de puntos entre los dos. Un grupo por tipo.

const LOCALE: Record<string, string> = { es: "es-ES", ca: "ca-ES", en: "en-GB", de: "de-DE", fr: "fr-FR", it: "it-IT", nl: "nl-NL", pt: "pt-PT" }

export default function ClubPriceList({ items }: { items: PriceItem[] }) {
  const { t, locale } = useLanguage()
  const groups = groupPrices(items)
  if (groups.length === 0) return null
  const loc = LOCALE[locale] || "es-ES"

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
                  <span className="shrink-0 font-bold tabular-nums text-ink">{formatPrice(it.price, loc)}</span>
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
