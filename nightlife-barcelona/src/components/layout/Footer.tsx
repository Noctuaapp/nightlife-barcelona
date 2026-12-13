"use client"

import Link from "../system/CityLink"
import Image from "next/image"
import { useLanguage } from "../../context/LanguageContext"
import { useCityT } from "../../lib/useCityT"
import { OPEN_CONSENT_EVENT } from "../../lib/consent"
import { EVENTS_HIDDEN } from "../../lib/featureFlags"

export default function Footer() {
  const { t, locale } = useLanguage()
  const tc = useCityT()
  // Guía de Nochevieja (15/11/2026): en español y catalán la página española; en inglés, alemán, francés e italiano su guía en ese idioma
  // (con hreflang entre las cinco); en el resto, la guía en inglés.
  const nyeHref =
    locale === "es" || locale === "ca"
      ? "/nochevieja-barcelona"
      : `/${locale === "de" || locale === "fr" || locale === "it" ? locale : "en"}/guides/new-years-eve-barcelona`

  return (
    <footer className="mt-20 border-t border-white/10 bg-night px-4 pb-28 pt-14 text-ink md:pb-14">
      <div className="mx-auto max-w-7xl">

        {/* Para locales: antes era un recuadro gris más, fácil de pasar por alto. Ahora es una banda
            destacada con el color de la marca, título, una frase de qué ganan y un botón claro. */}
        <a
          href="/para-locales"
          className="group mb-14 flex flex-col gap-5 overflow-hidden rounded-card border border-brand/40 p-6 transition hover:border-brand/70 sm:flex-row sm:items-center sm:justify-between sm:p-8"
          style={{ background: "linear-gradient(120deg, rgba(124,92,255,0.28) 0%, rgba(124,92,255,0.10) 55%, rgba(236,72,153,0.14) 100%)" }}
        >
          <div className="min-w-0">
            <p className="font-display text-xl leading-tight text-ink sm:text-2xl">{t("footer.venueTitle")}</p>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-200">{t("footer.venueText")}</p>
          </div>
          {/* Botón (13/12/2026): antes una píldora blanca con una flecha de texto que quedaba pobre. Ahora con el degradado de la marca,
              como los botones principales de la web. */}
          <span
            className="inline-flex shrink-0 items-center gap-2.5 self-start rounded-full px-6 py-3 text-[15px] font-bold text-white shadow-[0_14px_34px_-12px_rgba(236,72,153,0.65)] ring-1 ring-white/15 transition group-hover:brightness-110 sm:self-auto"
            style={{ background: "linear-gradient(135deg, #a855f7 0%, #ec4899 100%)" }}
          >
            {t("footer.venueButton")}
            {/* Flecha con estela (13/12/2026): una punta redondeada y, detrás, una estela que se desvanece, como en movimiento.
                Sin círculo. Se adelanta un poco al pasar el ratón. */}
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 overflow-visible transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none">
              <defs>
                <linearGradient id="noctua-cta-trail" x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0" stopColor="#fff" stopOpacity="0" />
                  <stop offset="1" stopColor="#fff" />
                </linearGradient>
              </defs>
              <path d="M0 11.35 15.5 10.7v2.6L0 12.65Z" fill="url(#noctua-cta-trail)" />
              <path d="M12.6 6.2 18.6 12l-6 5.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </a>

        {/* Top row */}
        <div className="grid grid-cols-1 gap-12 md:grid-cols-3">

          {/* Brand */}
          <div>
            <Image src="/noctua_logo.png" alt="Noctua" width={160} height={98} className="h-10 w-auto object-contain" />
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              {tc("footer.tagline")}
            </p>
          </div>

          {/* Links */}
          <div>
            <p className="mb-4 text-sm font-semibold text-zinc-300">{t("footer.explore")}</p>
            <div className="flex flex-col gap-3">
              <Link href="/clubs" className="text-sm text-zinc-400 transition hover:text-ink">{t("nav.clubs")}</Link>
              <Link href="/events" className="text-sm text-zinc-400 transition hover:text-ink">
                {t("nav.events")}
                {EVENTS_HIDDEN && <span className="ml-2 rounded-full bg-warn/20 px-2 py-0.5 text-[10px] font-bold text-warn">{t("nav.soon")}</span>}
              </Link>
              <Link href="/essentials" className="text-sm text-zinc-400 transition hover:text-ink">{t("nav.essentials")}</Link>
              <Link href="/map" className="text-sm text-zinc-400 transition hover:text-ink">{t("nav.map")}</Link>
              <Link href="/plan" className="text-sm text-zinc-400 transition hover:text-ink">{t("nav.plan")}</Link>
              <Link href={nyeHref} className="text-sm text-zinc-400 transition hover:text-ink">{t("footer.link_nye")}</Link>
            </div>
          </div>

          {/* Legal */}
          <div>
            <p className="mb-4 text-sm font-semibold text-zinc-300">{t("footer.legal")}</p>
            <div className="flex flex-col gap-3">
              <Link href="/privacy" className="text-sm text-zinc-400 transition hover:text-ink">{t("footer.link_privacy")}</Link>
              <Link href="/terms" className="text-sm text-zinc-400 transition hover:text-ink">{t("footer.link_terms")}</Link>
              <Link href="/contact" className="text-sm text-zinc-400 transition hover:text-ink">{t("footer.link_contact")}</Link>
              <Link href="/faq" className="text-sm text-zinc-400 transition hover:text-ink">{t("footer.link_faq")}</Link>
              <Link href="/derechos" className="text-sm text-zinc-400 transition hover:text-ink">{t("footer.link_rights")}</Link>
              <Link href="/opinion" className="text-sm text-zinc-400 transition hover:text-ink">{t("footer.link_feedback")}</Link>
              {/* Vuelve a abrir el banner de cookies para cambiar la decisión */}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}
                className="text-left text-sm text-zinc-400 transition hover:text-ink"
              >
                {t("footer.link_cookies")}
              </button>
            </div>
          </div>
        </div>

        {/* Bottom row */}
        <div className="mt-12 flex border-t border-white/10 pt-8 flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <p className="text-xs text-zinc-400">{tc("footer.copyright")}</p>
          <p className="max-w-md text-xs text-zinc-400">
            {t("footer.privacy_note")}
          </p>
        </div>

      </div>
    </footer>
  )
}