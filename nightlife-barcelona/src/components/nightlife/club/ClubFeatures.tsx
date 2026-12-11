"use client"

import { useState } from "react"
import Icon from "../../ui/Icon"
import { supabase } from "../../../lib/supabase"
import { touchCache, currentPagePaths } from "../../../lib/touchCache"
import { useLanguage } from "../../../context/LanguageContext"
import { toast } from "../../ui/Toast"
import { EXTRA_FEATURES } from "../../../lib/extraFeatures"
import { dressCodeHint, dressCodeLabel, dressCodeOf } from "../../../lib/dressCode"

// Características del club (terraza, billar, VIP...). Dos arreglos (24/10/2026):
//   1. El futbolín/billar se podía marcar en /admin pero la ficha nunca lo enseñaba.
//   2. Ahora el admin las activa/desactiva aquí mismo, en la ficha, con un toque — sin ir al
//      formulario de /admin. Para el resto de gente solo se ven las que están activas.
// Tras cada cambio se avisa a Next (touchCache) para que la ficha y los listados públicos dejen
// de servir la versión en caché.
type Toggle = { field: string; labelKey: string; icon: string }

const TOGGLES: Toggle[] = [
  { field: "terrace", labelKey: "clubPage.fTerrace", icon: "leaf" },
  { field: "has_foosball", labelKey: "clubPage.fFoosball", icon: "billiards" },
  { field: "vip_tables", labelKey: "clubPage.fVip", icon: "sofa" },
  { field: "smoking_area", labelKey: "clubPage.fSmoking", icon: "cigarette" },
  { field: "table_booking", labelKey: "clubPage.fBooking", icon: "clipboard" },
  { field: "lgtbi_friendly", labelKey: "clubPage.fLgtbi", icon: "pride" },
  { field: "swinger_friendly", labelKey: "clubPage.fSwinger", icon: "shield" },
  // Máquina de tabaco, dardos, karaoke, música en directo... (lib/extraFeatures.ts)
  ...EXTRA_FEATURES.map((f) => ({ field: f.field, labelKey: f.labelKey, icon: f.icon })),
]

// Grupos (28/11/2026): antes todas las etiquetas iban en un montón de píldoras iguales (círculo blanco + texto) y no se distinguía
// el ambiente del local (LGTBI, latino, en directo…) de lo que hay para hacer (shisha, karaoke, dardos…) ni de los servicios
// (terraza, guardarropa, reservas…). Ahora van por grupos, en una rejilla de fichas con el icono en un cuadrado violeta.
// Lo que no está en «ambiente» ni en «qué hacer» cae en «servicios» (también las características nuevas que se añadan).
const VIBE = ["lgtbi_friendly", "swinger_friendly", "hot_shows", "live_music", "dj", "latin_music", "dance_floor"]
const FUN = ["karaoke", "darts", "has_foosball", "games", "shisha", "sports_tv", "cocktails", "food"]
const GROUPS: { key: string; titleKey: string; fallback: string; pick: (field: string) => boolean }[] = [
  { key: "vibe", titleKey: "clubPage.fgVibe", fallback: "Ambiente", pick: (f) => VIBE.includes(f) },
  { key: "fun", titleKey: "clubPage.fgFun", fallback: "Qué hacer", pick: (f) => FUN.includes(f) },
  { key: "services", titleKey: "clubPage.fgServices", fallback: "Servicios", pick: (f) => !VIBE.includes(f) && !FUN.includes(f) },
]

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Club = Record<string, any>

export function activeFeatureCount(club: Club, capacity: number | null): number {
  return TOGGLES.filter((f) => !!club[f.field]).length + (dressCodeOf(club) ? 1 : 0) + (capacity ? 1 : 0)
}

