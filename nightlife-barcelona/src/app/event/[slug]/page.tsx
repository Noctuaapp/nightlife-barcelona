import type { Metadata } from "next"
import { cache } from "react"
import { notFound, permanentRedirect } from "next/navigation"
import Header from "../../../components/layout/Header"
import BottomNav from "../../../components/layout/BottomNav"
import AdminEditButton from "../../../components/admin/AdminEditButton"
import EventPageContent from "../../../components/nightlife/EventPageContent"
import { EditAccessProvider } from "../../../components/admin/EditAccess"
import { supabase } from "../../../lib/supabase"
import { findBySlug } from "../../../lib/slugLookup"
import { EVENT_IMAGE_FALLBACK, eventDescription, offerValidFrom, eventEndDateTime, eventEndedDaysAgo, madridDateTime, parsePriceEUR, safeJsonLd } from "../../../lib/structuredData"

// ISR: la ficha se genera la primera vez que alguien la pide y se sirve ya hecha durante 6 h
// (antes se generaba de cero en cada visita, consultando la base de datos cada vez).
// 05/11/2026: antes 300 s. Vercel avisó de que las «ISR Writes» del plan gratuito (200.000 al mes) estaban al
// 100 %: cada vez que una página caducada recibe una visita (también las de buscadores y robots) se regenera y
// cuenta como una escritura, y con cientos de fichas a 5 min salían decenas de miles al día. Subido a 6 h. Los
// cambios del admin y de «mi club» se ven al momento igualmente: guardan con touchCache (lib/touchCache.ts), que
// refresca esa página en concreto.
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400
export async function generateStaticParams() {
  return []
}

type EventPageProps = {
  params: Promise<{ slug: string }>
}

// Igual que en /clubs/[slug]: título propio por evento y búsqueda ligera por slug (ver
// src/lib/slugLookup.ts). cache() evita repetir la búsqueda en la misma petición.
const getEvent = cache(async (slug: string) => findBySlug("event", slug))

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const { slug } = await params
  const match = await getEvent(slug)

  if (!match) {
    return { title: "Evento no encontrado | Noctua" }
  }
  const event = match.row

  const venue = event.club_name ? ` en ${event.club_name}` : ""
  const title = `${event.title}${venue} | Noctua`
  const description = (
    event.description ||
    `${event.title}${venue ? ` en ${event.club_name}` : ""}, Barcelona. Fecha, horario, precio de entrada y cómo conseguir tickets en Noctua.`
  ).slice(0, 160)
  const url = `https://www.noctuaapp.com/event/${match.canonicalSlug}`

  return {
    title,
    description,
    // Eventos acabados hace más de 3 días (05/12/2026): la ficha sigue abierta, pero se pide a Google que no la enseñe
    // (como las noches de club pasadas). Así en Google solo salen eventos que aún se pueden ir a ver.
    ...(eventEndedDaysAgo(event, 3) ? { robots: { index: false, follow: true } } : {}),
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: "Noctua",
      locale: "es_ES",
      type: "website",
      images: event.image ? [{ url: event.image }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: event.image ? [event.image] : undefined,
    },
  }
}

export default async function EventPage({ params }: EventPageProps) {
  const { slug } = await params
  const match = await getEvent(slug)

  // 404 real en vez de una página "no encontrado" con código 200 (soft 404 para Google).
  if (!match) notFound()
  if (!match.exact) permanentRedirect(`/event/${match.canonicalSlug}`)
  const event = match.row

  const [{ data: tickets }, { data: sessions }] = await Promise.all([
    supabase.from("tickets").select("*").eq("event_id", event.id).eq("available", true).order("price", { ascending: true }),
    supabase.from("event_sessions").select("*").eq("event_id", event.id).order("date", { ascending: true }),
  ])

  // event.price es texto libre que escribe el admin ("15€", "Gratis", "10-15€"...) — Google
  // exige un número limpio en el Offer, así que se pasa por parsePriceEUR() (ver lib/structuredData).
  // Si no se puede sacar un número, se omite "offers" entero en vez de mandar uno inválido.
  const eventPrice = parsePriceEUR(event.price)

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    // Siempre presente (06/12/2026, aviso de Search Console): la del evento o una frase con nombre y sitio.
    description: eventDescription(event),
    // Nunca vacío: Google exige al menos una imagen para el resultado enriquecido de evento.
    image: event.image || EVENT_IMAGE_FALLBACK,
    url: `https://www.noctuaapp.com/event/${match.canonicalSlug}`,
    // Con hora de Madrid cuando la hay (05/12/2026); antes solo el día.
    startDate: madridDateTime(event.date, event.start_time),
    endDate: eventEndDateTime(event),
    ...(event.artist ? { performer: { "@type": "PerformingGroup", name: event.artist } } : {}),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    // Antes un evento agotado se declaraba "EventCancelled" (cancelado) — Google lo mostraba como
    // cancelado. Agotado se indica en la oferta (availability), no en el estado del evento.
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
      ...(event.latitude && event.longitude
        ? { geo: { "@type": "GeoCoordinates", latitude: event.latitude, longitude: event.longitude } }
        : {}),
    },
    ...(eventPrice !== null
      ? {
          offers: {
            "@type": "Offer",
            price: eventPrice,
            priceCurrency: "EUR",
            url: event.ticket_url || `https://www.noctuaapp.com/event/${match.canonicalSlug}`,
            availability: event.sold_out ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
            validFrom: offerValidFrom(event),
          },
        }
      : {}),
  }

  return (
    <>
      <Header />
      <EditAccessProvider ownerUserId={event.owner_user_id}>
        <EventPageContent event={event} tickets={tickets || []} sessions={sessions || []} />
      </EditAccessProvider>
      <AdminEditButton kind="event" id={event.id} />
      <BottomNav />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
    </>
  )
}
