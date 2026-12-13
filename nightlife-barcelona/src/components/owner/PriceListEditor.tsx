"use client"

import { Plus, X } from "lucide-react"
import { useLanguage } from "../../context/LanguageContext"
import { PRICE_CATS, PRICE_LIST_MAX, PRICE_NAME_MAX, PRICE_VALUE_MAX, type PriceCat, type PriceItem } from "../../lib/priceList"

// Precios del local en /mi-club (04/12/2026, supabase/156). Por grupos: copas y bebidas, botellas y reservados, shishas y
// servicios. Cada fila, qué es y cuánto cuesta. Forma parte del formulario: se guarda con «Guardar cambios».

const field = "rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-base text-ink outline-none transition placeholder:text-zinc-500 focus:border-brand focus:bg-white/[0.06]"

export default function PriceListEditor({ value, onChange }: { value: PriceItem[]; onChange: (next: PriceItem[]) => void }) {
  const { t } = useLanguage()
  const full = value.length >= PRICE_LIST_MAX

  const add = (cat: PriceCat, name = "") => !full && onChange([...value, { cat, name, price: "" }])
  const update = (i: number, patch: Partial<PriceItem>) => onChange(value.map((v, j) => (j === i ? { ...v, ...patch } : v)))
  const remove = (i: number) => onChange(value.filter((_, j) => j !== i))

  return (
    <div className="space-y-6">
      {PRICE_CATS.map((cat) => {
        const rows = value.map((item, i) => ({ item, i })).filter((r) => r.item.cat === cat)
        const ideas = t(`ownerPortal.priceIdeas_${cat}`)
          .split("|")
          .map((s) => s.trim())
          .filter((s) => s && !s.startsWith("ownerPortal.") && !value.some((v) => v.cat === cat && v.name.trim().toLowerCase() === s.toLowerCase()))
        return (
          <div key={cat}>
            <h3 className="text-sm font-bold text-ink">{t(`clubPage.priceCat_${cat}`)}</h3>
            {rows.length > 0 && (
              <ul className="mt-2 space-y-2">
                {rows.map(({ item, i }) => (
                  <li key={i} className="flex items-center gap-2">
                    <input
                      value={item.name}
                      onChange={(e) => update(i, { name: e.target.value.slice(0, PRICE_NAME_MAX) })}
                      placeholder={t("ownerPortal.priceName")}
                      aria-label={t("ownerPortal.priceName")}
                      className={`${field} min-w-0 flex-1`}
                    />
                    {/* «desde» (13/12/2026): para precios que varían (cerveza según marca, copa según alcohol). */}
                    <button
                      type="button"
                      onClick={() => update(i, { from: !item.from })}
                      aria-pressed={!!item.from}
                      aria-label={t("ownerPortal.priceFromAria")}
                      title={t("ownerPortal.priceFromAria")}
                      className={`h-11 shrink-0 rounded-xl px-2.5 text-xs font-bold transition ${
                        item.from ? "bg-brand text-white" : "text-zinc-400 ring-1 ring-white/10 hover:text-white"
                      }`}
                    >
                      {t("ownerPortal.priceFrom")}
                    </button>
                    <input
                      value={item.price}
                      onChange={(e) => update(i, { price: e.target.value.slice(0, PRICE_VALUE_MAX) })}
                      placeholder={t("ownerPortal.pricePh")}
                      aria-label={t("ownerPortal.priceValue")}
                      inputMode="text"
                      className={`${field} w-20 shrink-0 text-right sm:w-32`}
                    />
                    <button
                      type="button"
                      onClick={() => remove(i)}
                      aria-label={t("ownerPortal.priceRemove")}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-zinc-400 ring-1 ring-white/10 transition hover:text-white"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!full && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {ideas.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => add(cat, name)}
                    className="rounded-full border border-dashed border-white/20 px-3 py-1.5 text-sm font-semibold text-zinc-200 transition hover:border-brand/60 hover:bg-white/[0.04]"
                  >
                    + {name}
                  </button>
                ))}
                <button type="button" onClick={() => add(cat)} className="inline-flex items-center gap-1 px-1 py-1.5 text-sm font-semibold text-brand-soft hover:underline">
                  <Plus size={14} aria-hidden="true" /> {t("ownerPortal.priceAdd")}
                </button>
              </div>
            )}
          </div>
        )
      })}
      {full && <p className="text-xs text-zinc-500">{t("ownerPortal.priceMax").replace("{n}", String(PRICE_LIST_MAX))}</p>}
      <p className="text-xs text-zinc-500">{t("ownerPortal.priceHint")}</p>
    </div>
  )
}
