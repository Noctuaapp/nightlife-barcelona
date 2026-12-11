import Header from "../layout/Header"
import Footer from "../layout/Footer"
import BottomNav from "../layout/BottomNav"
import AppInLang from "./AppInLang"
import type { IntlLang } from "../../lib/intl/lang"

// Marco de las páginas en inglés, alemán, francés e italiano (/en, /de, /fr, /it) que no tienen gemela en español (las guías).
// Desde el 11/12/2026 es el de la web de siempre: cabecera, pie y barra de abajo, ya traducidos desde el servidor
// (components/intl/AppInLang). Antes era un marco propio, con otra cabecera y otro pie, y parecía otra web.

export default function IntlShell({
  lang,
  children,
}: {
  lang: IntlLang
  children: React.ReactNode
  /** Parte de la dirección tras /{idioma} de esta página ("" = portada, "/clubs/xxx"). Ya no se usa: el menú de idiomas es el de la web. */
  sub?: string
  /** Dirección de la misma página en español (si existe). Ya no se usa (ver arriba). */
  esHref?: string | null
  /** Sección activa del menú. Ya no se usa (ver arriba). */
  current?: string
}) {
  // 11/12/2026: el marco es el de la web de siempre (cabecera, pie y barra de abajo), en el idioma de la página
  // (components/intl/AppInLang). Antes estas páginas llevaban una cabecera y un pie propios y se veían como otra web.
  return (
    <AppInLang lang={lang}>
      <Header />
      <main className="min-h-screen bg-night pb-24 text-ink">{children}</main>
      <Footer />
      <BottomNav />
    </AppInLang>
  )
}
