"use client"

import { useDockLift } from "../../lib/useDockLift"
import { useEffect, useState } from "react"
import Image from "../ui/SafeImage" // <Image> que nunca deja una foto rota
import { track } from "../../lib/track"
import { outboundHost } from "../../lib/outbound"
import FavoriteButton from "../favorites/FavoriteButton"
import AttendanceButton from "../gamification/AttendanceButton"
import NearbyVenuesSheet from "../nightlife/NearbyVenuesSheet"
import ClubMap from "../map/ClubMap"
import NitbusNearby from "./NitbusNearby"
import EventSessionsCalendar from "../nightlife/EventSessionsCalendar"
import ClubGallery from "./club/ClubGallery"
import ClubReviews, { googleMapsReviewsUrl } from "./club/ClubReviews"
import ReviewsBlock from "./club/ReviewsBlock"
import SocialLinks from "./club/SocialLinks"
import NearbyStrip from "./club/NearbyStrip"
import MoreEventsStrip from "./club/MoreEventsStrip"
import JoinNoctuaCard from "./JoinNoctuaCard"
import WelcomeChallenge from "./WelcomeChallenge"
import NextStepsRow from "./NextStepsRow"
import RideButtons from "./club/RideButtons"
import { cityOfClub } from "../../lib/cities"
import Stars from "./club/Stars"
import Icon from "../ui/Icon"
import { toast } from "../ui/Toast"
import { useLanguage } from "../../context/LanguageContext"
import { useClubText } from "../../lib/useClubText"
import { textItems, useTranslatedTexts } from "../../lib/useTranslatedTexts"
import { toDateLocale } from "../../lib/dateLocale"
import { FALLBACK_IMAGE } from "../../lib/fallbackImage"
import { InlineEditText, InlineEditImage, InlineEditTiers } from "../admin/InlineEdit"
import { useCanEdit } from "../admin/EditAccess"
import { safeUrl } from "../../lib/safeUrl"
import { ticketHref } from "../../lib/affiliate"
import AddToCalendar from "./AddToCalendar"
import { supabase } from "../../lib/supabase"

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

// Ficha de evento, con la misma estructura que la de club (ver ClubPageContent): arriba fecha,
// lugar y dos botones; después los datos prácticos, entradas, ubicación, fotos y reseñas.
// Se han quitado la cuenta atrás gigante, el paralaje, el foco que seguía al ratón, el color
// aleatorio por evento y el bloque "Asegura tu entrada / se agotan rápido" que salía siempre.

function dateOnly(value: string): Date {
  // "2026-11-14" se interpreta a mediodía para que ninguna zona horaria lo cambie de día.
  return new Date(value.length <= 10 ? `${value}T12:00:00` : value)
}

