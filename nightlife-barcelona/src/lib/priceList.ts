// Precios del local (04/12/2026, supabase/156_precios_del_local.sql): copas, botellas, shishas y servicios. Los escribe el
// dueño en «Mi club» y salen en la ficha, en «Información». El nombre sale tal cual lo escribe el local.

export const PRICE_CATS = ["drinks", "bottles", "shisha", "services"] as const
export type PriceCat = (typeof PRICE_CATS)[number]
export type PriceItem = { cat: PriceCat; name: string; price: string }

export const PRICE_LIST_MAX = 40
export const PRICE_NAME_MAX = 50
export const PRICE_VALUE_MAX = 20

export function parsePriceList(raw: unknown): PriceItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({
      cat: (PRICE_CATS as readonly string[]).includes(String(x.cat)) ? (x.cat as PriceCat) : "drinks",
      name: typeof x.name === "string" ? x.name.slice(0, PRICE_NAME_MAX) : "",
      price: typeof x.price === "string" ? x.price.slice(0, PRICE_VALUE_MAX) : typeof x.price === "number" ? String(x.price) : "",
    }))
    .filter((x) => x.name.trim() && x.price.trim())
    .slice(0, PRICE_LIST_MAX)
}

// Lo que se guarda: sin filas a medias y sin espacios de más.
export function cleanPriceList(items: PriceItem[]): PriceItem[] | null {
  const out = items
    .map((x) => ({ cat: x.cat, name: x.name.trim().slice(0, PRICE_NAME_MAX), price: x.price.trim().slice(0, PRICE_VALUE_MAX) }))
    .filter((x) => x.name && x.price)
    .slice(0, PRICE_LIST_MAX)
  return out.length ? out : null
}

// «10» → «10 €», «8,5» → «8,50 €». Lo demás («desde 8 €», «2x15») tal cual.
export function formatPrice(p: string, locale = "es-ES"): string {
  const s = p.trim()
  const m = s.match(/^(\d{1,5})(?:[.,](\d{1,2}))?\s*€?$/)
  if (!m) return s
  const n = Number(`${m[1]}.${m[2] || "0"}`)
  return `${n.toLocaleString(locale, { minimumFractionDigits: m[2] ? 2 : 0, maximumFractionDigits: 2 })} €`
}

export function groupPrices(items: PriceItem[]): { cat: PriceCat; items: PriceItem[] }[] {
  return PRICE_CATS.map((cat) => ({ cat, items: items.filter((x) => x.cat === cat) })).filter((g) => g.items.length > 0)
}
