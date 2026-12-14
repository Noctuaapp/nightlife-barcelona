"use client"

import { useDockLift } from "../../lib/useDockLift"
import { useEffect, useState } from "react"
import { supabase } from "../../lib/supabase"
import Link from "next/link"
import Image from "../ui/SafeImage" // <Image> que nunca deja una foto rota
import ClubGallery from "./club/ClubGallery"
import FavoriteButton from "../favorites/FavoriteButton"
import ClubMap from "../map/ClubMap"
import ClubTransport from "./club/ClubTransport"
import { shortPrice } from "../../lib/clubDisplay"
import Icon from "../ui/Icon"
import { toast } from "../ui/Toast"
import { track } from "../../lib/track"
import { outboundHost } from "../../lib/outbound"
import { useLanguage } from "../../context/LanguageContext"
import { useClubText } from "../../lib/useClubText"
import { toDateLocale } from "../../lib/dateLocale"
import { FALLBACK_IMAGE } from "../../lib/fallbackImage"
import { InlineEditText, InlineEditImage } from "../admin/InlineEdit"
import { useCanEdit } from "../admin/EditAccess"
import { safeUrl } from "../../lib/safeUrl"
import { ticketHref } from "../../lib/affiliate"
import CineSection from "./cine/CineSection"
import { CineBar, CineEventPass, CineHero, type CineAction, type CineTier } from "./cine/CineEvent"
import { usePassOnScreen } from "./cine/usePassOnScreen"
import { cineFont } from "./cine/cineFont"
import AddToCalendar from "./AddToCalendar"
import { directionsUrl as buildDirectionsUrl } from "../../lib/directions"

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

// Noche concreta de un club (las que publica el local desde /mi-club). 11/12/2026: diseño «cine», como las fichas de local y de
// evento: cartel arriba con el título, el pase con la fecha y las entradas, y secciones seguidas. Antes: misma estructura que las
// fichas de club y evento. Antes: portada de 75 % de pantalla con un velo negro al 70 %, emojis en
// cada dato y "Por confirmar" en todo lo que faltaba; ahora solo se enseña lo que hay.

type Ticket = {
  id: number
  name: string
  description: string | null
  price: number | null
  currency: string | null
  external_url: string | null
}