const isEventPast = (date: string, dateEnd?: string | null): boolean => {
  if (!date) return false
  const end = dateOnly(dateEnd || date)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  end.setHours(23, 59, 59, 0)
  return end < today
}

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-card border border-white/10 bg-surface p-6 sm:p-7 ${className}`}>{children}</div>
}

export default function EventPageContent({ event, tickets, sessions }: { event: any; tickets: any[]; sessions: any[] }) {
  // La barra de navegación flotante se coloca encima de la barra de acciones fija (lib/useDockLift.ts).
  const actionBarRef = useDockLift<HTMLDivElement>()
  const { t, locale } = useLanguage()
  const isAdmin = useCanEdit() // admin, o el dueño de esta ficha (ver admin/EditAccess)
  const ct = useClubText() // precio y música en el idioma de la web (quien edita ve el original)
  const tr = useTranslatedTexts(isAdmin || locale === "es" ? [] : textItems("events", event, ["description"]))
  // La fecha depende del día en que se mira: se calcula tras montar (HTML de servidor y navegador iguales).
  const [past, setPast] = useState(false)
  useEffect(() => setPast(isEventPast(event.date, event.date_end)), [event.date, event.date_end])
  // En curso (05/12/2026): ya ha empezado y aún dura (un festival o unas fiestas de varios días).
  const [ongoing, setOngoing] = useState(false)
  useEffect(() => {
    if (!event.date || !event.date_end || event.date_end === event.date) return setOngoing(false)
    const noon = new Date()
    noon.setHours(12, 0, 0, 0)
    setOngoing(dateOnly(event.date) < noon && !isEventPast(event.date, event.date_end))
  }, [event.date, event.date_end])
  // Cuenta atrás (05/12/2026): «Es hoy», «Mañana» o «En 6 días». Tras montar, como «terminado».
  const [daysLeft, setDaysLeft] = useState<number | null>(null)
  useEffect(() => {
    if (!event.date) return setDaysLeft(null)
    const noon = new Date()
    noon.setHours(12, 0, 0, 0)
    setDaysLeft(Math.round((dateOnly(event.date).getTime() - noon.getTime()) / 86_400_000))
  }, [event.date])
  // El local donde es (05/12/2026): si el evento está ligado a un club de Noctua, su nombre lleva a su ficha.
  const [clubHref, setClubHref] = useState<string | null>(null)
  useEffect(() => {
    if (!event.club_id) return
    let alive = true
    supabase
      .from("clubs")
      .select("slug, hidden")
      .eq("id", event.club_id)
      .maybeSingle()
      .then(({ data }) => {
        const row = data as { slug?: string | null; hidden?: boolean | null } | null
        if (alive && row?.slug && !row.hidden) setClubHref(`/clubs/${row.slug}`)
      })
    return () => {
      alive = false
    }
  }, [event.club_id])

  const firstOpenTicket = (tickets || []).find((tk) => tk.external_url)
  const ticketUrl: string | null = !past && !event.sold_out ? safeUrl(firstOpenTicket?.external_url || event.ticket_url) : null
  const displayRating: number | null = event.google_rating || null
  const reviewCount: number | null = event.google_review_count || null
  const venue = event.club_name || event.address || "Barcelona"
  const hasCoords = !!event.latitude && !!event.longitude

  const trackClick = (eventType: string, meta?: Record<string, unknown>) =>
    track(eventType, { itemType: "event", itemId: event.id, itemName: event.title, meta })

  useEffect(() => {
    trackClick("page_view")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id])

  const shareEvent = async () => {
    const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> }
    // Canal con el que se comparte: el menú de compartir del móvil o el enlace copiado (Admin › Datos › Clics).
    trackClick("share_click", { channel: typeof nav.share === "function" ? "native" : navigator.clipboard ? "copy" : "none" })
    const url = window.location.href
    if (nav.share) {
      try {
        await nav.share({ title: event.title, text: t("clubPage.shareText").replace("{name}", event.title), url })
      } catch {
        /* cancelado */
      }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url)
      toast(t("clubPage.linkCopied"))
    }
  }

  const directionsUrl = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${event.latitude},${event.longitude}`
    : event.address
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${event.address} ${event.title}`)}`
    : null

  const fmt = (d: string, long = true) =>
    cap(dateOnly(d).toLocaleDateString(toDateLocale(locale), long ? { weekday: "long", day: "numeric", month: "long", year: "numeric" } : { weekday: "short", day: "numeric", month: "short" }))
  const dateLabel = event.date ? fmt(event.date) : t("eventPage.dateTbc")
  const dateEndLabel = event.date_end && event.date_end !== event.date ? fmt(event.date_end) : null
  const fullDateLabel = dateEndLabel ? `${dateLabel} – ${dateEndLabel}` : dateLabel

  // Talón de la entrada: el día en grande. Varios días: el primero y «al 8 dic» debajo; si ya ha empezado, «Hasta» y el último.
  const shortMonth = (d: Date) => d.toLocaleDateString(toDateLocale(locale), { month: "short" }).replace(".", "")
  const shortWeekday = (d: Date) => cap(d.toLocaleDateString(toDateLocale(locale), { weekday: "short" }).replace(".", ""))
  const stub = (() => {
    if (!event.date) return null
    const start = dateOnly(event.date)
    const end = event.date_end && event.date_end !== event.date ? dateOnly(event.date_end) : null
    if (ongoing && end) return { top: t("eventsExplorer.until"), day: end.getDate(), month: shortMonth(end), bottom: null as string | null }
    return {
      top: shortWeekday(start),
      day: start.getDate(),
      month: shortMonth(start),
      bottom: end ? t("eventsExplorer.toShort").replace("{d}", `${end.getDate()} ${shortMonth(end)}`) : null,
    }
  })()

  const priceTiers: { label: string; price: string }[] = Array.isArray(event.price_tiers) ? event.price_tiers : []
  const galleryImages: string[] = (Array.isArray(event.gallery) ? event.gallery : []).filter(
    (src: unknown): src is string => typeof src === "string" && src.length > 0
  )
  const allImages = Array.from(new Set([event.image, ...galleryImages].filter(Boolean))) as string[]

  const secondaryBtn =
    "act flex items-center justify-center gap-2 rounded-ctl px-5 py-3.5 text-sm font-semibold"
  const primaryBtn =
    "act act-primary flex items-center justify-center gap-2 rounded-ctl px-6 py-3.5 text-sm font-semibold"
  // Botones de acción: principal blanca y secundarios con el icono en el color de su función (04/11/2026, ver .act en globals.css).
  const ticketsTone = "act-tickets"
  const routeTone = "act-route"

  return (
    <main className="ficha relative min-h-screen bg-night pb-40 text-ink lg:pb-16">
      {/* PORTADA (28/11/2026): todas las fotos en grande arriba (ClubGallery «hero») y el título debajo, sobre fondo limpio,
          igual que en la ficha de club. Antes: foto pequeña con fondo desenfocado y la galería aparte más abajo. */}
      <section className="relative">
        <div className="relative">
          <ClubGallery
            hero
            posterFit
            images={allImages}
            fallback={FALLBACK_IMAGE}
            name={event.title}
            edit={{ table: "events", id: event.id, bucket: "event-photos", gallery: Array.isArray(event.gallery) ? event.gallery : [] }}
          />
          <InlineEditImage table="events" id={event.id} field="image" bucket="event-images" label="Cambiar foto" />
        </div>

        <div className="relative px-4 pt-5 sm:px-6 sm:pt-6">
          <div className="mx-auto max-w-6xl">
            {(past || ongoing || event.featured || event.sold_out || event.vip_tables || (daysLeft !== null && daysLeft >= 0 && daysLeft <= 30)) && (
              <div className="mb-3 flex flex-wrap gap-2">
                {!past && !ongoing && daysLeft !== null && daysLeft >= 0 && daysLeft <= 30 && (
                  <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${daysLeft === 0 ? "bg-open text-[#062b1e]" : "bg-white text-[#0a0910]"}`}>
                    <Icon name="clock" className="h-3.5 w-3.5" />
                    {daysLeft === 0 ? t("event.countdownToday") : daysLeft === 1 ? t("event.countdownTomorrow") : t("event.countdownDays").replace("{n}", String(daysLeft))}
                  </span>
                )}
                {ongoing && (
                  <span className="flex items-center gap-1.5 rounded-full bg-open px-3 py-1.5 text-xs font-bold text-[#062b1e]">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#062b1e]" />
                    {t("event.ongoingUntil").replace("{d}", fmt(event.date_end, false))}
                  </span>
                )}
                {past && (
                  <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-zinc-300">{t("event.finished")}</span>
                )}
                {event.featured && !past && (
                  <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-ink">
                    <Icon name="star" className="h-3.5 w-3.5 text-warn" /> {t("event.featured")}
                  </span>
                )}
                {event.sold_out && (
                  <span className="flex items-center gap-1.5 rounded-full border border-red-400/30 bg-red-400/15 px-3 py-1.5 text-xs font-semibold text-red-200">
                    <Icon name="ban" className="h-3.5 w-3.5" /> {t("event.soldOut")}
                  </span>
                )}
                {event.vip_tables && !past && (
                  <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-ink">
                    <Icon name="sofa" className="h-3.5 w-3.5 text-brand-soft" /> {t("event.vipTable")}
                  </span>
                )}
              </div>
            )}

            <p className="text-sm font-semibold text-brand-soft empty:hidden">
              <InlineEditText table="events" id={event.id} field="music" value={event.music} emptyLabel="añadir estilo musical" />
            </p>
            <h1 className="font-display mt-1 break-words text-[2.2rem] leading-[1.04] text-ink sm:text-6xl md:text-7xl">
              <InlineEditText table="events" id={event.id} field="title" value={event.title} />
            </h1>

            {displayRating && (
              <p className="mt-3 flex items-center gap-1.5 text-sm text-zinc-300">
                <Stars rating={displayRating} />
                <span className="font-semibold text-ink">{Number(displayRating).toFixed(1)}</span>
                {reviewCount ? <span className="text-zinc-400">({reviewCount.toLocaleString("es-ES")})</span> : null}
              </p>
            )}

            {/* LA ENTRADA (05/12/2026): fecha, hora, sitio y precio en una sola tarjeta con forma de entrada (como el «Pase de esta
                noche» de los clubs), en vez de una línea con iconos y otra rejilla más abajo que repetía lo mismo. */}
            <div className="relative mt-5 flex max-w-3xl overflow-hidden rounded-card border border-white/10 bg-surface">
              {stub && (
                <>
                  <div className="flex w-[88px] shrink-0 flex-col items-center justify-center bg-white px-2 py-4 text-center text-[#0a0910] sm:w-[112px]">
                    <span className="text-xs font-bold text-zinc-500">{stub.top}</span>
                    <span className="font-display mt-1 text-[2.6rem] leading-none sm:text-5xl">{stub.day}</span>
                    <span className="mt-1 text-sm font-bold">{stub.month}</span>
                    {stub.bottom && <span className="mt-1 text-[11px] font-semibold leading-tight text-zinc-500">{stub.bottom}</span>}
                  </div>
                  <div aria-hidden="true" className="relative w-0 border-l-2 border-dashed border-white/15">
                    <span className="absolute -left-[9px] -top-[9px] h-4 w-4 rounded-full bg-night" />
                    <span className="absolute -bottom-[9px] -left-[9px] h-4 w-4 rounded-full bg-night" />
                  </div>
                </>
              )}
              <dl className="grid min-w-0 flex-1 grid-cols-1 content-center gap-x-6 gap-y-3 p-4 sm:grid-cols-2 sm:p-5">
                {!stub && (
                  <div className="min-w-0">
                    <dt className="text-xs text-zinc-400">{t("event.date")}</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink">{fullDateLabel}</dd>
                  </div>
                )}
                {event.start_time && (
                  <div className="min-w-0">
                    <dt className="text-xs text-zinc-400">{t("event.time")}</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink">
                      {event.start_time}
                      {event.end_time ? ` – ${event.end_time}` : ""}
                    </dd>
                  </div>
                )}
                <div className="min-w-0">
                  <dt className="text-xs text-zinc-400">{t("event.venue")}</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-ink">
                    {clubHref ? (
                      <a href={clubHref} className="underline decoration-white/25 underline-offset-4 transition hover:decoration-white">
                        {venue}
                      </a>
                    ) : (
                      venue
                    )}
                  </dd>
                  {event.address && event.address !== venue && <dd className="mt-0.5 truncate text-xs text-zinc-400">{event.address}</dd>}
                </div>
                {(event.price || isAdmin) && priceTiers.length === 0 && (
                  <div className="min-w-0">
                    <dt className="text-xs text-zinc-400">{t("event.price")}</dt>
                    <dd className="mt-0.5 break-words text-sm font-semibold text-ink">
                      <InlineEditText table="events" id={event.id} field="price" value={isAdmin ? event.price : ct.price(event.price)} emptyLabel="precio" />
                    </dd>
                  </div>
                )}
                {priceTiers.length > 0 && (
                  <div className="min-w-0">
                    <dt className="text-xs text-zinc-400">{t("event.price")}</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink">{priceTiers.map((p) => `${p.label} ${p.price}`).join(" · ")}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              {ticketUrl ? (
                <a href={ticketHref(ticketUrl)} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("tickets_click", { host: outboundHost(ticketUrl) })} className={`${primaryBtn} ${ticketsTone}`}>
                  <Icon name="ticket" className="h-4 w-4" /> {t("clubPage.tickets")}
                </a>
              ) : directionsUrl ? (
                <a href={directionsUrl} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("directions_click")} className={`${primaryBtn} ${routeTone}`}>
                  <Icon name="map" className="h-4 w-4" /> {t("clubPage.directions")}
                </a>
              ) : null}
              {ticketUrl && directionsUrl && (
                <a href={directionsUrl} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("directions_click")} className={`${secondaryBtn} ${routeTone}`}>
                  <Icon name="map" className="h-4 w-4" /> {t("clubPage.directions")}
                </a>
              )}
              {!past && (
                <AddToCalendar
                  event={{ id: event.id, title: event.title, date: event.date, date_end: event.date_end, start_time: event.start_time, end_time: event.end_time, venue: event.club_name, address: event.address }}
                  onPick={(target) => trackClick("calendar_click", { target })}
                />
              )}
              <button onClick={shareEvent} className={`${secondaryBtn} act-share px-4`} aria-label={t("clubPage.share")}>
                <Icon name="share" className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* FOTOS (28/11/2026): sección propia con las fotos en grande; la portada va arriba. */}
      <div className="mx-auto mt-8 max-w-6xl px-4 sm:px-6">
        <ClubGallery strip images={allImages} coverAbove name={event.title} />
      </div>

      {/* REGISTRO: solo lo ve quien no tiene sesión (ver JoinNoctuaCard). En su mismo hueco, quien
          acaba de crear la cuenta ve el primer reto (ver WelcomeChallenge). */}
      <JoinNoctuaCard kind="event" itemId={event.id} name={event.title} />
      <WelcomeChallenge />

      {/* SIGUE LA NOCHE: WhatsApp al grupo, más del estilo, plan y eventos (ver NextStepsRow) */}
      <NextStepsRow kind="event" itemId={event.id} name={event.title} music={event.music} />

      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="order-last min-w-0 space-y-6 lg:order-none lg:col-span-2">
            {(event.description || event.artist || isAdmin) && (
              <Panel>
                <h2 className="mb-4 text-lg font-semibold text-ink">{t("event.about")}</h2>
                <p className="text-base leading-relaxed text-zinc-200 empty:hidden">
                  <InlineEditText table="events" id={event.id} field="description" value={isAdmin ? event.description : tr.description ?? event.description} multiline emptyLabel="añadir descripción" />
                </p>
                {event.artist && (
                  <div className="mt-5 flex items-center gap-3 rounded-ctl border border-white/10 p-4">
                    <Icon name="headphones" className="h-5 w-5 shrink-0 text-brand-soft" />
                    <div>
                      <p className="text-xs text-zinc-400">{t("event.artist")}</p>
                      <p className="text-sm font-semibold text-ink">{event.artist}</p>
                    </div>
                  </div>
                )}
              </Panel>
            )}

            {(sessions.length > 0 || isAdmin) && (
              <Panel>
                <EventSessionsCalendar sessions={sessions} eventName={event.title} eventId={event.id} />
              </Panel>
            )}

            {(hasCoords || event.address) && (
              <Panel>
                <h2 className="mb-4 text-lg font-semibold text-ink">{t("clubPage.getThereBack")}</h2>
                {hasCoords && (
                  <div className="overflow-hidden rounded-ctl">
                    <ClubMap latitude={event.latitude} longitude={event.longitude} name={event.title} />
                  </div>
                )}
                {hasCoords && (
                  <div className="mt-5">
                    <NitbusNearby lat={Number(event.latitude)} lng={Number(event.longitude)} />
                  </div>
                )}
                {directionsUrl && (
                  <a href={directionsUrl} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("directions_click")} className={`${primaryBtn} ${routeTone} mt-4 w-full`}>
                    <Icon name="map" className="h-4 w-4" /> {t("clubPage.openRoute")}
                  </a>
                )}
                <div className="mt-5">
                  <p className="mb-2 text-sm font-semibold text-ink">{t("clubPage.taxi")}</p>
                  <RideButtons
                    name={event.title}
                    address={event.address}
                    lat={hasCoords ? Number(event.latitude) : null}
                    lng={hasCoords ? Number(event.longitude) : null}
                    city={cityOfClub({ latitude: event.latitude, longitude: event.longitude })}
                    onRideClick={(provider) => trackClick("ride_click", { provider, source: "event_page" })}
                    onTaxiCall={() => trackClick("phone_click", { category: "taxi", source: "event_page" })}
                  />
                </div>
              </Panel>
            )}
          </div>

          <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-card border border-white/10 bg-surface p-5">
              <dl className="space-y-2.5 border-b border-white/10 pb-4 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-zinc-400">{t("event.date")}</dt>
                  <dd className="text-right font-semibold text-ink">{fullDateLabel}</dd>
                </div>
                {event.start_time && (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-zinc-400">{t("event.time")}</dt>
                    <dd className="font-semibold text-ink">
                      {event.start_time}
                      {event.end_time ? ` – ${event.end_time}` : ""}
                    </dd>
                  </div>
                )}
                {priceTiers.length === 0 && (event.price || isAdmin) && (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-zinc-400">{t("event.price")}</dt>
                    <dd className="font-semibold text-ink">
                      <InlineEditText table="events" id={event.id} field="price" value={isAdmin ? event.price : ct.price(event.price)} emptyLabel="precio" className="text-right" />
                    </dd>
                  </div>
                )}
                {(priceTiers.length > 0 || isAdmin) && <InlineEditTiers table="events" id={event.id} value={event.price_tiers} />}
              </dl>

              <div className="mt-4 space-y-3">
                {tickets && tickets.length > 0
                  ? tickets.map((ticket) => (
                      <div key={ticket.id} className="rounded-ctl border border-white/10 p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">{ticket.name}</p>
                            {ticket.description && <p className="mt-1 text-xs text-zinc-400">{ticket.description}</p>}
                          </div>
                          {ticket.price ? <p className="shrink-0 text-sm font-semibold text-ink">{`${ticket.price} ${ticket.currency || "EUR"}`}</p> : null}
                        </div>
                        {ticket.external_url && !event.sold_out && !past && (
                          <a
                            href={ticketHref(ticket.external_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => trackClick("tickets_click", { host: outboundHost(safeUrl(ticket.external_url)) })}
                            className={`${primaryBtn} ${ticketsTone} mt-3 w-full py-3`}
                          >
                            <Icon name="ticket" className="h-4 w-4" /> {t("event.buy")}
                          </a>
                        )}
                      </div>
                    ))
                  : ticketUrl && (
                      <a href={ticketHref(ticketUrl)} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("tickets_click", { host: outboundHost(ticketUrl) })} className={`${primaryBtn} ${ticketsTone} hidden w-full lg:flex`}>
                        <Icon name="ticket" className="h-4 w-4" /> {t("clubPage.tickets")}
                      </a>
                    )}
                {event.sold_out && (
                  <p className="flex items-center justify-center gap-2 rounded-ctl border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm font-semibold text-red-200">
                    <Icon name="ban" className="h-4 w-4" /> {t("event.soldOut")}
                  </p>
                )}

                <FavoriteButton itemType="event" itemId={event.id} />
                <SocialLinks
                  table="events"
                  id={event.id}
                  instagram={event.instagram || event.instagram_url}
                  tiktok={event.tiktok}
                  website={event.website}
                  showWebsite
                  onClick={(k) => trackClick(k)}
                />
                {!past && <AttendanceButton itemType="event" itemId={event.id} />}
                {!past && hasCoords && (
                  <NearbyVenuesSheet venueType="event" venueId={event.id} name={event.title} latitude={event.latitude} longitude={event.longitude} />
                )}

                <a
                  href={"/contact?type=report_issue&subject=" + encodeURIComponent(`${t("event.reportSubjectPrefix")} ${event.title}`)}
                  className="flex items-center justify-center gap-2 pt-1 text-xs font-semibold text-zinc-400 transition hover:text-ink"
                >
                  <Icon name="flag" className="h-3.5 w-3.5" /> {t("clubPage.report")}
                </a>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* Para que quien llega desde Google siga dentro de Noctua (27/10/2026): otros eventos que
          vienen y locales cerca de este. */}
      <MoreEventsStrip eventId={event.id} eventName={event.title} />
      {hasCoords && (
        <NearbyStrip
          club={{ id: -1, name: event.title, latitude: event.latitude, longitude: event.longitude, music: event.music }}
          openNow={null}
          onPick={(to) => trackClick("nearby_click", { to })}
        />
      )}

      <div className="mt-16" aria-hidden="true" />

      {/* Opiniones (25/10/2026): las de Noctua y debajo las de Google, en un solo bloque. */}
      <section id="opiniones" className="mx-auto mb-16 max-w-6xl px-4 sm:px-6">
        <div className="rounded-card border border-white/10 bg-surface p-6 sm:p-7">
          <ReviewsBlock
            venueType="event"
            venueId={event.id}
            google={
              <ClubReviews
                clubId={event.id}
                rating={displayRating}
                count={reviewCount}
                table="event_reviews"
                column="event_id"
                embedded
                mapsUrl={event.google_place_id ? googleMapsReviewsUrl(event.title, event.location || event.address, event.google_place_id) : null}
              />
            }
          />
        </div>
      </section>

      <div ref={actionBarRef} className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-night/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-md items-center gap-2">
          {ticketUrl ? (
            <a href={ticketHref(ticketUrl)} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("tickets_click", { host: outboundHost(ticketUrl) })} className={`${primaryBtn} ${ticketsTone} flex-1 py-3`}>
              <Icon name="ticket" className="h-4 w-4" /> {t("clubPage.tickets")}
            </a>
          ) : directionsUrl ? (
            <a href={directionsUrl} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("directions_click")} className={`${primaryBtn} ${routeTone} flex-1 py-3`}>
              <Icon name="map" className="h-4 w-4" /> {t("clubPage.directions")}
            </a>
          ) : null}
          {ticketUrl && directionsUrl && (
            <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="act act-solo act-route flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl" aria-label={t("clubPage.directions")}>
              <Icon name="map" className="h-4 w-4" />
            </a>
          )}
          <button onClick={shareEvent} className="act act-solo act-share flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl" aria-label={t("clubPage.share")}>
            <Icon name="share" className="h-4 w-4" />
          </button>
        </div>
      </div>
    </main>
  )
}
