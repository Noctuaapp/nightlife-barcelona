"use client"

import { Plus, X } from "lucide-react"
import { useLanguage } from "../../context/LanguageContext"

// Preguntas del local en /mi-club (28/11/2026, supabase/141). Hasta 6 preguntas con su respuesta; salen en «Preguntas
// frecuentes» de la ficha tal cual las escribe el local. Forma parte del formulario: se guarda con «Guardar cambios».

export type OwnerFaq = { q: string; a: string }

export const OWNER_FAQ_MAX = 6

export function parseOwnerFaq(raw: unknown): OwnerFaq[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((x): x is { q: unknown; a: unknown } => !!x && typeof x === "object")
    .map((x) => ({ q: typeof x.q === "string" ? x.q : "", a: typeof x.a === "string" ? x.a : "" }))
    .filter((x) => x.q.trim() && x.a.trim())
    .slice(0, OWNER_FAQ_MAX)
}

const field = "w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-base text-ink outline-none transition placeholder:text-zinc-500 focus:border-brand focus:bg-white/[0.06]"

export default function OwnerFaqEditor({ value, onChange }: { value: OwnerFaq[]; onChange: (next: OwnerFaq[]) => void }) {
  const { t } = useLanguage()
  const ideas = [1, 2, 3, 4, 5, 6].map((n) => t(`ownerPortal.faqIdea${n}`)).filter((q) => !value.some((v) => v.q.trim() === q))
  const full = value.length >= OWNER_FAQ_MAX

  const add = (q = "") => !full && onChange([...value, { q, a: "" }])
  const update = (i: number, patch: Partial<OwnerFaq>) => onChange(value.map((v, j) => (j === i ? { ...v, ...patch } : v)))
  const remove = (i: number) => onChange(value.filter((_, j) => j !== i))

  return (
    <div>
      {value.length > 0 && (
        <ul className="space-y-3">
          {value.map((item, i) => (
            <li key={i} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <div className="flex items-start gap-2">
                <input
                  value={item.q}
                  onChange={(e) => update(i, { q: e.target.value.slice(0, 90) })}
                  placeholder={t("ownerPortal.faqQ")}
                  aria-label={t("ownerPortal.faqQ")}
                  className={`${field} font-semibold`}
                />
                <button type="button" onClick={() => remove(i)} aria-label={t("ownerPortal.faqRemove")} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-zinc-400 ring-1 ring-white/10 transition hover:text-white">
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <textarea
                value={item.a}
                onChange={(e) => update(i, { a: e.target.value.slice(0, 300) })}
                placeholder={t("ownerPortal.faqA")}
                aria-label={t("ownerPortal.faqA")}
                rows={2}
                className={`${field} mt-2 resize-none`}
              />
            </li>
          ))}
        </ul>
      )}

      {!full && ideas.length > 0 && (
        <div className={value.length ? "mt-4" : ""}>
          <p className="mb-2 text-xs font-semibold text-zinc-400">{t("ownerPortal.faqIdeas")}</p>
          <div className="flex flex-wrap gap-2">
            {ideas.map((q) => (
              <button key={q} type="button" onClick={() => add(q)} className="rounded-full border border-dashed border-white/20 px-3.5 py-2 text-sm font-semibold text-zinc-200 transition hover:border-brand/60 hover:bg-white/[0.04]">
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {!full ? (
        <button type="button" onClick={() => add()} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-soft hover:underline">
          <Plus size={15} aria-hidden="true" /> {t("ownerPortal.faqAdd")}
        </button>
      ) : (
        <p className="mt-3 text-xs text-zinc-500">{t("ownerPortal.faqMax")}</p>
      )}
    </div>
  )
}
