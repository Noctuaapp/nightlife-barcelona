import type { Metadata } from "next"
import Header from "../../components/layout/Header"
import BottomNav from "../../components/layout/BottomNav"
import EventsExplorer from "../../components/nightlife/EventsExplorer"
import EventsComingSoon from "../../components/nightlife/EventsComingSoon"
import MananeoSection from "../../components/nightlife/MananeoSection"
import { fetchCityEvents } from "../../lib/cityEvents"
import { EVENT_IMAGE_FALLBACK, eventDescription, eventEndDateTime, eventEndedDaysAgo, madridDateTime, offerValidFrom, parsePriceEUR, safeJsonLd } from "../../lib/structuredData"
import { createSlug } from "../../lib/slug"
import { EVENTS_HIDDEN } from "../../lib/featureFlags"

// 05/11/2026: antes 3600 s. Subido a 6 h para gastar menos «ISR Writes» de Vercel (ver src/app/clubs/[slug]/page.tsx).
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400

export const metadata: Metadata = {
  // Con Eventos cerrado (lib/featureFlags.ts) esta dirección solo enseña el aviso «Próximamente»: no se indexa.
  ...(EVENTS_HIDDEN ? { robots: { index: false, follow: true } } : {}),
  title: "Eventos y fiestas en Barcelona | Noctua",
  description:
    "Los próximos eventos, festivales y fiestas en Barcelona: fecha, horario, precio y ubicación. Filtra por barrio, festival y entrada gratuita.",
  alternates: { canonical: "https://www.noctuaapp.com/events" },
  openGraph: {
    title: "Eventos y fiestas en Barcelona | Noctua",
    description: "Los próximos eventos, festivales y fiestas en Barcelona: fecha, horario, precio y ubicación.",
    url: "https://www.noctuaapp.com/events",
    siteName: "Noctua",
    locale: "es_ES",
    type: "website",
    // Imagen para compartir (26/11/2026): sin ella, WhatsApp solo enseñaba el enlace.
    images: [{ url: "https://www.noctuaapp.com/og/barcelona.jpg", width: 1200, height: 630, alt: "Vida nocturna de Barcelona — Noctua" }],
  },
  twitter: { card: "summary_large_image", images: ["https://www.noctuaapp.com/og/barcelona.jpg"] },
}

export default async function EventsPage() {
  // Eventos cerrado (lib/featureFlags.ts): los visitantes ven el aviso «Próximamente». La agenda ni se pide
  // aquí; solo la carga el admin, ya con su sesión, dentro de EventsComingSoon.
  if (EVENTS_HIDDEN) {
    return (
      <>
        <Header />
        <EventsComingSoon />
        <BottomNav />
      </>
    )
  }

  // Solo los eventos de Barcelona: los de Madrid tienen su propia página (/madrid/events, lib/cityEvents.ts).
  const events = await fetchCityEvents("barcelona")

  // Datos estructurados de la lista (30/10/2026). Antes cada evento mandaba el precio tal cual lo
  // escribe el admin ("15€", "Gratis"), sin foto cuando el evento no tenía y hasta sin fecha:
  // Search Console lo marcaba como valor no válido / campo obligatorio ausente. Ahora el precio
  // pasa por parsePriceEUR (número limpio o se omite la oferta), "image" nunca falta, solo entran
  // eventos con fecha (startDate es obligatorio) y cada elemento lleva la dirección de su página.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: (events || [])
      // 05/12/2026: sin los ya acabados (Google no quiere eventos pasados en la lista).
      .filter((event) => !!event.date && !!event.title && !eventEndedDaysAgo(event, 0))
      .slice(0, 30)
      .map((event, index) => {
        const price = parsePriceEUR(event.price)
        return {
          "@type": "ListItem",
          position: index + 1,
          item: {
            "@type": "Event",
            name: event.title,
            description: eventDescription(event),
            url: `https://www.noctuaapp.com/event/${event.slug || createSlug(event.title)}`,
            image: event.image || EVENT_IMAGE_FALLBACK,
            startDate: madridDateTime(event.date, event.start_time),
            endDate: eventEndDateTime(event),
            eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
            eventStatus: "https://schema.org/EventScheduled",
            location: {
              "@type": "Place",
              name: event.club_name || "Barcelona",
              address: {
                "@type": "PostalAddress",
                streetAddress: event.address || undefined,
                addressLocality: "Barcelona",
                addressCountry: "ES",
              },
            },
            ...(price !== null
              ? {
                  offers: {
                    "@type": "Offer",
                    price,
                    priceCurrency: "EUR",
                    url: event.ticket_url || `https://www.noctuaapp.com/event/${event.slug || createSlug(event.title)}`,
                    availability: event.sold_out ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
                    validFrom: offerValidFrom(event),
                  },
                }
              : {}),
          },
        }
      }),
  }

  return (
    <>
      <Header />
      <EventsExplorer initialEvents={events} />
      {/* Mañaneo (afterhours): oculto para los visitantes mientras MANANEO_HIDDEN sea true (lib/featureFlags.ts). */}
      <MananeoSection />
      <BottomNav />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
    </>
  )
}