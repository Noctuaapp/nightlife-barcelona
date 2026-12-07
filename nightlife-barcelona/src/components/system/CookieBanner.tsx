"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePagePath } from "../../lib/pagePath"
import { useLanguage } from "../../context/LanguageContext"
import { useConsent } from "../../lib/useConsent"
import { OPEN_CONSENT_EVENT, saveConsent } from "../../lib/consent"
import { setPopupState, useCookiesYield } from "../../lib/popupGate"

// Banner de cookies (30/10/2026). Pide permiso solo para lo opcional: la marca que recuerda qué se
// votó en la encuesta del día cuando no hay cuenta y, desde el 26/11/2026, el código de vuelta para saber
// si la gente vuelve otro día (lib/consent.ts). Lo imprescindible (sesión,
// idioma) y la analítica propia, que no guarda nada en el dispositivo, no lo necesitan.
//
// Criterios: «Aceptar» y «Rechazar» con el mismo tamaño y el mismo aspecto (que rechazar sea tan
// fácil como aceptar); nada marcado de antemano; no tapa la página (es una tarjeta, no un muro); y se
// puede cambiar la decisión cuando se quiera desde «Preferencias de cookies» en el pie de página.
// Colocación (30/10/2026): recuadro pequeño abajo a la derecha, por encima de la barra inferior. Antes
// ocupaba casi todo el ancho del móvil y tapaba contenido. Los botones siguen siendo iguales entre sí.
// No sale en el admin. Hasta que se lee el navegador (`ready`) no se pinta nada, para no romper la
// hidratación ni parpadear a quien ya decidió.
//
// Cola de avisos (03/11/2026, lib/popupGate.ts): la primera vez es lo primero que sale. Si la persona lo
// ignora, a los 20 s cede el sitio a la encuesta o al aviso de registro y se esconde mientras estén
// en pantalla (no se da por decidido: vuelve cuando se cierren). Si se abre a propósito desde
// «Preferencias de cookies», se ve siempre.
export default function CookieBanner() {
  const { t } = useLanguage()
  const pathname = usePagePath() || ""
  const consent = useConsent()
  const [reopened, setReopened] = useState(false)
  const yielding = useCookiesYield()
  // Primera vez, sin decidir: el banner cuenta como aviso abierto para la cola.
  const firstTime = consent.ready && !consent.decided && !pathname.startsWith("/admin")

  useEffect(() => {
    const open = () => setReopened(true)
    window.addEventListener(OPEN_CONSENT_EVENT, open)
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, open)
  }, [])

  useEffect(() => {
    if (!firstTime) return
    setPopupState("cookies", { open: true })
    return () => setPopupState("cookies", { open: false })
  }, [firstTime])

  if (!consent.ready || pathname.startsWith("/admin")) return null
  if (consent.decided && !reopened) return null
  if (yielding && !reopened) return null

  const choose = (optional: boolean) => {
    saveConsent(optional)
    setReopened(false)
  }

  const buttonClass =
    "flex-1 rounded-ctl border border-white/25 bg-white/[0.08] px-3 py-2 text-xs font-semibold text-ink transition hover:bg-white/[0.14] active:scale-95"

  return (
    <div className="pointer-events-none fixed bottom-[calc(96px+env(safe-area-inset-bottom))] right-3 z-[900] w-[min(19rem,calc(100vw-1.5rem))] md:bottom-24 md:right-6">
      <div
        role="dialog"
        aria-labelledby="cookie-banner-title"
        aria-describedby="cookie-banner-text"
        className="pointer-events-auto rounded-card border border-white/10 bg-surface p-3.5 shadow-2xl"
      >
        <p id="cookie-banner-title" className="font-display text-sm text-ink">
          {t("cookieBanner.title")}
        </p>
        <p id="cookie-banner-text" className="mt-1.5 text-xs leading-snug text-zinc-300">
          {t("cookieBanner.text")}{" "}
          <Link href="/privacy#cookies" className="font-semibold text-brand-soft underline underline-offset-2 hover:text-ink">
            {t("cookieBanner.more")}
          </Link>
        </p>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => choose(false)} className={buttonClass}>
            {t("cookieBanner.reject")}
          </button>
          <button type="button" onClick={() => choose(true)} className={buttonClass}>
            {t("cookieBanner.accept")}
          </button>
        </div>
      </div>
    </div>
  )
}
