"use client"

import { useEffect } from "react"
import { useLanguage } from "../../context/LanguageContext"
import { toast } from "../ui/Toast"
import { track } from "../../lib/track"

// Vuelta de Google con error (13/12/2026). Si la persona cancela en la pantalla de Google, o Google/Supabase fallan, se
// vuelve a la web con «#error=…&error_description=…» (o en ?query) y antes no pasaba nada: parecía que el botón no
// funcionaba. Ahora sale un aviso corto y se limpia la dirección. No toca las vueltas buenas (#access_token=…).
const AUTH_PARAMS = ["error", "error_code", "error_description", "sb"]

export default function AuthReturnNotice() {
  const { t } = useLanguage()
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""))
    const query = new URLSearchParams(window.location.search)
    const from = hash.get("error_description") || hash.get("error") ? hash : query.get("error_description") ? query : null
    if (!from) return
    const code = from.get("error_code") || from.get("error") || ""
    const cancelled = /access_denied|cancel/i.test(`${code} ${from.get("error_description") || ""}`)
    window.setTimeout(() => toast(cancelled ? t("signup.googleCancelled") : t("signup.googleError"), 5000), 400)
    track("google_return_error", { meta: { code: code.slice(0, 60) } })
    // Dirección limpia: sin el error en el #, ni en la query.
    AUTH_PARAMS.forEach((k) => query.delete(k))
    const search = query.toString()
    window.history.replaceState(window.history.state, "", window.location.pathname + (search ? `?${search}` : ""))
  }, [t])
  return null
}
