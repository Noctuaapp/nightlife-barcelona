import type { ReactNode } from "react"
import IntlLocale from "./IntlLocale"
import { messagesFor } from "../../lib/intl/messages"
import type { IntlLang } from "../../lib/intl/lang"

// Una página de la web de siempre, en el idioma de la dirección (11/12/2026, ver IntlLocale). Componente de servidor:
// el diccionario se carga aquí y viaja ya hecho, así que el HTML sale traducido.
export default function AppInLang({ lang, children }: { lang: IntlLang; children: ReactNode }) {
  return (
    <div lang={lang}>
      <IntlLocale lang={lang} messages={messagesFor(lang)}>
        {children}
      </IntlLocale>
    </div>
  )
}
