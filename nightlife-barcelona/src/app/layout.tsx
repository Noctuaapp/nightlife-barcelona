import type { Metadata, Viewport } from "next"
import { Unbounded, Plus_Jakarta_Sans } from "next/font/google"
import { Analytics } from "@vercel/analytics/react"
import { FavoritesProvider } from "../context/FavoritesContext"
import { LanguageProvider } from "../context/LanguageContext"
import TermsGate from "../components/auth/TermsGate"
import AuthReturnNotice from "../components/auth/AuthReturnNotice"
import { INSTALL_EARLY_SCRIPT } from "../lib/installEarly"
import MaintenanceGate from "../components/system/MaintenanceGate"
import AutoCityScope from "../components/system/AutoCityScope"
import TrafficSource from "../components/system/TrafficSource"
import InstallCapture from "../components/system/InstallCapture"
import InstallBanner from "../components/system/InstallBanner"
import EventsPreviewCookie from "../components/system/EventsPreviewCookie"
import ViewAsUserSwitch from "../components/admin/ViewAsUserSwitch"
import ToastHost from "../components/ui/Toast"
import PartyPollPopup from "../components/fun/PartyPollPopup"
import CookieBanner from "../components/system/CookieBanner"
import JoinNoctuaPrompt from "../components/nightlife/JoinNoctuaPrompt"
import ChristmasDecor from "../components/system/ChristmasDecor"
import "./globals.css"
import { safeJsonLd } from "../lib/structuredData"
import { isCityOpen } from "../lib/cities"
import { PATH_LANG_SCRIPT } from "../lib/pathLang"

// Antes toda la app caía en Arial/Helvetica (la fuente por defecto del sistema, sin declarar
// ninguna propia) — probablemente lo que más "delata" que una app no tiene identidad propia.
// Unbounded es la display para títulos grandes (nombre del club, titulares) — tiene ese carácter
// geométrico y contundente de cartel/flyer de club que encaja con la vida nocturna, no es una
// sans neutra más. Plus Jakarta Sans es la que lleva todo el texto funcional (botones, UI,
// párrafos): limpia y muy legible en tamaños pequeños, sin competir con la display.
const unbounded = Unbounded({
  subsets: ["latin"],
  weight: ["800"],
  variable: "--font-display",
  display: "swap",
})

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "800"],
  variable: "--font-sans",
  display: "swap",
})

// Antes el título, la descripción y el "locale" de esta página (la que Google indexa como
// portada del sitio) estaban en inglés, mientras que /clubs, /events y el resto de páginas ya
// usan español ("es_ES") — una inconsistencia que confunde a Google sobre en qué idioma está
// realmente el sitio, justo cuando el público objetivo (Barcelona) busca en español. Ahora todo
// el sitio declara el mismo idioma.
// Color de la barra del navegador y de la app instalada (el fondo de la web, "night"). La web ya se
// puede instalar como app: ver app/manifest.ts.
export const viewport: Viewport = {
  themeColor: "#0a0910",
}

