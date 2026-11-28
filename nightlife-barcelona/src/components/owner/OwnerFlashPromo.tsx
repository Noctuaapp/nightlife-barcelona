"use client"

import { useState } from "react"
import { Zap } from "lucide-react"
import { supabase } from "../../lib/supabase"
import { useLanguage } from "../../context/LanguageContext"
import { toast } from "../ui/Toast"
import { nightDay } from "../../lib/scheduleNotices"
import { touchCache, clubPaths } from "../../lib/touchCache"

// Promo flash de esta noche en /mi-club (28/11/2026, supabase/141). El local publica algo solo para hoy («2x1 hasta las
// 00:00») y sale en su ficha hasta las 6:00, cuando cambia la noche. Se guarda al momento, como el estado de la cola.

export default function OwnerFlashPromo({
  clubId,
  slug,
  initialText,
  initialNight,
}: {
  clubId: number
  slug: string
  initialText: string | null
  initialNight: string | null
}) {
  const { t } = useLanguage()
  const tonight = nightDay()
  const [live, setLive] = useState<string | null>(initialNight === tonight ? initialText : null)
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)

  const save = async (value: string | null) => {
    setBusy(true)
    const { error } = await supabase
      .from("clubs")
      .update({ flash_promo: value, flash_promo_night: value ? tonight : null })
      .eq("id", clubId)
    setBusy(false)
    if (error) return toast(`${t("ownerPortal.flashError")}: ${error.message}`, 5000)
    setLive(value)
    setText("")
    touchCache(clubPaths(slug))
  }

  const publish = () => {
    const v = text.trim()
    if (v.length < 3) return toast(t("ownerPortal.flashPh"), 3000)
    save(v.slice(0, 80))
  }

  return (
    <div className="rounded-[22px] border border-white/10 bg-surface p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-bold text-ink">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-warn/15 text-warn">
          <Zap size={16} aria-hidden="true" />
        </span>
        {t("ownerPortal.flashTitle")}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-zinc-300">{t("ownerPortal.flashDesc")}</p>
      {live ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/40 bg-warn/[0.08] px-4 py-3">
          <p className="min-w-0 text-sm">
            <span className="font-semibold text-warn">{t("ownerPortal.flashLive")}</span>{" "}
            <span className="font-semibold text-ink">{live}</span>
          </p>
          <button type="button" onClick={() => save(null)} disabled={busy} className="rounded-full px-3.5 py-2 text-xs font-bold text-zinc-200 ring-1 ring-white/20 transition hover:bg-white/5 disabled:opacity-50">
            {t("ownerPortal.flashRemove")}
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 80))}
            onKeyDown={(e) => e.key === "Enter" && publish()}
            placeholder={t("ownerPortal.flashPh")}
            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-base text-ink outline-none transition placeholder:text-zinc-500 focus:border-brand focus:bg-white/[0.06]"
          />
          <button type="button" onClick={publish} disabled={busy} className="shrink-0 rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50">
            {t("ownerPortal.flashPublish")}
          </button>
        </div>
      )}
    </div>
  )
}
