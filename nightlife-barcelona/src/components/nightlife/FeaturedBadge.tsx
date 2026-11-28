"use client"

import { useLanguage } from "../../context/LanguageContext"
import type { FeatureLevel } from "../../lib/featured"

// Etiqueta «Destacado» de las tarjetas (29/11/2026, lib/featured.ts). Va sobre la foto, arriba a la derecha. El «Muy
// destacado» la lleva dorada; el normal, blanca. El texto alternativo explica que es un local que paga por salir arriba
// (la ley pide que se sepa cuándo un puesto es de pago).
export default function FeaturedBadge({ level, className = "" }: { level: FeatureLevel; className?: string }) {
  const { t } = useLanguage()
  const top = level === "top"
  return (
    <span
      title={t("featured.why")}
      className={`pointer-events-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-[0_4px_14px_-4px_rgba(0,0,0,0.7)] ${
        top ? "bg-[linear-gradient(135deg,#ffe08a,#f5b83d)] text-[#2a1a00]" : "bg-white text-night"
      } ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor" aria-hidden="true">
        <path d="M12 2.5l2.9 6.4 6.9.7-5.2 4.7 1.5 6.9L12 17.8l-6.1 3.4 1.5-6.9-5.2-4.7 6.9-.7z" />
      </svg>
      {t("featured.badge")}
      <span className="sr-only">. {t("featured.why")}</span>
    </span>
  )
}
