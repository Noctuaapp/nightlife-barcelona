import en from "../../../public/messages/en.json"
import de from "../../../public/messages/de.json"
import fr from "../../../public/messages/fr.json"
import it from "../../../public/messages/it.json"
import type { IntlLang } from "./lang"

// Diccionarios de la web para las páginas /en, /de, /fr e /it (11/12/2026). Solo se usan en el servidor: cada página en
// otro idioma pasa el suyo a components/intl/IntlLocale para que el HTML salga ya traducido.

const MESSAGES: Record<IntlLang, Record<string, unknown>> = { en, de, fr, it }

export function messagesFor(lang: IntlLang): Record<string, unknown> {
  return MESSAGES[lang]
}
