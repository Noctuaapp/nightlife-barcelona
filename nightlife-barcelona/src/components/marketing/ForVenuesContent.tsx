"use client"

import Link from "next/link"
import { Check } from "lucide-react"
import Icon from "../ui/Icon"
import { useLanguage } from "../../context/LanguageContext"

const ACCESS_HREF = "/contact?type=owner_access"

export default function ForVenuesContent() {
  const { t } = useLanguage()

  const features = [
    { icon: "clipboard", title: t("forVenues.f1Title"), body: t("forVenues.f1Body") },
    { icon: "users", title: t("forVenues.f2Title"), body: t("forVenues.f2Body") },
    { icon: "calendar", title: t("forVenues.f3Title"), body: t("forVenues.f3Body") },
    { icon: "ticket", title: t("forVenues.f4Title"), body: t("forVenues.f4Body") },
  ]
  const steps = [t("forVenues.step1"), t("forVenues.step2"), t("forVenues.step3")]
  // Programa Fundadores, código Noctua y planes (28/11/2026, plan de monetización). Los precios son los del plan:
  // sin IVA, públicos e iguales para todos; los de pago empiezan en 2027 y estar en Noctua es gratis siempre.
  const founderHref = `${ACCESS_HREF}&subject=${encodeURIComponent(t("forVenues.founderSubject"))}`
  const plans = (["Free", "Pro", "Dest", "Socio"] as const).map((k) => ({
    key: k,
    name: t(`forVenues.plan${k}Name`),
    price: t(`forVenues.plan${k}Price`),
    period: t(`forVenues.plan${k}Period`),
    items: [t(`forVenues.plan${k}1`), t(`forVenues.plan${k}2`), t(`forVenues.plan${k}3`)],
  }))
  const others = [
    { href: "/contact?type=suggest_essential", title: t("forVenues.otherEssentialTitle"), body: t("forVenues.otherEssentialBody") },
    { href: "/contact?type=suggest_venue", title: t("forVenues.otherMissingTitle"), body: t("forVenues.otherMissingBody") },
    { href: "/contact?type=club_partnership", title: t("forVenues.otherPartnerTitle"), body: t("forVenues.otherPartnerBody") },
  ]

  return (
    <main className="min-h-screen bg-night text-ink">
      <section className="mx-auto max-w-5xl px-4 pb-12 pt-10 sm:px-6 sm:pt-16">
        <p className="text-sm font-semibold text-brand-soft">{t("forVenues.kicker")}</p>
        <h1 className="font-display mt-3 max-w-3xl text-[2.1rem] leading-[1.06] sm:text-6xl">{t("forVenues.title")}</h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-zinc-300">{t("forVenues.subtitle")}</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href={ACCESS_HREF} className="rounded-ctl bg-brand px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-brand-strong">
            {t("forVenues.cta")}
          </Link>
          <Link href="/mi-club" className="rounded-ctl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-ink transition hover:bg-white/10">
            {t("forVenues.haveAccess")}
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-14 sm:px-6">
        <div className="rounded-card border border-brand/40 bg-brand/[0.08] p-6 sm:p-8">
          <p className="text-sm font-semibold text-brand-soft">{t("forVenues.founderKicker")}</p>
          <h2 className="font-display mt-2 text-2xl sm:text-3xl">{t("forVenues.founderTitle")}</h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-200 sm:text-base">{t("forVenues.founderBody")}</p>
          <Link href={founderHref} className="mt-5 inline-flex rounded-ctl bg-brand px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-brand-strong">
            {t("forVenues.founderCta")}
          </Link>
        </div>
        <div className="mt-4 rounded-card border border-white/10 bg-surface p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
            <Icon name="ticket" className="h-5 w-5 text-brand-soft" /> {t("forVenues.promoTitle")}
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-300">{t("forVenues.promoBody")}</p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 sm:px-6">
        <h2 className="text-xl font-semibold">{t("forVenues.featuresTitle")}</h2>
        <div className="mt-5 grid gap-px overflow-hidden rounded-card border border-white/10 bg-white/10 sm:grid-cols-2">
          {features.map((f) => (
            <div key={f.title} className="bg-surface p-6">
              <Icon name={f.icon} className="h-6 w-6 text-brand-soft" />
              <h3 className="mt-4 text-base font-semibold text-ink">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-14 max-w-5xl px-4 sm:px-6">
        <h2 className="text-xl font-semibold">{t("forVenues.plansTitle")}</h2>
        <p className="mt-2 max-w-2xl text-sm text-zinc-300">{t("forVenues.plansSub")}</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => (
            <div key={p.key} className={`flex flex-col rounded-card border p-5 ${p.key === "Pro" ? "border-brand/50 bg-brand/[0.06]" : "border-white/10 bg-surface"}`}>
              <p className="text-sm font-semibold text-brand-soft">{p.name}</p>
              <p className="font-display mt-2 text-3xl leading-none text-ink">{p.price}</p>
              <p className="mt-1.5 text-xs text-zinc-400">{p.period}</p>
              <ul className="mt-4 space-y-2">
                {p.items.map((it) => (
                  <li key={it} className="flex gap-2 text-sm leading-snug text-zinc-200">
                    <Check size={15} className="mt-0.5 shrink-0 text-brand-soft" aria-hidden="true" />
                    {it}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-zinc-500">{t("forVenues.plansNote")}</p>
      </section>

      <section className="mx-auto mt-14 max-w-5xl px-4 sm:px-6">
        <h2 className="text-xl font-semibold">{t("forVenues.howTitle")}</h2>
        <ol className="mt-5 space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-4 rounded-card border border-white/10 bg-surface p-5">
              <span className="font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/20 text-sm text-brand-soft">{i + 1}</span>
              <p className="pt-1.5 text-sm leading-relaxed text-zinc-200">{s}</p>
            </li>
          ))}
        </ol>
        <Link href={ACCESS_HREF} className="mt-6 inline-flex rounded-ctl bg-brand px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-brand-strong">
          {t("forVenues.cta")}
        </Link>
      </section>

      <section className="mx-auto mt-14 max-w-5xl px-4 pb-6 sm:px-6">
        <h2 className="text-xl font-semibold">{t("forVenues.otherTitle")}</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {others.map((o) => (
            <Link key={o.href} href={o.href} className="group rounded-card border border-white/10 bg-surface p-5 transition hover:border-white/25">
              <p className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
                {o.title}
                <Icon name="arrow" className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-ink" />
              </p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{o.body}</p>
            </Link>
          ))}
        </div>
      </section>
    </main>
  )
}
