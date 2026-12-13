"use client"

import { useState } from "react"
import { supabase } from "../../lib/supabase"
import { inAppBrowser, openInChromeUrl, type InAppName } from "../../lib/inAppBrowser"
import { toast } from "../ui/Toast"
import { safeNextPath } from "../../lib/nextPath"
import { track } from "../../lib/track"
import { useLanguage } from "../../context/LanguageContext"

// «Continuar con Google» (29/10/2026): un solo botón para registro, inicio de sesión y las zonas
// privadas. Es el camino con menos pereza (sin contraseña ni formulario), así que se pinta blanco, con
// el logo de colores y sombra: lo más llamativo de cada pantalla. Sirve igual para crear la cuenta que
// para entrar: Google decide. `from` se anota en google_click para ver desde dónde se pulsa
// (signup | login | wall | modal | join).
//
// `next`: a dónde volver al terminar. En /signup y /login se lee de ?next=; en las zonas privadas
// (mapa, plan, favoritos…) se pasa la ruta actual.
export default function GoogleButton({
  from,
  next,
  className = "",
  onBeforeGo,
}: {
  from: "signup" | "login" | "wall" | "modal" | "join"
  next?: string
  className?: string
  // Para que quien lo usa anote la pulsación a su manera (p. ej. el aviso de registro de las fichas).
  // Si devuelve una promesa, se espera (ver `go`).
  onBeforeGo?: () => void | Promise<void>
}) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  // Dentro de Instagram, TikTok… Google rechaza el inicio de sesión (13/12/2026): se explica cómo abrir la web en el navegador.
  const [inApp, setInApp] = useState<{ app: InAppName; chrome: string | null; ios: boolean } | null>(null)

  const go = async () => {
    if (busy) return
    setError(false)
    const ua = navigator.userAgent
    const app = inAppBrowser(ua)
    if (app) {
      setInApp({ app, chrome: openInChromeUrl(window.location.href, ua), ios: /iPhone|iPad|iPod/i.test(ua) })
      track("google_inapp", { meta: { from, app } })
      return
    }
    setBusy(true)
    // Justo después de este clic el navegador se va a Google: si el aviso de analítica aún no ha salido,
    // la salida de la página lo cancela y la pulsación se perdía de Admin › Visitas (05/11/2026).
    // Se espera a que se envíe, con tope de 1 s para no retrasar el inicio de sesión si la red va lenta.
    const sent = Promise.all([track("google_click", { meta: { from } }), onBeforeGo?.()])
    await Promise.race([sent, new Promise((resolve) => setTimeout(resolve, 1000))])
    const back = next ?? safeNextPath()
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${back}` },
    })
    // Si todo va bien el navegador ya se está yendo a Google. Si no (sin conexión, Google desactivado…), antes el botón no
    // hacía nada y no se sabía por qué: ahora se dice y se puede volver a probar.
    if (oauthError) {
      setBusy(false)
      setError(true)
      track("google_error", { meta: { from, reason: oauthError.message.slice(0, 80) } })
    }
  }

  const appName = inApp
    ? { instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", snapchat: "Snapchat", linkedin: "LinkedIn", pinterest: "Pinterest", line: "LINE", twitter: "X", webview: t("signup.inAppGeneric") }[inApp.app]
    : ""

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast(t("signup.linkCopied"))
    } catch {
      /* sin permiso para el portapapeles: queda el paso a mano */
    }
  }

  return (
    <div className={className}>
    <button
      type="button"
      onClick={go}
      disabled={busy}
      aria-busy={busy}
      className={`flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-6 py-4 text-[15px] font-bold text-[#1f1f1f] shadow-[0_12px_32px_-14px_rgba(255,255,255,0.55)] transition hover:bg-zinc-100 active:scale-[0.99] disabled:cursor-wait disabled:opacity-80`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
      </svg>
      {busy ? t("signup.googleBusy") : t("signup.google")}
    </button>
    {error && (
      <p role="alert" className="mt-2 text-center text-xs font-semibold text-warn">
        {t("signup.googleError")}
      </p>
    )}
    {inApp && (
      <div role="alert" className="mt-3 rounded-2xl bg-white/[0.06] p-4 text-left ring-1 ring-white/10">
        <p className="text-sm font-bold text-white">{t("signup.googleInAppTitle").replace("{app}", appName)}</p>
        <p className="mt-1 text-xs leading-relaxed text-zinc-300">{inApp.ios ? t("signup.googleInAppIos") : t("signup.googleInAppAndroid")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {inApp.chrome && (
            <a
              href={inApp.chrome}
              onClick={() => track("google_inapp_open", { meta: { from, app: inApp.app } })}
              className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#1f1f1f]"
            >
              {t("signup.openInChrome")}
            </a>
          )}
          <button type="button" onClick={copyLink} className="rounded-full px-4 py-2 text-xs font-bold text-white ring-1 ring-white/20">
            {t("signup.copyLink")}
          </button>
        </div>
      </div>
    )}
    </div>
  )
}
