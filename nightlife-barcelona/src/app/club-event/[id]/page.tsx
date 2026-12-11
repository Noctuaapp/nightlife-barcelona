import type { Metadata } from "next"
import { cache } from "react"
import { notFound } from "next/navigation"
import Header from "../../../components/layout/Header"
import BottomNav from "../../../components/layout/BottomNav"
import AdminEditButton from "../../../components/admin/AdminEditButton"
import ClubEventPageContent from "../../../components/nightlife/ClubEventPageContent"
import { EditAccessProvider } from "../../../components/admin/EditAccess"
import { supabase } from "../../../lib/supabase"
import { createSlug } from "../../../lib/slug"
import { EVENT_IMAGE_FALLBACK, eventDescription, madridDateTime, offerValidFrom, parsePriceEUR, safeJsonLd } from "../../../lib/structuredData"

type ClubEventPageProps = {
  params: Promise<{ id: string }>
}

// Noches de club (las que publica cada local desde /mi-club). Antes estaban bloqueadas en
// robots.txt y sin título propio, así que Google no podía mostrar "Viernes en X" aunque fuera
// justo lo que la gente busca. Ahora tienen título, descripción, datos estructurados de evento y
// se generan con ISR (una vez cada 6 h como mucho).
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

const getData = cache(async (rawId: string) => {
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) return null
  const { data: clubEvent } = await supabase.from("club_events").select("*").eq("id", id).maybeSingle()
  if (!clubEvent) return null
  let club: Record<string, any> | null = null
  if (clubEvent.club_id) {
    const { data } = await supabase
      .from("clubs")
      .select("id, name, slug, image, address, neighborhood, latitude, longitude, hidden, owner_user_id")
      .eq("id", clubEvent.club_id)
      .maybeSingle()
    if (data && !data.hidden) club = data
    // Si el local ya no está en la web (oculto o borrado), sus noches tampoco (11/12/2026): 404.
    if (!club) return null
  }
  return { clubEvent, club }
})

function formatDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })
}

export async function generateMetadata({ params }: ClubEventPageProps): Promise<Metadata> {
  const { id } = await params
  const data = await getData(id)
  if (!data) return { title: "Noche no encontrada | Noctua" }
  const { clubEvent, club } = data

  const clubName = club?.name || clubEvent.club_name
  const when = clubEvent.date ? `, ${formatDate(clubEvent.date)}` : ""
  const title = `${clubEvent.title}${clubName ? ` en ${clubName}` : ""}${when} | Noctua`
  const description = (
    clubEvent.description ||
    `${clubEvent.title}${clubName ? ` en ${clubName}` : ""}, Barcelona${when}. Horario, precio, entradas y cómo llegar.`
  ).slice(0, 160)
  const url = `https://www.noctuaapp.com/club-event/${clubEvent.id}`
  const image = clubEvent.image || club?.image || undefined

  // Una noche que ya pasó sigue accesible (enlaces compartidos), pero se pide no indexarla.
  const today = new Date().toISOString().slice(0, 10)
  const past = !!clubEvent.date && clubEvent.date < today

  return {
    title,
    description,
    alternates: { canonical: url },
    ...(past ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url, siteName: "Noctua", locale: "es_ES", type: "website", images: image ? [{ url: image }] : undefined },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : undefined },
  }
}

export default async function ClubEventPage({ params }: ClubEventPageProps) {
  const { id } = await params
  const data = await getData(id)
  // 404 real (antes pintaba "no encontrada" con código 200, un soft 404 para Google).
  if (!data) notFound()
  const { clubEvent, club } = data

  const { data: tickets } = await supabase
    .from("tickets")
    .select("*")
    .eq("club_event_id", clubEvent.id)
    .eq("available", true)
    .order("price", { ascending: true })

  const clubSlug = club?.slug || (clubEvent.club_name ? createSlug(clubEvent.club_name) : "")
  const clubName = club?.name || clubEvent.club_name || null

  // clubEvent.price es texto libre ("15€", "Gratis"...) — Google exige un número limpio en el
  // Offer. Antes el offer de esta página ni siquiera llevaba "price" (solo url y availability),
  // así que Google lo marcaba como campo obligatorio ausente en cualquier noche con ticket_url.
  const clubEventPrice = parsePriceEUR(clubEvent.price)

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: clubEvent.title,
    // Siempre presente (06/12/2026, aviso de Search Console): la de la noche o una frase con nombre y local.
    description: eventDescription({ title: clubEvent.title, description: clubEvent.description, club_name: clubName }),
    // Nunca vacío: Google exige al menos una imagen para el resultado enriquecido de evento.
    image: clubEvent.image || club?.image || EVENT_IMAGE_FALLBACK,
    url: `https://www.noctuaapp.com/club-event/${clubEvent.id}`,
    // Con la hora de Madrid y su huso (+01:00 / +02:00), como en /event (06/12/2026); antes sin huso.
    startDate: madridDateTime(clubEvent.date, clubEvent.start_time),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    ...(clubEvent.artist ? { performer: { "@type": "PerformingGroup", name: clubEvent.artist } } : {}),
    location: {
      "@type": "Place",
      name: clubName || "Barcelona",
      address: {
        "@type": "PostalAddress",
        streetAddress: club?.address || undefined,
        addressLocality: "Barcelona",
        addressCountry: "ES",
      },
      ...(club?.latitude && club?.longitude ? { geo: { "@type": "GeoCoordinates", latitude: club.latitude, longitude: club.longitude } } : {}),
    },
    // Antes se incluía "offers" con url+availability pero SIN price — Google lo marca como campo
    // obligatorio ausente. Ahora solo se declara el offer cuando hay un precio real que mandar;
    // si no se puede sacar un número del texto, se omite "offers" entero (mejor que uno inválido).
    ...(clubEvent.ticket_url && clubEventPrice !== null
      ? {
          offers: {
            "@type": "Offer",
            price: clubEventPrice,
            priceCurrency: "EUR",
            url: clubEvent.ticket_url,
            availability: clubEvent.sold_out ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
            validFrom: offerValidFrom(clubEvent),
          },
        }
      : {}),
  }

  return (
    <>
      <Header />
      {/* La noche es del dueño del club: puede editarla aquí igual que el admin. */}
      <EditAccessProvider ownerUserId={club?.owner_user_id}>
        <ClubEventPageContent clubEvent={clubEvent} club={club} clubName={clubName} tickets={tickets || []} clubSlug={clubSlug} />
      </EditAccessProvider>
      <AdminEditButton kind="clubEvent" id={clubEvent.id} />
      <BottomNav />
      {clubEvent.date && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />}
    </>
  )
}