type ClubEvent = {
  id: number
  title: string
  club_name: string | null
  image: string | null
  featured: boolean | null
  sold_out: boolean | null
  age_min?: number | null
  music: string | null
  price: string | null
  description: string | null
  artist: string | null
  date: string | null
  start_time: string | null
  end_time: string | null
  ticket_url: string | null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Club = Record<string, any> | null

function dateOnly(value: string): Date {
  return new Date(value.length <= 10 ? `${value}T12:00:00` : value)
}

export default function ClubEventPageContent({
  clubEvent,
  club,
  clubName,
  tickets,
  clubSlug,
}: {
  clubEvent: ClubEvent
  club: Club
  clubName: string | null
  tickets: Ticket[]
  clubSlug: string
}) {
  // La barra de navegación flotante se coloca encima de la barra de acciones fija (lib/useDockLift.ts).
  const actionBarRef = useDockLift<HTMLDivElement>()
  const { t, locale } = useLanguage()
  const isAdmin = useCanEdit() // admin, o el dueño de esta ficha (ver admin/EditAccess)
  const ct = useClubText() // precio y música en el idioma de la web (quien edita ve el original)
  const [past, setPast] = useState(false)
  useEffect(() => {
    if (!clubEvent.date) return
    const end = dateOnly(clubEvent.date)
    end.setHours(23, 59, 59, 0)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    setPast(end < today)
  }, [clubEvent.date])

  const trackClick = (eventType: string, meta?: Record<string, unknown>) =>
    track(eventType, { itemType: "club_event", itemId: clubEvent.id, itemName: clubEvent.title, meta })
  useEffect(() => {
    trackClick("page_view")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubEvent.id])

  const lat = club?.latitude ? Number(club.latitude) : null
  const lng = club?.longitude ? Number(club.longitude) : null
  const hasCoords = !!lat && !!lng
  const firstTicket = tickets.find((tk) => tk.external_url)
  const ticketUrl = !past && !clubEvent.sold_out ? safeUrl(firstTicket?.external_url || clubEvent.ticket_url) : null
  // A la dirección del local, no al punto guardado (lib/directions.ts).
  const directionsUrl = club ? buildDirectionsUrl(club) : null
  const image = clubEvent.image || club?.image || null
  const clubHref = clubSlug ? `/clubs/${clubSlug}` : null

  const dateLabel = clubEvent.date
    ? cap(dateOnly(clubEvent.date).toLocaleDateString(toDateLocale(locale), { weekday: "long", day: "numeric", month: "long" }))
    : null
  const timeLabel = clubEvent.start_time ? `${clubEvent.start_time}${clubEvent.end_time ? ` – ${clubEvent.end_time}` : ""}` : null

  const share = async () => {
    const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> }
    // Canal con el que se comparte: el menú de compartir del móvil o el enlace copiado (Admin › Datos › Clics).
    trackClick("share_click", { channel: typeof nav.share === "function" ? "native" : navigator.clipboard ? "copy" : "none" })
    const url = window.location.href
    if (nav.share) {
      try {
        await nav.share({ title: clubEvent.title, text: t("clubPage.shareText").replace("{name}", clubEvent.title), url })
      } catch {
        /* cancelado */
      }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url)
      toast(t("clubPage.linkCopied"))
    }
  }


  // ================= Ficha «cine» (11/12/2026) =================
  const { ref: passRef, onScreen: passOnScreen } = usePassOnScreen()
  const d = clubEvent.date ? dateOnly(clubEvent.date) : null
  const stub = d
    ? {
        top: cap(d.toLocaleDateString(toDateLocale(locale), { weekday: "short" }).replace(".", "")),
        day: d.getDate(),
        month: d.toLocaleDateString(toDateLocale(locale), { month: "short" }).replace(".", ""),
        bottom: null,
      }
    : null
  const time = clubEvent.start_time ? `${String(clubEvent.start_time).slice(0, 5)}${clubEvent.end_time ? ` → ${String(clubEvent.end_time).slice(0, 5)}` : ""}` : null
  const buyTrack = (url: string | null | undefined) => () => trackClick("tickets_click", { host: outboundHost(safeUrl(url || "")) })
  const priceText = clubEvent.price ? (isAdmin ? clubEvent.price : ct.price(clubEvent.price)) : null
  const tiers: CineTier[] =
    tickets.length > 0
      ? tickets.map((tk) => ({
          key: `t${tk.id}`,
          name: tk.name,
          detail: tk.description,
          price: tk.price ? (!tk.currency || tk.currency.toUpperCase() === "EUR" ? `${tk.price} €` : `${tk.price} ${tk.currency}`) : null,
          href: tk.external_url && !past && !clubEvent.sold_out ? ticketHref(tk.external_url) || null : null,
          soldOut: !!clubEvent.sold_out,
          onClick: buyTrack(tk.external_url),
        }))
      : priceText && !isAdmin
        ? [{ key: "price", name: t("tonightPass.entry"), price: priceText, soldOut: !!clubEvent.sold_out }]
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
  const shortDate = d ? cap(d.toLocaleDateString(toDateLocale(locale), { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "")) : null
  const status: { tone: "live" | "soon" | "off"; text: string } | null = past ? { tone: "off", text: t("event.finished") } : null
  const planFacts = [
    clubEvent.artist && { key: "artist", label: t("clubEvent.artist"), value: clubEvent.artist },
    clubEvent.music && { key: "music", label: t("club.music"), value: isAdmin ? clubEvent.music : ct.music(clubEvent.music) },
    clubEvent.age_min && { key: "age", label: t("cine.age"), value: `+${clubEvent.age_min}` },
  ].filter(Boolean) as { key: string; label: string; value: string }[]
  const calEvent = { id: clubEvent.id, title: clubEvent.title, date: clubEvent.date, date_end: null, start_time: clubEvent.start_time, end_time: clubEvent.end_time, venue: clubName, address: club?.address ?? null }

  // MÁS EN EL LOCAL: sus próximas noches (se piden en el navegador: dependen del día).
  type Other = { id: number; title: string; date: string; music: string | null; price: string | null; image: string | null }
  const [others, setOthers] = useState<Other[]>([])
  useEffect(() => {
    const clubId = club?.id
    if (!clubId) return
    let alive = true
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date())
    supabase
      .from("club_events")
      .select("id, title, date, music, price, image")
      .eq("club_id", clubId)
      .gte("date", today)
      .neq("id", clubEvent.id)
      .order("date", { ascending: true })
      .limit(4)
      .then(({ data }) => {
        if (alive && Array.isArray(data)) setOthers(data as Other[])
      })
    return () => {
      alive = false
    }
  }, [club?.id, clubEvent.id])

  return (
    <main className={`ficha cine ${cineFont.variable} relative min-h-screen pb-[calc(13.5rem+env(safe-area-inset-bottom))] text-ink lg:pb-16`}>
      {/* Hueco abajo en el móvil (14/12/2026): la barra fija de entrada/cómo llegar y el menú de abajo, juntos, tapaban lo último de
          la página («Más música latina», «Planifica tu noche»). */}
      <CineHero
        backdrop={<ClubGallery backdrop posterFit images={image ? [image] : []} fallback={FALLBACK_IMAGE} name={clubEvent.title} />}
        status={status}
        line={
          <>
            {(clubEvent.music || isAdmin) && (
              <>
                <InlineEditText table="club_events" id={clubEvent.id} field="music" value={clubEvent.music} emptyLabel="añadir estilo musical" />
                {dateLabel ? " · " : ""}
              </>
            )}
            {dateLabel}
          </>
        }
        title={<InlineEditText table="club_events" id={clubEvent.id} field="title" value={clubEvent.title} />}
        titleText={String(clubEvent.title || "")}
        meta={
          <>
            {clubName && (
              <span className="flex min-w-0 items-center gap-1.5 font-bold">
                <Icon name="pin" className="h-[15px] w-[15px] shrink-0 text-[#f5a54a]" />
                {clubHref ? (
                  <Link href={clubHref} className="truncate underline decoration-white/25 underline-offset-4 hover:decoration-white">
                    {clubName}
                    {club?.neighborhood ? ` · ${club.neighborhood}` : ""}
                  </Link>
                ) : (
                  <span className="truncate">{clubName}</span>
                )}
              </span>
            )}
            {clubEvent.age_min ? <span>+{clubEvent.age_min}</span> : null}
            {clubEvent.sold_out && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/25 px-2.5 py-1 text-xs font-bold text-red-100">
                <Icon name="ban" className="h-3.5 w-3.5" /> {t("event.soldOut")}
              </span>
            )}
            {clubEvent.featured && !past && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                <Icon name="star" className="h-3.5 w-3.5 text-warn" /> {t("event.featured")}
              </span>
            )}
          </>
        }
        actions={
          <>
            <button type="button" onClick={share} aria-label={t("clubPage.share")} className="cine-glass flex h-11 w-11 items-center justify-center gap-2 rounded-full text-[#f6f4fa] lg:w-auto lg:px-4 lg:text-sm lg:font-bold">
              <Icon name="share" className="h-5 w-5" />
              {/* En el ordenador, con su nombre (13/12/2026): el icono solo, arriba a la derecha, no se entendía qué era. */}
              <span className="hidden lg:inline">{t("clubPage.share")}</span>
            </button>
            <span className="lg:hidden">
              <FavoriteButton itemType="club_event" itemId={clubEvent.id} variant="glass" />
            </span>
          </>
        }
        adminImage={<InlineEditImage table="club_events" id={clubEvent.id} field="image" bucket="event-images" label="Cambiar foto" className="!left-4 !right-auto !top-4 lg:!left-auto lg:!right-10 lg:!top-20" />}
      />

      <div className="relative mx-auto max-w-[1280px] lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-14 lg:px-10">
        <aside className="relative z-10 mx-3 -mt-14 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:mx-0 lg:-mt-[200px]">
          <CineEventPass
            passRef={passRef}
            ariaLabel={t("clubEvent.tickets")}
            stub={stub}
            time={time}
            detail={past ? t("event.finishedValue") : null}
            tiersTitle={t("clubEvent.tickets")}
            tiers={tiers}
            soldOutLabel={t("event.soldOut")}
            primary={(sel) => buyAction(sel) || routeAction}
            onSelect={setPicked}
            extras={
              <>
                {!past && <AddToCalendar variant="icon" event={calEvent} onPick={(target) => trackClick("calendar_click", { target })} />}
                <FavoriteButton itemType="club_event" itemId={clubEvent.id} variant="cineIcon" />
              </>
            }
            extrasWide={
              <>
                {!past && <AddToCalendar variant="tile" event={calEvent} onPick={(target) => trackClick("calendar_click", { target })} />}
                <FavoriteButton itemType="club_event" itemId={clubEvent.id} variant="cineTile" />
                {clubHref && (
                  <Link href={clubHref} className="cine-ghost flex h-16 min-w-0 flex-col items-center justify-center gap-[5px] px-1 text-xs font-extrabold">
                    <Icon name="pin" className="h-5 w-5" />
                    <span className="max-w-full truncate">{t("clubEvent.seeClub")}</span>
                  </Link>
                )}
              </>
            }
            note={buyAction(firstBuyable) ? t("cine.buyNote") : null}
            admin={
              isAdmin ? (
                <div className="mt-3 rounded-2xl border border-dashed border-purple-400/40 bg-purple-500/[0.05] p-3 text-sm">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="text-xs text-zinc-400">{t("event.price")}</span>
                    <InlineEditText table="club_events" id={clubEvent.id} field="price" value={clubEvent.price} emptyLabel="precio" />
                  </p>
                </div>
              ) : null
            }
          />
          <p className="mt-4 hidden px-2 text-[13px] lg:block">
            <a href={"/contact?type=report_issue&subject=" + encodeURIComponent(`${t("event.reportSubjectPrefix")} ${clubEvent.title}`)} className="text-[#8f8a9f] hover:text-[#f6f4fa]">
              {t("cine.wrong")}
            </a>
          </p>
        </aside>

        <div className="min-w-0 px-5 lg:col-start-1 lg:row-start-1 lg:px-0 lg:pb-12">
          {/* EL PLAN: lo que cuenta el local de esta noche y sus datos. */}
          {(clubEvent.description || planFacts.length > 0 || isAdmin) && (
            <CineSection id="plan" title={t("cine.plan")} className="lg:!pt-12">
              {(clubEvent.description || isAdmin) && (
                <p className="whitespace-pre-line text-[15px] leading-[1.55] text-[#d8d4e2] empty:hidden lg:text-base">
                  <InlineEditText table="club_events" id={clubEvent.id} field="description" value={clubEvent.description} multiline emptyLabel="añadir descripción" />
                </p>
              )}
              {planFacts.length > 0 && (
                <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-[18px] bg-white/[0.08] ${clubEvent.description || isAdmin ? "mt-[18px]" : ""}`}>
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

          {/* DÓNDE Y CÓMO VOLVER: el local, el mapa, el Nitbus y el taxi. */}
          {(hasCoords || club?.address) && (
            <CineSection id="llegar" title={t("cine.whereBack")}>
              <div className="cine-card overflow-hidden">
                {clubName && (
                  <div className="flex items-center gap-3 px-4 py-3.5 lg:px-5">
                    <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-[14px] bg-[#1a1724] text-[#f5a54a]">
                      {club?.image ? <Image src={club.image} alt="" fill sizes="56px" className="object-cover" /> : <Icon name="pin" className="h-5 w-5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="font-display block truncate text-[17px] font-semibold">{clubName}</span>
                      {club?.address && <span className="mt-0.5 block truncate text-xs text-[#8f8a9f]">{club.address}</span>}
                    </span>
                    {clubHref && (
                      <Link href={clubHref} className="cine-ghost shrink-0 px-3 py-2 text-xs font-extrabold">
                        {t("clubEvent.seeClub")}
                      </Link>
                    )}
                  </div>
                )}
                {hasCoords && (
                  <a href={directionsUrl || undefined} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("directions_click")} className="relative block h-[170px] overflow-hidden bg-[#100e17] lg:h-[220px]" aria-label={t("clubPage.openRoute")}>
                    <div className="pointer-events-none absolute inset-0 [&>div]:!h-full [&>div]:!min-h-0 [&>div]:!rounded-none">
                      <ClubMap latitude={lat as number} longitude={lng as number} name={clubName || clubEvent.title} />
                    </div>
                  </a>
                )}
                <div className="space-y-5 p-4 lg:p-5">
                  {/* Metro, buses nocturnos y taxi plegados, igual que en la ficha del local (13/12/2026). */}
                  <ClubTransport
                    club={{
                      name: clubName || clubEvent.title,
                      address: club?.address,
                      latitude: lat,
                      longitude: lng,
                      city: club?.city,
                      metro_lines: club?.metro_lines,
                      night_buses: club?.night_buses,
                    }}
                    editable={false}
                    onRideClick={(provider) => trackClick("ride_click", { provider, source: "event_page" })}
                    onTaxiCall={() => trackClick("phone_click", { category: "taxi", source: "event_page" })}
                  />
                </div>
              </div>
            </CineSection>
          )}

          {/* MÁS EN EL LOCAL: sus próximas noches. Sin ninguna, no sale. */}
          <CineSection
            id="mas"
            auto
            title={t("cine.moreAt").replace("{name}", clubName || "")}
            action={
              clubHref ? (
                <Link href={clubHref} className="shrink-0 text-[13px] font-bold text-[#f5a54a] hover:underline lg:text-sm">
                  {t("cine.seeAll")}
                </Link>
              ) : null
            }
          >
            <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-3">
              {others.map((o) => (
                <li key={o.id} data-cine-item>
                  <Link href={`/club-event/${o.id}`} className="cine-card block h-full overflow-hidden transition hover:border-white/20">
                    <div className="relative h-[118px] bg-[#1d1338] lg:h-[140px]">
                      {o.image ? (
                        <Image src={o.image} alt="" fill sizes="(max-width: 1024px) 50vw, 280px" className="object-cover" />
                      ) : (
                        <div className="grid h-full place-items-center bg-[radial-gradient(90%_90%_at_70%_20%,#3a2413_0%,#1d1338_70%)]">
                          <Icon name="calendar" className="h-7 w-7 text-white/40" />
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="text-[11px] font-extrabold text-[#f5a54a]">
                        {cap(dateOnly(o.date).toLocaleDateString(toDateLocale(locale), { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, ""))}
                      </p>
                      <p className="mt-1 line-clamp-2 text-sm font-extrabold leading-snug text-[#f6f4fa]">{o.title}</p>
                      {(o.music || o.price) && <p className="mt-0.5 truncate text-xs text-[#8f8a9f]">{[o.music, o.price].filter(Boolean).join(" · ")}</p>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </CineSection>

          <p className="mt-7 text-[13px] lg:hidden">
            <a href={"/contact?type=report_issue&subject=" + encodeURIComponent(`${t("event.reportSubjectPrefix")} ${clubEvent.title}`)} className="text-[#8f8a9f] hover:text-[#f6f4fa]">
              {t("cine.wrong")}
            </a>
          </p>
        </div>
      </div>

      <CineBar
        barRef={actionBarRef}
        hidden={passOnScreen}
        title={barTier ? [barTier.name, barTier.price].filter(Boolean).join(" · ") : priceText ? `${t("tonightPass.entry")} · ${shortPrice(priceText, 16)}` : clubEvent.title}
        sub={[shortDate, clubEvent.start_time ? String(clubEvent.start_time).slice(0, 5) : null].filter(Boolean).join(" · ") || null}
        action={barAction}
      />
    </main>
  )
}
