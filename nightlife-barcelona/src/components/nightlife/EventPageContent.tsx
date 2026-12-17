"use client"

import { useDockLift } from "../../lib/useDockLift"
import { useEffect, useState } from "react"
import Image from "../ui/SafeImage" // <Image> que nunca deja una foto rota
import ArrowIcon from "../ui/ArrowIcon"
import { track } from "../../lib/track"
import { outboundHost } from "../../lib/outbound"
import FavoriteButton from "../favorites/FavoriteButton"
import NearbyVenuesSheet from "../nightlife/NearbyVenuesSheet"
import ClubMap from "../map/ClubMap"
import ClubTransport from "./club/ClubTransport"
import { shortPrice } from "../../lib/clubDisplay"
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
import CineSection from "./cine/CineSection"
import { CineBar, CineEventPass, CineHero, type CineAction, type CineTier } from "./cine/CineEvent"
import { usePassOnScreen } from "./cine/usePassOnScreen"
import { cineFont } from "./cine/cineFont"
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
import { directionsUrl as buildDirectionsUrl } from "../../lib/directions"

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

// Ficha de evento. 11/12/2026: diseño «cine» (aprobado por Jordi), como la ficha de local: el cartel a todo el ancho con el
// título encima, el pase con la fecha, las entradas y los botones (columna fija en el ordenador) y secciones seguidas. Cada bloque
// sale solo si el evento tiene ese dato.
// Antes: ficha de evento, con la misma estructura que la de club (ver ClubPageContent): arriba fecha,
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
  // 17/12/2026 («el enlace al club es poco visual»): también su foto y su barrio, para enseñarlo como una tarjeta del local.
  const [venueClub, setVenueClub] = useState<{ href: string; name: string; image: string | null; area: string | null } | null>(null)
  const clubHref = venueClub?.href || null
  useEffect(() => {
    if (!event.club_id) return
    let alive = true
    supabase
      .from("clubs")
      .select("slug, hidden, name, image, neighborhood")
      .eq("id", event.club_id)
      .maybeSingle()
      .then(({ data }) => {
        const row = data as { slug?: string | null; hidden?: boolean | null; name?: string | null; image?: string | null; neighborhood?: string | null } | null
        if (alive && row?.slug && !row.hidden)
          setVenueClub({ href: `/clubs/${row.slug}`, name: row.name || "", image: row.image || null, area: row.neighborhood || null })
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

  // A la dirección del evento, no al punto guardado (lib/directions.ts).
  const directionsUrl = buildDirectionsUrl({ address: event.address, name: event.title, latitude: event.latitude, longitude: event.longitude }, { cityUnknown: true })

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


  // ================= Ficha «cine» (11/12/2026) =================
  const { ref: passRef, onScreen: passOnScreen } = usePassOnScreen()
  const money = (price: unknown, currency?: string | null) => {
    const n = Number(price)
    if (!Number.isFinite(n)) return String(price)
    return !currency || currency.toUpperCase() === "EUR" ? `${n.toLocaleString(toDateLocale(locale), { maximumFractionDigits: 2 })} €` : `${n} ${currency}`
  }
  const buyTrack = (url: string | null | undefined) => () => trackClick("tickets_click", { host: outboundHost(safeUrl(url || "")) })
  // Las entradas: las del evento (con su enlace de compra); si no hay, los precios por tramos; si no, el precio a secas.
  const tiers: CineTier[] =
    tickets && tickets.length > 0
      ? tickets.map((tk: any) => ({
          key: `t${tk.id}`,
          name: tk.name,
          detail: tk.description || null,
          price: tk.price ? money(tk.price, tk.currency) : null,
          href: tk.external_url && !past && !event.sold_out ? ticketHref(tk.external_url) || null : null,
          soldOut: !!event.sold_out,
          onClick: buyTrack(tk.external_url),
        }))
      : priceTiers.length > 0
        ? priceTiers.map((p, i) => ({ key: `p${i}`, name: p.label, price: p.price, soldOut: !!event.sold_out }))
        : event.price && !isAdmin
          ? [{ key: "price", name: t("tonightPass.entry"), price: ct.price(event.price), soldOut: !!event.sold_out }]
          : []
  const routeAction: CineAction | null = directionsUrl
    ? { key: "route", href: directionsUrl, label: t("clubPage.directions"), icon: "navigate", external: true, onClick: () => trackClick("directions_click") }
    : null
  const buyAction = (tier: CineTier | null): CineAction | null => {
    if (tier?.href) return { key: "tickets", href: tier.href, label: t("clubEvent.buyTicket"), icon: "ticket", external: true, onClick: tier.onClick }
    if (ticketUrl) return { key: "tickets", href: ticketHref(ticketUrl) || ticketUrl, label: t("clubEvent.buyTicket"), icon: "ticket", external: true, onClick: buyTrack(ticketUrl) }
    return null
  }
  const [picked, setPicked] = useState<CineTier | null>(null)
  const firstBuyable = tiers.find((x) => x.href && !x.soldOut) ?? null
  const barTier = picked ?? firstBuyable
  const barAction = buyAction(barTier) || routeAction

  const shortDate = event.date ? fmt(event.date, false) : null
  const timeLabel = event.start_time ? `${String(event.start_time).slice(0, 5)}${event.end_time ? ` → ${String(event.end_time).slice(0, 5)}` : ""}` : null
  const minAge = event.age_min || event.min_age || null
  const status: { tone: "live" | "soon" | "off"; text: string } | null = past
    ? { tone: "off", text: t("event.finished") }
    : ongoing && event.date_end
      ? { tone: "live", text: t("event.ongoingUntil").replace("{d}", fmt(event.date_end, false)) }
      : daysLeft === 0
        ? { tone: "live", text: t("event.countdownToday") }
        : daysLeft === 1
          ? { tone: "soon", text: t("event.countdownTomorrow") }
          : daysLeft !== null && daysLeft > 1 && daysLeft <= 30
            ? { tone: "soon", text: t("event.countdownDays").replace("{n}", String(daysLeft)) }
            : null
  const planFacts = [
    event.artist && { key: "artist", label: t("event.artist"), value: event.artist },
    event.music && { key: "music", label: t("club.music"), value: isAdmin ? event.music : ct.music(event.music) },
    minAge && { key: "age", label: t("cine.age"), value: `+${minAge}` },
    event.vip_tables && !past && { key: "vip", label: t("event.vipTable"), value: t("cine.yes") },
  ].filter(Boolean) as { key: string; label: string; value: string }[]
  const hasSocial = !!(event.instagram || event.instagram_url || event.tiktok || event.website)

  return (
    <main className={`ficha cine ${cineFont.variable} relative min-h-screen pb-[calc(13.5rem+env(safe-area-inset-bottom))] text-ink lg:pb-16`}>
      {/* Hueco abajo en el móvil (14/12/2026): la barra fija de entrada/cómo llegar y el menú de abajo, juntos, tapaban lo último de
          la página («Más música latina», «Planifica tu noche»). */}
      <CineHero
        backdrop={<ClubGallery backdrop posterFit images={allImages} fallback={FALLBACK_IMAGE} name={event.title} />}
        status={status}
        line={
          <>
            {(event.music || isAdmin) && (
              <>
                <InlineEditText table="events" id={event.id} field="music" value={isAdmin ? event.music : ct.music(event.music)} emptyLabel="añadir estilo musical" />
                {" · "}
              </>
            )}
            {fullDateLabel}
          </>
        }
        title={<InlineEditText table="events" id={event.id} field="title" value={event.title} />}
        titleText={String(event.title || "")}
        meta={
          <>
            <span className="flex min-w-0 items-center gap-1.5 font-bold">
              <Icon name="pin" className="h-[15px] w-[15px] shrink-0 text-[#f5a54a]" />
              {clubHref ? (
                // Con ficha en Noctua (17/12/2026): un botón que se ve que se puede tocar, no un subrayado.
                <a
                  href={clubHref}
                  className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[#f5a54a]/35 bg-[#f5a54a]/10 py-1 pl-2.5 pr-2 text-[#f6f4fa] transition hover:border-[#f5a54a]/70 hover:bg-[#f5a54a]/20"
                >
                  <span className="truncate">{venue}</span>
                  <ArrowIcon className="h-3.5 w-3.5 shrink-0 text-[#f5a54a]" />
                </a>
              ) : (
                <span className="truncate">{venue}</span>
              )}
            </span>
            {minAge ? <span>+{minAge}</span> : null}
            {event.sold_out && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/25 px-2.5 py-1 text-xs font-bold text-red-100">
                <Icon name="ban" className="h-3.5 w-3.5" /> {t("event.soldOut")}
              </span>
            )}
            {event.featured && !past && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                <Icon name="star" className="h-3.5 w-3.5 text-warn" /> {t("event.featured")}
              </span>
            )}
          </>
        }
        // «Compartir» y «Guardar» ya no van sobre la foto (17/12/2026): están en el pase, como en la ficha del local.
        actions={null}
        adminImage={<InlineEditImage table="events" id={event.id} field="image" bucket="event-images" label="Cambiar foto" className="!left-4 !right-auto !top-4 lg:!left-auto lg:!right-10 lg:!top-20" />}
      />

      <div className="relative mx-auto max-w-[1280px] lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-14 lg:px-10">
        <aside className="relative z-10 mx-3 -mt-14 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:mx-0 lg:-mt-[200px]">
          <CineEventPass
            passRef={passRef}
            ariaLabel={t("clubEvent.tickets")}
            stub={stub}
            time={timeLabel}
            detail={[dateEndLabel ? fullDateLabel : null, event.address && event.address !== venue ? event.address : null].filter(Boolean).join(" · ") || null}
            tiersTitle={t("clubEvent.tickets")}
            tiers={tiers}
            soldOutLabel={t("event.soldOut")}
            primary={(sel) => buyAction(sel) || routeAction}
            onSelect={setPicked}
            extras={
              <>
                {!past && (
                  <AddToCalendar
                    variant="icon"
                    event={{ id: event.id, title: event.title, date: event.date, date_end: event.date_end, start_time: event.start_time, end_time: event.end_time, venue: event.club_name, address: event.address }}
                    onPick={(target) => trackClick("calendar_click", { target })}
                  />
                )}
              </>
            }
            extrasWide={
              <>
                {!past && (
                  <AddToCalendar
                    variant="tile"
                    event={{ id: event.id, title: event.title, date: event.date, date_end: event.date_end, start_time: event.start_time, end_time: event.end_time, venue: event.club_name, address: event.address }}
                    onPick={(target) => trackClick("calendar_click", { target })}
                  />
                )}
                {routeAction && (buyAction(firstBuyable) ? (
                  <a href={routeAction.href} target="_blank" rel="noopener noreferrer" onClick={routeAction.onClick} className="cine-ghost flex h-16 min-w-0 flex-col items-center justify-center gap-[5px] px-1 text-xs font-extrabold">
                    <Icon name="navigate" className="h-5 w-5" />
                    <span className="max-w-full truncate">{routeAction.label}</span>
                  </a>
                ) : null)}
              </>
            }
            social={
              <>
                <FavoriteButton itemType="event" itemId={event.id} variant="cineRow" />
                <button type="button" onClick={shareEvent} className="cine-ghost flex h-12 min-w-0 items-center justify-center gap-2 px-3 text-sm font-extrabold">
                  <Icon name="share" className="h-5 w-5 shrink-0" />
                  <span className="truncate">{t("clubPage.share")}</span>
                </button>
              </>
            }
            note={buyAction(firstBuyable) ? t("cine.buyNote") : null}
            admin={
              isAdmin ? (
                <div className="mt-3 rounded-2xl border border-dashed border-purple-400/40 bg-purple-500/[0.05] p-3 text-sm">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="text-xs text-zinc-400">{t("event.price")}</span>
                    <InlineEditText table="events" id={event.id} field="price" value={event.price} emptyLabel="precio" className="text-right" />
                  </p>
                  <div className="mt-2">
                    <InlineEditTiers table="events" id={event.id} value={event.price_tiers} />
                  </div>
                </div>
              ) : null
            }
          />
          <p className="mt-4 hidden justify-between gap-4 px-2 text-[13px] lg:flex">
            <a href={"/contact?type=report_issue&subject=" + encodeURIComponent(`${t("event.reportSubjectPrefix")} ${event.title}`)} className="text-[#8f8a9f] hover:text-[#f6f4fa]">
              {t("cine.wrong")}
            </a>
            <a href="/para-locales" className="font-bold text-[#b9b5c6] hover:text-[#f6f4fa]">
              {t("cine.organizer")}
            </a>
          </p>
        </aside>

        <div className="min-w-0 px-5 lg:col-start-1 lg:row-start-1 lg:px-0 lg:pb-12">
          {/* Gestión de fotos (solo el admin o quien lleva el evento), bajo el pase. */}
          <div className="mt-4 empty:hidden lg:mt-12">
            <ClubGallery manage images={allImages} name={event.title} edit={{ table: "events", id: event.id, bucket: "event-photos", gallery: Array.isArray(event.gallery) ? event.gallery : [] }} />
          </div>
          {/* EL PLAN: lo que cuenta el evento y sus datos (artista, música, edad…). */}
          {(event.description || planFacts.length > 0 || isAdmin) && (
            <CineSection id="plan" title={t("cine.plan")} className="lg:!pt-12">
              {(event.description || isAdmin) && (
                <p className="whitespace-pre-line text-[15px] leading-[1.55] text-[#d8d4e2] empty:hidden lg:text-base">
                  <InlineEditText table="events" id={event.id} field="description" value={isAdmin ? event.description : tr.description ?? event.description} multiline emptyLabel="añadir descripción" />
                </p>
              )}
              {planFacts.length > 0 && (
                <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-[18px] bg-white/[0.08] ${event.description || isAdmin ? "mt-[18px]" : ""}`}>
                  {planFacts.map((f, i) => (
                    <div key={f.key} className={`min-w-0 bg-[#121019] p-3.5 ${planFacts.length % 2 === 1 && i === planFacts.length - 1 ? "col-span-2" : ""}`}>
                      <dt className="text-[11px] font-bold text-[#8f8a9f]">{f.label}</dt>
                      <dd className="font-display mt-1 break-words text-[17px] font-semibold leading-tight">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </CineSection>
          )}

          {/* Fechas y sesiones de un evento de varios días (festivales, fiestas mayores). */}
          {(sessions.length > 0 || isAdmin) && (
            <div className="pt-12 lg:pt-16">
              <div className="cine-card p-4 lg:p-6">
                <EventSessionsCalendar sessions={sessions} eventName={event.title} eventId={event.id} />
              </div>
            </div>
          )}

          {/* DÓNDE Y CÓMO VOLVER: el sitio, el mapa, el Nitbus y el taxi. Justo tras el plan (13/12/2026), antes de las fotos. */}
          {(hasCoords || event.address) && (
            <CineSection id="llegar" title={t("cine.whereBack")}>
              <div className="cine-card overflow-hidden">
                {venueClub ? (
                  // El local con ficha en Noctua (17/12/2026): su foto, nombre y barrio, y toda la tarjeta lleva a su ficha.
                  <a href={venueClub.href} className="group flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-white/[0.03] lg:px-5">
                    <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[16px] bg-[#1a1724]">
                      {venueClub.image ? (
                        <Image src={venueClub.image} alt="" fill sizes="64px" className="object-cover" />
                      ) : (
                        <span className="grid h-full w-full place-items-center text-[#f5a54a]">
                          <Icon name="pin" className="h-6 w-6" />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="font-display block truncate text-[17px] font-semibold">{venueClub.name || venue}</span>
                      <span className="mt-0.5 block truncate text-xs text-[#8f8a9f]">{[venueClub.area, event.address].filter(Boolean).join(" · ")}</span>
                      <span className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[#f5a54a]">
                        {t("event.venueCardCta")}
                        <ArrowIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
                      </span>
                    </span>
                  </a>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-3.5 lg:px-5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[#1a1724] text-[#f5a54a]">
                      <Icon name="pin" className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="font-display block truncate text-[17px] font-semibold">{venue}</span>
                      {event.address && event.address !== venue && <span className="mt-0.5 block truncate text-xs text-[#8f8a9f]">{event.address}</span>}
                    </span>
                  </div>
                )}
                {hasCoords && (
                  <a href={directionsUrl || undefined} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("directions_click")} className="relative block h-[170px] overflow-hidden bg-[#100e17] lg:h-[220px]" aria-label={t("clubPage.openRoute")}>
                    <div className="pointer-events-none absolute inset-0 [&>div]:!h-full [&>div]:!min-h-0 [&>div]:!rounded-none">
                      <ClubMap latitude={event.latitude} longitude={event.longitude} name={event.title} />
                    </div>
                  </a>
                )}
                <div className="space-y-5 p-4 lg:p-5">
                  {/* Metro, buses nocturnos y taxi plegados, igual que en la ficha del local (13/12/2026: antes la lista de NitBus salía
                      entera y abierta). */}
                  <ClubTransport
                    club={{ name: venue || event.title, address: event.address, latitude: event.latitude, longitude: event.longitude }}
                    editable={false}
                    onRideClick={(provider) => trackClick("ride_click", { provider, source: "event_page" })}
                    onTaxiCall={() => trackClick("phone_click", { category: "taxi", source: "event_page" })}
                  />
                  {!past && hasCoords && <NearbyVenuesSheet venueType="event" venueId={event.id} name={event.title} latitude={event.latitude} longitude={event.longitude} />}
                </div>
              </div>
            </CineSection>
          )}

          {/* FOTOS: desde la segunda (la primera es el cartel de arriba). */}
          <div className="pt-12 empty:hidden lg:pt-16">
            <ClubGallery mosaic coverAbove images={allImages} name={event.title} />
          </div>

          {/* REGISTRO: solo lo ve quien no tiene sesión; quien acaba de crear la cuenta ve aquí su primer reto. */}
          <div className="-mx-5 pt-12 empty:hidden lg:mx-0 [&>section]:mt-0">
            <JoinNoctuaCard kind="event" itemId={event.id} name={event.title} />
            <WelcomeChallenge />
          </div>

          {/* OPINIONES: las de Noctua y las de Google. Sin ninguna de las dos, no sale. */}
          <CineSection id="opiniones" auto title={t("clubPage.tabReviews")}>
            <div>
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
          </CineSection>

          {/* SÍGUELOS: redes y web del evento. */}
          {(hasSocial || isAdmin) && (
            <CineSection id="siguelos" title={t("clubPage.followThem")}>
              <SocialLinks
                variant="tiles"
                table="events"
                id={event.id}
                instagram={event.instagram || event.instagram_url}
                tiktok={event.tiktok}
                website={event.website}
                showWebsite
                onClick={(k) => trackClick(k)}
              />
            </CineSection>
          )}
          <p className="mt-7 flex justify-between gap-4 text-[13px] lg:hidden">
            <a href={"/contact?type=report_issue&subject=" + encodeURIComponent(`${t("event.reportSubjectPrefix")} ${event.title}`)} className="text-[#8f8a9f] hover:text-[#f6f4fa]">
              {t("cine.wrong")}
            </a>
            <a href="/para-locales" className="font-bold text-[#b9b5c6] hover:text-[#f6f4fa]">
              {t("cine.organizer")}
            </a>
          </p>
        </div>
      </div>

      {/* Para que quien llega desde Google siga dentro de Noctua: otros eventos que vienen, locales cerca y más planes. */}
      <div className="mt-12">
        <MoreEventsStrip eventId={event.id} eventName={event.title} />
        {hasCoords && (
          <NearbyStrip
            club={{ id: -1, name: event.title, latitude: event.latitude, longitude: event.longitude, music: event.music }}
            openNow={null}
            onPick={(to) => trackClick("nearby_click", { to })}
          />
        )}
        <NextStepsRow kind="event" itemId={event.id} name={event.title} music={event.music} />
      </div>

      <CineBar
        barRef={actionBarRef}
        hidden={passOnScreen}
        title={barTier ? [barTier.name, barTier.price].filter(Boolean).join(" · ") : event.price && !isAdmin ? `${t("tonightPass.entry")} · ${shortPrice(ct.price(event.price), 16)}` : event.title}
        // En curso (evento de varios días ya empezado): «Hasta el …» en vez del primer día, que ya pasó (14/12/2026: salía «Vie, 16 oct»).
        sub={
          ongoing && event.date_end
            ? t("event.ongoingUntil").replace("{d}", fmt(event.date_end, false))
            : [shortDate, event.start_time ? String(event.start_time).slice(0, 5) : null].filter(Boolean).join(" · ") || null
        }
        action={barAction}
      />
    </main>
  )
}
