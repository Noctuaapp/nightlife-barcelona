"use client"

import type { ReactNode } from "react"
import { Lock } from "lucide-react"
import { useLanguage } from "../../context/LanguageContext"
import { useClubPlan } from "../../lib/clubPlan"
import type { PlanFeature } from "../../lib/planFeatures"

// Candado para lo que el plan del local no incluye (07/12/2026, supabase/165). Se sigue viendo lo que hay (atenuado y sin
// poder tocarlo) y encima dice en qué plan está incluido, con un enlace a Mensajes para pedirlo. Sin plan configurado
// no cambia nada.

const ASK_HREF = "/mi-club#mensajes"

export function PlanLockNote({ feature, compact = false }: { feature: PlanFeature; compact?: boolean }) {
  const { t } = useLanguage()
  const plan = useClubPlan()
  const name = plan.unlockFor(feature)
  const text = name ? t("ownerPortal.planLockedIn").replace("{plan}", name) : t("ownerPortal.planLockedNone")
  if (compact) {
    return (
      <p className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-zinc-200">
        <Lock size={13} aria-hidden="true" className="text-brand-soft" /> {text}
        <a href={ASK_HREF} className="text-brand-soft underline underline-offset-2 hover:text-ink">
          {t("ownerPortal.planAsk")}
        </a>
      </p>
    )
  }
  return (
    <div className="flex max-w-xs flex-col items-center gap-2 rounded-2xl border border-white/15 bg-night/95 px-5 py-4 text-center shadow-xl">
      <Lock size={18} aria-hidden="true" className="text-brand-soft" />
      <p className="text-sm font-semibold text-ink">{text}</p>
      <a href={ASK_HREF} className="text-sm font-semibold text-brand-soft underline underline-offset-2 hover:text-ink">
        {t("ownerPortal.planAsk")}
      </a>
    </div>
  )
}

export default function PlanGate({ feature, children }: { feature: PlanFeature; children: ReactNode }) {
  const plan = useClubPlan()
  if (plan.can(feature)) return <>{children}</>
  return (
    <div className="relative min-h-[10rem]">
      <div inert aria-hidden="true" className="pointer-events-none select-none opacity-35">
        {children}
      </div>
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <PlanLockNote feature={feature} />
      </div>
    </div>
  )
}