export const metadata: Metadata = {
  metadataBase: new URL("https://www.noctuaapp.com"),
  title: "Noctua — Vida nocturna en Barcelona",
  description: "Descubre las mejores discotecas, eventos y fiestas de Barcelona. Colas en directo, horarios, precios y todo lo que necesitas para salir de noche.",
  keywords: "vida nocturna Barcelona, discotecas Barcelona, clubs Barcelona, eventos Barcelona, fiesta Barcelona, ocio nocturno Barcelona",
  // "./" = cada página se declara canónica a sí misma (sin parámetros ?...). Antes aquí había la
  // URL de la portada fija, y toda página sin canonical propio (faq, privacy, essentials/*, map...)
  // heredaba "soy una copia de la home", lo que confunde a Google y frena su indexación.
  alternates: { canonical: "./" },
  openGraph: {
    title: "Noctua — Vida nocturna en Barcelona",
    description: "Descubre las mejores discotecas, eventos y fiestas de Barcelona.",
    url: "https://www.noctuaapp.com",
    siteName: "Noctua",
    images: [
      {
        // Imagen propia para compartir (26/11/2026): 1200×630 y ~150 KB. La del hero pesaba 318 KB y WhatsApp no
        // enseña la vista previa con imágenes de más de ~300 KB (solo salía el enlace). Además tenía otras medidas.
        url: "https://www.noctuaapp.com/og/barcelona.jpg",
        width: 1200,
        height: 630,
        alt: "Vida nocturna de Barcelona — Noctua",
      },
    ],
    locale: "es_ES",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Noctua — Vida nocturna en Barcelona",
    description: "Descubre las mejores discotecas, eventos y fiestas de Barcelona.",
    images: ["https://www.noctuaapp.com/og/barcelona.jpg"],
  },
  robots: {
    index: true,
    follow: true,
  },
  // Al "Añadir a pantalla de inicio" en iPhone se abre como app, con su nombre (el icono es
  // app/apple-icon.png).
  appleWebApp: { capable: true, title: "Noctua", statusBarStyle: "black" },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    // data-scroll-behavior="smooth": globals.css pone scroll-behavior: smooth en <html>. Desde Next 16, sin este
    // atributo el salto al inicio al cambiar de página también se anima, y si la página anterior era más
    // larga que la nueva (de /clubs a la portada) el navegador corta la animación y te deja abajo, en el pie.
    // Con el atributo, Next desactiva el scroll suave solo durante el cambio de página y sube de golpe.
    // suppressHydrationWarning: en /en, /de, /fr e /it el script de abajo cambia lang antes de que cargue React; es a propósito.
    <html lang="es" translate="no" data-scroll-behavior="smooth" className={`${unbounded.variable} ${plusJakarta.variable}`} suppressHydrationWarning>
      <head>
        <meta name="google" content="notranslate" />
        {/* Idioma real de /en, /de, /fr e /it antes de que se pinte nada (lib/pathLang.ts, 07/12/2026) */}
        <script dangerouslySetInnerHTML={{ __html: PATH_LANG_SCRIPT }} />
        {/* Aviso de «instalar app» de Chrome guardado antes de que cargue React (lib/installEarly.ts, 13/12/2026) */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_EARLY_SCRIPT }} />
      </head>
      <body>
        <LanguageProvider>
          <FavoritesProvider>
            <MaintenanceGate>
              {/* La ciudad en pantalla para toda la web (16/11/2026): las páginas comunes (perfil, favoritos, acceso…) heredan la
                  última ciudad vista en vez de caer en Barcelona. Ver lib/cityMemory.ts. */}
              <AutoCityScope>
                {/* Franja «Instala Noctua» arriba del todo, solo en móvil y si no está instalada (ver el componente) */}
                <InstallBanner />
                {children}
                {/* Quien tiene sesión debe haber aceptado los términos y confirmado su edad, en cualquier página */}
                <TermsGate />
                {/* Vuelta de «Continuar con Google» con error o cancelada: aviso corto en vez de nada */}
                <AuthReturnNotice />
                {/* Juego "¿Qué prefieres?" — popup diario para todos; sin cuenta, solo con permiso de cookies (ver el componente) */}
                <PartyPollPopup />
                {/* Permiso para lo opcional que se guarda en el dispositivo (ver lib/consent.ts) */}
                <CookieBanner />
                {/* Aviso de registro fuera de las fichas (las fichas llevan el suyo). Los tres avisos salen de uno en uno: ver lib/popupGate.ts */}
                <JoinNoctuaPrompt />
                {/* Luces y nieve de Navidad (1 dic – 6 ene, o forzadas desde /admin/herramientas) */}
                <ChristmasDecor />
              </AutoCityScope>
            </MaintenanceGate>
          </FavoritesProvider>
        </LanguageProvider>
        {/* Quién es Noctua para Google: nombre, logo y web oficial (ficha de marca en los
            resultados). */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: safeJsonLd({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Organization",
                  "@id": "https://www.noctuaapp.com/#org",
                  name: "Noctua",
                  url: "https://www.noctuaapp.com",
                  logo: "https://www.noctuaapp.com/noctua_logo.png",
                  email: "info@noctuaapp.com",
                  // Madrid se suma cuando la ciudad se abre al público (lib/cities.ts).
                  areaServed: isCityOpen("madrid") ? ["Barcelona", "Madrid"] : "Barcelona",
                },
                {
                  "@type": "WebSite",
                  "@id": "https://www.noctuaapp.com/#website",
                  name: "Noctua",
                  url: "https://www.noctuaapp.com",
                  inLanguage: "es-ES",
                  publisher: { "@id": "https://www.noctuaapp.com/#org" },
                },
              ],
            }),
          }}
        />
        <TrafficSource />
        <InstallCapture />
        <EventsPreviewCookie />
        <ViewAsUserSwitch />
        <ToastHost />
        <Analytics />
      </body>
    </html>
  )
}