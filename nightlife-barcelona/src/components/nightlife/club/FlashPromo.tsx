"use client"

import { useEffect, useState } from "react"
import { Zap } from "lucide-react"
import { useLanguage } from "../../../context/LanguageContext"
import { nightDay } from "../../../lib/scheduleNotices"

// Promo flash de esta noche en la ficha (28/11/2026, supabase/141). La publica el local desde /mi-club. Se comprueba en el
// navegador que sea de la noche en curso, para que una página guardada en caché nunca enseñe la promo de ayer.

export default function FlashPromo({ text, night, variant = "default" }: { text?: string | null; night?: string | null; variant?: "default" | "cine" }) {
  const { t } = useLanguage()
  const [show, setShow] = useState(false)

  useEffect(() => {
    setShow(!!text && !!night && night === nightDay())
  }, [text, night])

  if (!show || !text) return null

  // Ficha «cine» (11/12/2026): dentro de la sección «Esta noche», con el rayo en un cuadrado ámbar.
  if (variant === "cine")
    return (
      <div data-cine-item className="cine-flash flex items-center gap-3.5 p-4 lg:px-5 lg:py-[18px]" role="note" aria-label={t("clubPage.flashLabel")}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#f5a54a] text-[#1f1307] lg:h-12 lg:w-12">
          <Zap size={20} strokeWidth={2.2} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-extrabold text-[#ffcf8f] lg:text-[13px]">{t("clubPage.flashLabel")}</span>
          <span className="mt-0.5 block text-[15px] font-bold leading-snug text-[#f6f4fa] lg:text-[17px]">{text}</span>
        </span>
      </div>
    )

  return (
    <section className="mx-auto mt-4 max-w-6xl px-4 sm:px-6" aria-label={t("clubPage.flashLabel")}>
      <div className="flex items-center gap-3 rounded-card border border-warn/40 bg-warn/[0.08] px-4 py-3 sm:px-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-warn/20 text-warn">
          <Zap size={17} aria-hidden="true" />
        </span>
        <p className="min-w-0 text-sm leading-snug">
          <span className="block text-xs font-bold text-warn">{t("clubPage.flashLabel")}</span>
          <span className="font-semibold text-ink">{text}</span>
        </p>
      </div>
    </section>
  )
}
