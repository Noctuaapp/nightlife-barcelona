"use client"

import { useEffect, useState } from "react"
import { Zap } from "lucide-react"
import { useLanguage } from "../../../context/LanguageContext"
import { nightDay } from "../../../lib/scheduleNotices"

// Promo flash de esta noche en la ficha (28/11/2026, supabase/141). La publica el local desde /mi-club. Se comprueba en el
// navegador que sea de la noche en curso, para que una página guardada en caché nunca enseñe la promo de ayer.

export default function FlashPromo({ text, night }: { text?: string | null; night?: string | null }) {
  const { t } = useLanguage()
  const [show, setShow] = useState(false)

  useEffect(() => {
    setShow(!!text && !!night && night === nightDay())
  }, [text, night])

  if (!show || !text) return null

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
