"use client"

import { useContext, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import esMessages from "../../../public/messages/es.json"
import { LanguageContext, lookup, type Locale } from "../../context/LanguageContext"
import { usePagePath } from "../../lib/pagePath"
import { PATH_LANGS } from "../../lib/pathLang"

// La web de siempre, en el idioma de la dirección (11/12/2026).
//
// «Las páginas en otro idioma se ven mal, sin foto ni nada: toda la web debería verse igual.» Hasta ahora /en, /de, /fr e /it
// eran otras páginas, más sencillas (components/intl/pages con su propio marco, IntlShell), porque la web normal cargaba el
// idioma en el navegador y el HTML del servidor —el que lee Google— salía siempre en español. Ahora esas direcciones
// enseñan las MISMAS páginas que en español (fichas con fotos, barrios, eventos, esenciales…), y este componente les da
// el idioma de la dirección desde el servidor: recibe ese diccionario ya cargado (lib/intl/messages.ts), así que el HTML
// sale traducido desde el primer byte. Lo que falte en ese idioma sale en español, como en el resto de la web.
//
// Cambiar de idioma en el menú lleva a la misma página en ese idioma: /en, /de, /fr o /it si existe; si no (español,
// catalán, neerlandés, portugués), a la página en español, que ya arranca en el idioma elegido.

const TO_SPANISH: [RegExp, string][] = [
  [/^\/neighbourhoods\//, "/barrio/"],
  [/^\/night-bus(?=\/|$)/, "/nitbus"],
  [/^\/guides(?=\/|$).*/, "/"],
]

/** La dirección en español de una parte de dirección de las páginas en otro idioma ("/neighbourhoods/gracia" → "/barrio/gracia"). */
export function spanishPathOf(sub: string): string {
  let out = sub || "/"
  for (const [re, to] of TO_SPANISH) {
    if (re.test(out)) {
      out = out.replace(re, to)
      break
    }
  }
  return out || "/"
}

type Messages = Record<string, unknown>

export default function IntlLocale({ lang, messages, children }: { lang: Locale; messages: Messages; children: ReactNode }) {
  const root = useContext(LanguageContext)
  const router = useRouter()
  const path = usePagePath() || ""

  const t = (key: string): string => lookup(messages, key) ?? lookup(esMessages, key) ?? key

  const setLocale = (next: Locale) => {
    root.setLocale(next)
    if (next === lang) return
    const sub = path.replace(/^\/(en|de|fr|it)(?=\/|$)/, "")
    if ((PATH_LANGS as readonly string[]).includes(next)) router.push(`/${next}${sub}`)
    else router.push(spanishPathOf(sub))
  }

  return <LanguageContext.Provider value={{ locale: lang, setLocale, t }}>{children}</LanguageContext.Provider>
}