export default function ClubFeatures({
  club,
  capacity,
  isAdmin,
  variant = "default",
}: {
  club: Club
  capacity: number | null
  isAdmin: boolean
  // «chips» (ficha «cine», 11/12/2026): una fila de etiquetas con su icono bajo «Sobre el local». La vestimenta va en el pase.
  variant?: "default" | "chips"
}) {
  const { t } = useLanguage()
  // Estado local: la ficha es ISR y puede tardar en traer el dato nuevo, así que lo que se acaba
  // de cambiar se enseña ya, sin esperar.
  const [values, setValues] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(TOGGLES.map((f) => [f.field, !!club[f.field]]))
  )
  const [busy, setBusy] = useState<string | null>(null)

  const toggle = async (field: string) => {
    const next = !values[field]
    setBusy(field)
    setValues((v) => ({ ...v, [field]: next }))
    const { error } = await supabase.from("clubs").update({ [field]: next }).eq("id", club.id)
    setBusy(null)
    if (error) {
      setValues((v) => ({ ...v, [field]: !next }))
      toast("No se pudo guardar: " + error.message, 4000)
      return
    }
    touchCache(currentPagePaths(window.location.pathname))
  }

  const active = TOGGLES.filter((f) => values[f.field])
  const groups = GROUPS.map((g) => ({ ...g, items: active.filter((f) => g.pick(f.field)) })).filter((g) => g.items.length > 0)
  const title = (key: string, fallback: string) => {
    const v = t(key)
    return v && v !== key ? v : fallback
  }
  // Datos con valor (dresscode, aforo): fichas con etiqueta pequeña y el dato grande. Los servicios (sí/no) son píldoras.
  const facts = [
    dressCodeOf(club) && { key: "dresscode", label: t("clubPage.fDresscode"), value: dressCodeLabel(dressCodeOf(club), t), hint: dressCodeHint(dressCodeOf(club), t) },
    capacity && { key: "capacity", label: t("clubPage.fCapacityLabel"), value: String(capacity) },
  ].filter(Boolean) as { key: string; label: string; value: string; hint?: string }[]

  const adminPanel = isAdmin && (
    <div className={`rounded-ctl border border-dashed border-purple-400/40 bg-purple-500/[0.05] p-4 ${active.length + facts.length > 0 ? "mt-4" : ""}`}>
      <p className="mb-3 text-xs font-semibold text-purple-200">{t("clubPage.editFeatures")}</p>
      <div className="flex flex-wrap gap-2">
        {TOGGLES.map((f) => {
          const on = values[f.field]
          return (
            <button
              key={f.field}
              type="button"
              onClick={() => toggle(f.field)}
              disabled={busy === f.field}
              aria-pressed={on}
              className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold transition disabled:opacity-50 ${
                on ? "bg-white text-[#0a0910]" : "border border-transparent bg-[#23202d] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[#2c2937]"
              }`}
            >
              <Icon name={f.icon} className="h-3.5 w-3.5" />
              {t(f.labelKey)}
            </button>
          )
        })}
      </div>
    </div>
  )

  if (variant === "chips") {
    if (active.length === 0 && !isAdmin) return null
    return (
      <>
        {active.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {active.map((f) => (
              <li key={f.field} className="cine-chip">
                <Icon name={f.icon} className="h-[15px] w-[15px] text-[#f5a54a]" />
                {t(f.labelKey)}
              </li>
            ))}
          </ul>
        )}
        {adminPanel}
      </>
    )
  }

  return (
    <>
      {facts.length > 0 && (
        <dl className={`grid gap-2 ${facts.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
          {facts.map((f) => (
            <div key={f.key} className="min-w-0 rounded-2xl bg-white/[0.05] px-4 py-3 ring-1 ring-white/[0.08]">
              <dt className="text-[12px] font-semibold text-zinc-400">{f.label}</dt>
              <dd className="mt-0.5 break-words text-[17px] font-extrabold leading-snug text-white">{f.value}</dd>
              {f.hint && <dd className="mt-0.5 text-xs leading-snug text-zinc-400">{f.hint}</dd>}
            </div>
          ))}
        </dl>
      )}

      {groups.length > 0 && (
        <div className={`space-y-5 ${facts.length > 0 ? "mt-5" : ""}`}>
          {groups.map((g) => (
            <div key={g.key}>
              {groups.length > 1 && <p className="mb-2 text-[12.5px] font-semibold text-zinc-400">{title(g.titleKey, g.fallback)}</p>}
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {g.items.map((f) => (
                  <li key={f.field} className="flex min-w-0 items-center gap-2.5 rounded-xl bg-white/[0.04] px-2.5 py-2 ring-1 ring-white/[0.07]">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/15 text-brand-soft">
                      <Icon name={f.icon} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 break-words text-[13px] font-semibold leading-tight text-white sm:text-[13.5px]">{t(f.labelKey)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {adminPanel}
    </>
  )
}
