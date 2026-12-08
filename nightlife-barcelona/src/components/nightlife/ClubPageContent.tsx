"use client"

import { useDockLift } from "../../lib/useDockLift"
import { useEffect, useRef, useState } from "react"
import Link from "../system/CityLink"
import { cityOfClub, otherCityName } from "../../lib/cities"
import { selectAllPages } from "../../lib/fetchAll"
import Image from "../ui/SafeImage" // <Image> que nunca deja una foto rota
import { useLanguage } from "../../context/LanguageContext"
import { useClubText } from "../../lib/useClubText"
import { textItems, useTranslatedTexts } from "../../lib/useTranslatedTexts"
import { displayPrice } from "../../lib/clubDisplay"
import { clubSummary as intlClubSummary } from "../../lib/intl/clubText"
import { isIntlLang } from "../../lib/intl/lang"
import { track } from "../../lib/track"
import { outboundHost } from "../../lib/outbound"
import FavoriteButton from "../favorites/FavoriteButton"
import CheckInButton from "../gamification/CheckInButton"
import AttendanceButton from "../gamification/AttendanceButton"
import NearbyVenuesSheet from "../nightlife/NearbyVenuesSheet"
import ClubMap from "../map/ClubMap"
import ClubNightsCalendar from "../nightlife/ClubNightsCalendar"
import NearbyEssentials from "../nightlife/NearbyEssentials"
import ClubTransport from "./club/ClubTransport"
import ClubGallery from "./club/ClubGallery"
import ClubReviews, { googleMapsReviewsUrl } from "./club/ClubReviews"
import ReviewsBlock from "./club/ReviewsBlock"
import JoinNoctuaCard from "./JoinNoctuaCard"
import WelcomeChallenge from "./WelcomeChallenge"
import NextStepsRow from "./NextStepsRow"
import ClubTile from "./ClubTile"
import { ClubsNudgeRow } from "./ClubsNudge"
import SocialLinks, { socialUrl } from "./club/SocialLinks"
import ClubFeatures, { activeFeatureCount } from "./club/ClubFeatures"
import Stars from "./club/Stars"
import Icon from "../ui/Icon"
import { toast } from "../ui/Toast"
import { supabase } from "../../lib/supabase"
import { LIVE_STATUS_MAX_AGE_MS, type LiveStatus } from "../../lib/liveStatus"
import { InlineEditText, InlineEditImage } from "../admin/InlineEdit"
import { useCanEdit, useIsOwnerOnly } from "../admin/EditAccess"
import { ClubPlanProvider } from "../../lib/clubPlan"
import { FALLBACK_IMAGE as FALLBACK_CLUB_IMAGE } from "../../lib/fallbackImage"
import { areaHref } from "../../lib/zonePages"
import { clubOpensOn, madridClock } from "../../lib/clubHours"
import { effectiveOpenNow, isClosedTonight } from "../../lib/scheduleNotices"
import ClubNotices from "./club/ClubNotices"
import { toDateLocale } from "../../lib/dateLocale"
import { clubSummary } from "../../lib/clubSummary"
import { safeUrl } from "../../lib/safeUrl"
import { ticketHref } from "../../lib/affiliate"
import TonightPass from "./club/TonightPass"
import NoctuaPromo from "./club/NoctuaPromo"
import GuestList from "./club/GuestList"
import FlashPromo from "./club/FlashPromo"
import ClubStoriesBar from "../stories/ClubStoriesBar"
import { parseOwnerFaq } from "../owner/OwnerFaqEditor"
import { tonightStatus, type Tonight } from "../../lib/tonightStatus"
import ClubHoursWeek from "./ClubHoursWeek"
import ClubPriceList from "./club/ClubPriceList"
import { parsePriceList } from "../../lib/priceList"
import { NO_LIMITS, limitPhotos, type PublicLimits } from "../../lib/planFeatures"

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

// Ficha de club. Reordenada tras la auditoría de octubre 2026:
//   1. Arriba lo que decide la noche: nombre, si está abierto, valoración y dos botones.
//   2. Datos prácticos (música, precio, horario, edad) sin "TBA" ni valores inventados.
//   3. Lo que pasa hoy de verdad: notas y check-ins recientes (nada de "estimados").
//   4. Detalle: servicios, cómo llegar y volver, preguntas frecuentes, mapa.
//   5. Fotos, reseñas de Google y locales parecidos.
// Antes: "Comprar entradas" salía 4 veces (y enlazaba a la web aunque no vendiera entradas),
// "Cómo llegar" 3, la valoración 3, había dos botones de volver, una cola fija que parecía en
// directo, un nivel de ambiente inventado y efectos (paralaje, foco que sigue al ratón,
// contadores animados) que no ayudaban a decidir nada.

type Tab = "about" | "nights" | "sessions" | "reviews"

const CHECKINS_MIN_FOR_LIVE = 3
const CHECKINS_FOR_FULL = 10

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-card border border-white/10 bg-surface p-4 sm:p-7 ${className}`}>{children}</div>
}

// Títulos de sección más marcados (28/11/2026): antes eran casi del mismo tamaño y peso que el texto y todo parecía del mismo
// nivel.
function PanelTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-lg font-bold tracking-tight text-ink sm:mb-5 sm:text-xl">{children}</h2>
}

export default function ClubPageContent({
  club,
  clubEvents,
  clubSessions = [],
  initialRelated,
  limits = NO_LIMITS,
}: {
  club: any
  clubEvents: any[]
  clubSessions?: any[]
  initialRelated?: any[]
  // Lo que el plan del local no incluye (08/12/2026): ya llega quitado de `club`; aquí solo se usa para no volver a pedirlo.
  limits?: PublicLimits
}) {
  // La barra de navegación flotante se coloca encima de la barra de acciones fija (lib/useDockLift.ts).
  const actionBarRef = useDockLift<HTMLDivElement>()
  // «Me sale dos veces el botón de cómo llegar» (07/12/2026). El pase de esta noche ya lleva Llamar / Cómo llegar / Entradas,
  // y en el móvil la barra fija de abajo repetía los mismos botones a la vez en pantalla. Ahora la barra solo aparece cuando
  // el pase ha salido de la pantalla (al bajar), que es cuando hace falta; al volver arriba se esconde.
  const passRef = useRef<HTMLElement | null>(null)
  const [passOnScreen, setPassOnScreen] = useState(true)
  useEffect(() => {
    const el = passRef.current
    if (!el || typeof IntersectionObserver !== "function") return setPassOnScreen(false)
    const io = new IntersectionObserver(([entry]) => setPassOnScreen(entry.isIntersecting), { rootMargin: "0px 0px -72px 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const { t, locale } = useLanguage()
  const isAdmin = useCanEdit() // admin, o el dueño de esta ficha (ver admin/EditAccess)
  // El plan del local solo cuenta para su dueño (07/12/2026, supabase/165): lo que no incluye sale con candado.
  const isOwnerOnly = useIsOwnerOnly()
  // Horario, precio, música y textos libres en el idioma de la web (11/11/2026). Quien puede editar la ficha ve
  // siempre el original en español, porque lo que edita es el original.
  const ct = useClubText()
  const priceT = displayPrice(locale, club.price)
  const tr = useTranslatedTexts(
    isAdmin || locale === "es"
      ? []
      : textItems("clubs", club, ["description", "discount_info", "free_entry_info", ...(priceT.translated ? [] : ["price"])])
  )
  const [activeTab, setActiveTab] = useState<Tab>("about")
  // ?tab=reviews (enlaces de los avisos del admin, "ver opiniones"...) abre directamente esa pestaña.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab")
    if (wanted === "reviews") setActiveTab(wanted)
  }, [])
  // Vienen ya del servidor (enlaces en el HTML para Google); si no, se piden aquí como antes.
  // Parecidos (27/11/2026): hasta 12 candidatos del servidor; se enseñan 4 y, ya en el navegador, primero los que están
  // abiertos o abren esta noche (con su hora en la tarjeta). El HTML del servidor lleva los 4 mejores para Google.
  const [relatedPool, setRelatedPool] = useState<any[]>(() => initialRelated || [])
  const [related, setRelated] = useState<any[]>(() => (initialRelated || []).filter((r: any) => r.temporarily_closed !== true).slice(0, 4))
  const [relatedHints, setRelatedHints] = useState<Record<number, string>>({})
  const [relatedTonight, setRelatedTonight] = useState(false)
  useEffect(() => {
    const pool = relatedPool.filter((r: any) => r.temporarily_closed !== true)
    if (pool.length === 0) return
    const dow = madridClock().dow
    const rank = (r: any) => {
      const open = effectiveOpenNow(r)
      const tn = tonightStatus(r, { openNow: open, opensTonight: !!r.hours && clubOpensOn(r.hours, r.open_days, dow) === true })
      return { r, tn, k: tn.kind === "open" ? 0 : tn.kind === "opens" ? 1 : 2 }
    }
    const ranked = pool.map(rank).sort((a, b) => a.k - b.k)
    const pick = ranked.slice(0, 4)
    const hints: Record<number, string> = {}
    for (const x of pick) if (x.tn.kind === "opens" && x.tn.at) hints[x.r.id] = t("tonightPass.opensAt").replace("{time}", x.tn.at)
    setRelated(pick.map((x) => x.r))
    setRelatedHints(hints)
    setRelatedTonight(pick.filter((x) => x.k < 2).length >= 2)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relatedPool])
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [liveCheckins, setLiveCheckins] = useState(0)
  const [liveRow, setLiveRow] = useState<LiveStatus>({ live_status: club.live_status ?? null, live_status_updated_at: club.live_status_updated_at ?? null })
  const [userId, setUserId] = useState<string | null>(null)
  type LiveNote = { id: number; note: string; note_created_at: string; upvotes: number; downvotes: number; myVote: 1 | -1 | 0; reported: boolean }
  const [liveNotes, setLiveNotes] = useState<LiveNote[]>([])
  // Si hay muchas notas se puede ocultar el bloque entero (lo pidió Jordi): se recuerda por club
  // mientras dure la pestaña, no hace falta que sea permanente entre visitas.
  const [notesHidden, setNotesHidden] = useState(false)
  // La hora depende del momento en que se mira: se calcula tras montar para que el HTML del
  // servidor y el del navegador coincidan.
  const [openNow, setOpenNow] = useState<boolean | null>(null)
  const [now, setNow] = useState<number | null>(null)

  // Solo enlaces de venta de entradas. Antes caía a la web oficial y "Comprar entradas" salía en
  // locales que no venden nada.
  const ticketUrl: string | null = safeUrl(club.tickets_url || club.ticket_url || club.entradas_url)
  const website: string | null = socialUrl("website", club.website)
  const instagram: string | null = club.instagram || club.instagram_url || null
  const displayRating: number | null = club.google_rating || club.rating || null
  const reviewCount: number | null = club.google_review_count || club.review_count || club.reviews_count || null
  // El aforo ya no se enseña (26/11/2026): casi ningún local lo tenía y no ayudaba a decidir.
  const capacity: number | null = null
  const minAge = club.min_age || club.edad_minima || club.age_min || null
  const hasCoords = !!club.latitude && !!club.longitude

  const trackClick = (eventType: string, meta?: Record<string, unknown>) => track(eventType, { itemType: "club", itemId: club.id, itemName: club.name, meta })

  // false solo cuando se sabe con certeza que el club no abre esta noche (por open_days o por los
  // días de su horario) — null (sin datos para saberlo) no bloquea nada, igual que en el resto de
  // sitios donde se usa clubOpensOn.
  // «Cerrado temporalmente» (30/10/2026): la ficha sigue visible, pero nunca sale como abierta.
  const tempClosed = club.temporarily_closed === true
  // «Hoy cerramos» (aviso del dueño, supabase/60) también cuenta como que esta noche no abre.
  const opensTonight = !tempClosed && !isClosedTonight(club.schedule_notices) && clubOpensOn(club.hours, club.open_days, madridClock().dow) !== false

  // Pase de esta noche (27/11/2026): abierto / abre a las… con cuenta atrás / hoy no abre. Se recalcula cada minuto.
  const [tonight, setTonight] = useState<Tonight | null>(null)
  useEffect(() => {
    const calc = () => (tempClosed ? false : effectiveOpenNow(club))
    const refresh = () => {
      const open = calc()
      setOpenNow(open)
      setNow(Date.now())
      setTonight(tonightStatus(club, { openNow: open, opensTonight }))
    }
    refresh()
    const id = setInterval(refresh, 60000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [club.hours, club.open_days, club.schedule_notices, tempClosed])

  useEffect(() => {
    trackClick("page_view")

    // Parecidos: mismo barrio y mismo estilo, con buena nota (antes, 3 al azar de la tabla).
    const loadRelated = async () => {
      const fields = "id, name, slug, image, neighborhood, music, rating, google_rating, temporarily_closed, city, latitude, longitude, hours, open_days"
      // Página a página: entre Barcelona y Madrid hay más de 1.000 locales y una sola consulta se cortaría sin avisar.
      const ask = (cols: string) => selectAllPages((from, to) => supabase.from("clubs").select(cols).eq("hidden", false).neq("id", club.id).order("id").range(from, to))
      let { data, error } = await ask(fields)
      if (error) ({ data, error } = await ask("*"))
      if (!data) return
      // Solo parecidos de la misma ciudad (Fase E): un club de Madrid no recomienda uno de Barcelona ni al revés.
      const myCity = cityOfClub(club)
      data = (data as any[]).filter((r) => cityOfClub(r) === myCity)
      const myMusic = String(club.music || "").toLowerCase().split(/[,/]/).map((m: string) => m.trim()).filter(Boolean)
      const score = (r: any) => {
        const rating = Number(r.google_rating || r.rating || 0)
        let points = rating >= 4 ? rating : rating >= 3.5 ? rating / 2 : 0
        if (club.neighborhood && r.neighborhood === club.neighborhood) points += 3
        const theirMusic = String(r.music || "").toLowerCase()
        if (myMusic.some((m: string) => theirMusic.includes(m))) points += 2
        if (r.image) points += 1
        return points
      }
      const best = [...data].filter((r: any) => r.temporarily_closed !== true).sort((a, b) => score(b) - score(a)).slice(0, 12)
      setRelatedPool(best)
    }

    // Notas de check-in de las últimas 6 h: lo único realmente "en directo" de la ficha.
    // Se consulta club_checkins directamente (no la vista club_live_notes) porque aquí sí
    // necesitamos el id de cada check-in para poder votar y denunciar su nota.
    const loadLiveNotes = async (uid: string | null) => {
      const { data } = await supabase
        .from("club_checkins")
        .select("id, note, note_created_at")
        .eq("club_id", club.id)
        .not("note", "is", null)
        .order("note_created_at", { ascending: false })
        .limit(8)
      if (!data) return
      const sixHoursAgo = Date.now() - 6 * 60 * 60 * 1000
      const fresh = data.filter((n) => n.note_created_at && new Date(n.note_created_at).getTime() > sixHoursAgo)
      setLiveNotes(fresh.map((n) => ({ ...n, upvotes: 0, downvotes: 0, myVote: 0, reported: false })))

      // Votos y denuncias ya hechas: aparte y en try/catch porque las tablas
      // club_checkin_votes/club_checkin_reports aún no existen (SQL pendiente de ejecutar) — si
      // fallan, las notas se ven igual, solo sin los contadores todavía.
      if (!fresh.length) return
      try {
        const ids = fresh.map((n) => n.id)
        const { data: votes } = await supabase.from("club_checkin_votes").select("checkin_id, user_id, vote").in("checkin_id", ids)
        const { data: myReports } = uid
          ? await supabase.from("club_checkin_reports").select("checkin_id").eq("reporter_id", uid).in("checkin_id", ids)
          : { data: null }
        setLiveNotes((prev) =>
          prev.map((n) => {
            const forNote = (votes || []).filter((v) => v.checkin_id === n.id)
            const mine = uid ? forNote.find((v) => v.user_id === uid) : undefined
            return {
              ...n,
              upvotes: forNote.filter((v) => v.vote === 1).length,
              downvotes: forNote.filter((v) => v.vote === -1).length,
              myVote: mine ? mine.vote : 0,
              reported: !!myReports?.some((r) => r.checkin_id === n.id),
            }
          })
        )
      } catch {}
    }

    const loadUser = async () => {
      const { data } = await supabase.auth.getUser()
      const uid = data.user?.id ?? null
      setUserId(uid)
      return uid
    }

    supabase.rpc("club_live_checkins", { p_club_id: club.id }).then(({ data }) => {
      if (typeof data === "number") setLiveCheckins(data)
    })
    if (!limits.hidden.includes("live_status"))
      supabase
        .from("clubs")
        .select("live_status, live_status_updated_at")
        .eq("id", club.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) setLiveRow(data as LiveStatus)
        })
    if (!initialRelated) loadRelated()
    loadUser().then(loadLiveNotes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [club.id])

  const handleNoteVote = async (noteId: number, vote: 1 | -1) => {
    if (!userId) {
      toast(t("clubPage.loginToVote"))
      return
    }
    const target = liveNotes.find((n) => n.id === noteId)
    if (!target) return
    const newVote = target.myVote === vote ? 0 : vote
    // Optimista: se actualiza ya en pantalla y se intenta guardar después.
    setLiveNotes((prev) =>
      prev.map((n) => {
        if (n.id !== noteId) return n
        let upvotes = n.upvotes
        let downvotes = n.downvotes
        if (n.myVote === 1) upvotes--
        if (n.myVote === -1) downvotes--
        if (newVote === 1) upvotes++
        if (newVote === -1) downvotes++
        return { ...n, upvotes, downvotes, myVote: newVote }
      })
    )
    try {
      if (newVote === 0) {
        await supabase.from("club_checkin_votes").delete().eq("checkin_id", noteId).eq("user_id", userId)
      } else {
        await supabase.from("club_checkin_votes").upsert({ checkin_id: noteId, user_id: userId, vote: newVote }, { onConflict: "checkin_id,user_id" })
      }
    } catch {
      // Sin la tabla todavía (SQL pendiente) el voto se queda solo en pantalla hasta recargar.
    }
  }

  const handleNoteReport = async (noteId: number) => {
    if (!userId) {
      toast(t("clubPage.loginToVote"))
      return
    }
    if (!window.confirm(t("clubPage.noteReportConfirm"))) return
    setLiveNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, reported: true } : n)))
    try {
      await supabase.from("club_checkin_reports").insert({ checkin_id: noteId, reporter_id: userId })
    } catch {}
    toast(t("clubPage.noteReported"))
  }

  const shareClub = async () => {
    const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> }
    // Canal con el que se comparte: el menú de compartir del móvil o el enlace copiado (Admin › Datos › Clics).
    trackClick("share_click", { channel: typeof nav.share === "function" ? "native" : navigator.clipboard ? "copy" : "none" })
    const url = window.location.href
    if (nav.share) {
      try {
        await nav.share({ title: club.name, text: t("clubPage.shareText").replace("{name}", club.name), url })
      } catch {
        /* el usuario canceló */
      }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url)
      toast(t("clubPage.linkCopied"))
    }
  }

  const directionsUrl = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${club.latitude},${club.longitude}`
    : club.address
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${club.address} ${club.name}`)}`
    : null

  // ---- Estado de esta noche: solo datos reales ----
  // 04/12/2026: el estado que marca el dueño se pide al abrir la ficha (la página está en caché 6 h y el estado dura 4).
  const liveAge = liveRow.live_status_updated_at ? Date.now() - new Date(liveRow.live_status_updated_at).getTime() : Infinity
  const liveStatusAgeMs = liveAge
  const LIVE_LABELS: Record<string, string> = {
    tranquilo: t("clubPage.vibeQuiet"),
    animado: t("clubPage.vibeBusy"),
    lleno: t("clubPage.vibeFull"),
  }
  const isLiveStatus = !!(liveRow.live_status && LIVE_LABELS[liveRow.live_status] && liveStatusAgeMs < LIVE_STATUS_MAX_AGE_MS)
  const fromCheckins = !isLiveStatus && liveCheckins >= CHECKINS_MIN_FOR_LIVE
  const vibe = isLiveStatus
    ? LIVE_LABELS[liveRow.live_status as string]
    : fromCheckins
    ? liveCheckins >= CHECKINS_FOR_FULL
      ? LIVE_LABELS.lleno
      : LIVE_LABELS.animado
    : null
  const liveDetail = isLiveStatus
    ? t("clubPage.liveFromVenue").replace("{min}", String(Math.max(1, Math.round(liveStatusAgeMs / 60000))))
    : fromCheckins
    ? t("clubPage.liveFromCheckins").replace("{n}", String(liveCheckins))
    : null
  const vibeLevel = isLiveStatus ? (liveRow.live_status as string) : fromCheckins ? (liveCheckins >= CHECKINS_FOR_FULL ? "lleno" : "animado") : null

  // ---- Próxima noche del club ----
  const nextEvent =
    now && clubEvents?.length
      ? [...clubEvents]
          .filter((ev) => {
            const d = ev?.date || ev?.event_date
            return d && new Date(d).getTime() + 12 * 3600 * 1000 > now
          })
          .sort((a, b) => new Date(a.date || a.event_date).getTime() - new Date(b.date || b.event_date).getTime())[0]
      : null
  const nextEventDate = nextEvent
    ? cap(new Date(`${String(nextEvent.date || nextEvent.event_date).slice(0, 10)}T12:00:00`).toLocaleDateString(toDateLocale(locale), { weekday: "long", day: "numeric", month: "long" }))
    : null

  const hasNights = clubEvents && clubEvents.length > 0
  const hasSessions = clubSessions && clubSessions.length > 0

  // Características: ver club/ClubFeatures (incluye el futbolín/billar, que antes no salía, y los
  // interruptores para editarlas desde aquí si eres admin).
  const featureCount = activeFeatureCount(club, capacity)

  // Antes esta lista repetía, como pregunta/respuesta, exactamente los mismos datos que ya se ven
  // arriba en "Datos prácticos" (precio, horario, edad, aforo) y en las características (dress
  // code, reserva de mesas, VIP, fumadores, futbolín): un "FAQ" que no añadía nada, solo
  // reformulaba lo que el usuario ya había leído dos secciones antes. Lo único que de verdad no
  // está en ningún otro sitio de la ficha es la promo del día y las condiciones de entrada
  // gratuita, así que son las únicas que quedan aquí.
  const faqs = [
    club.discount_info && { q: t("clubPage.faqPromoQ"), a: tr.discount_info ?? club.discount_info },
    club.free_entry_info && { q: t("clubPage.faqFreeQ"), a: tr.free_entry_info ?? club.free_entry_info },
    // Preguntas que escribe el propio local en /mi-club (28/11/2026, supabase/141), tal cual las escribe.
    ...parseOwnerFaq(club.owner_faq),
  ].filter(Boolean) as { q: string; a: string }[]

  // Con plan, solo las fotos que incluye (el dueño las sigue viendo y ordenando todas al editar: ClubGallery usa `edit.gallery`).
  const galleryImages: string[] = limitPhotos(
    (Array.isArray(club.gallery) ? club.gallery : Array.isArray(club.images) ? club.images : [club.image_2, club.image_3, club.image_4]).filter(
      (src: unknown): src is string => typeof src === "string" && src.length > 0,
    ),
    limits.maxPhotos,
  )
  // Sin repetidas: las fichas que rellenó Google guardan la portada también como primera foto de la galería (19/11/2026).
  const allImages = Array.from(new Set([club.image, ...galleryImages].filter(Boolean))) as string[]

  const tabs: { key: Tab; label: string }[] = [
    { key: "about", label: t("clubPage.tabAbout") },
    ...(hasSessions ? [{ key: "sessions" as Tab, label: t("clubPage.tabSessions") }] : []),
    ...(hasNights ? [{ key: "nights" as Tab, label: t("clubPage.tabNights") }] : []),
    // Opiniones (25/10/2026): las de Noctua y, debajo, las de Google (antes al final de la página).
    { key: "reviews", label: t("clubPage.tabReviews") },
  ]

  // Qué pestañas abre la gente (26/10/2026): se ve en Admin › Visitas, en el recorrido de cada visita.
  const openTab = (tab: Tab) => {
    setActiveTab(tab)
    if (tab !== activeTab) track("tab_open", { itemType: "club", itemId: club.id, itemName: club.name, meta: { tab } })
  }

  const goToTab = (tab: Tab) => {
    openTab(tab)
    document.getElementById("club-content")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  // «Sobre»: en el móvil, 4 líneas y «Leer más» si hay bastante texto; el texto entero sigue en el HTML.
  // Sin descripción escrita se enseña un resumen con los datos del local; en inglés, alemán, francés e italiano, en su idioma.
  const summary = isIntlLang(locale) ? intlClubSummary(locale, club) : clubSummary(club)
  const descText = String(club.description || "").trim()
  const canCollapse = !isAdmin && (club.description ? descText.length : summary.length) > 200

  // Botones de acción (04/11/2026, ver .act en globals.css): una acción principal blanca (Entradas o, si no
  // hay, Cómo llegar) y el resto secundarios con el icono en el color de su función. Antes eran un
  // recuadro oscuro (o violeta) que se camuflaba con la tarjeta.
  const secondaryBtn =
    "act flex items-center justify-center gap-2 rounded-ctl px-5 py-3.5 text-sm font-semibold"
  // Botón cuadrado solo con icono. Antes se hacía con secondaryBtn + "px-0", pero el px-5 de
  // secondaryBtn ganaba y el icono se quedaba en 2 px de ancho: en el móvil se veía un punto.
  const iconBtn =
    "act act-solo flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl"
  const primaryBtn =
    "act act-primary flex items-center justify-center gap-2 rounded-ctl px-6 py-3.5 text-sm font-semibold"
  const ticketsTone = "act-tickets"
  const routeTone = "act-route"

  return (
    <ClubPlanProvider clubId={club.id} enabled={isOwnerOnly}>
    <main className="ficha relative min-h-screen bg-night pb-28 text-ink lg:pb-16">
      {/* PORTADA (28/11/2026): las fotos en grande arriba (ClubGallery «hero»: carrusel a todo el ancho en el móvil, mosaico en
          ordenador) y el nombre DEBAJO, sobre fondo limpio. Antes la foto era pequeña, centrada sobre un fondo desenfocado, con el
          texto encima y un degradado oscuro; las demás fotos iban en una tira de miniaturas más abajo. */}
      <section className="relative">
        {/* Cerrado temporalmente (30/10/2026): banda ámbar a primera vista (no es un popup). */}
        {tempClosed && (
          <div className="flex items-center justify-center gap-2 bg-warn px-4 py-2.5 text-center text-sm font-bold text-night" role="status">
            <Icon name="hourglass" className="h-4 w-4 shrink-0" />
            {t("clubPage.tempClosed")}
          </div>
        )}
        <div className={`relative ${tempClosed ? "[&_img]:opacity-60 [&_img]:grayscale" : ""}`}>
          <ClubGallery
            hero
            images={allImages}
            fallback={FALLBACK_CLUB_IMAGE}
            name={club.name}
            edit={{ table: "clubs", id: club.id, bucket: "club-photos", gallery: Array.isArray(club.gallery) ? club.gallery : [] }}
          />
          <InlineEditImage table="clubs" id={club.id} field="image" bucket="club-images" label="Cambiar foto" />
        </div>

        <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 sm:pt-6">
              {(club.trending || club.sold_out || club.verified) && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {club.verified && (
                    <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-ink">
                      <Icon name="check" className="h-3 w-3 text-brand-soft" /> {t("clubPage.verified")}
                    </span>
                  )}
                  {club.trending && (
                    <span className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-ink">
                      <Icon name="flame" className="h-3 w-3 text-warn" /> {t("club.trending")}
                    </span>
                  )}
                  {club.sold_out && (
                    <span className="flex items-center gap-1.5 rounded-full border border-red-400/30 bg-red-400/15 px-2.5 py-1 text-[11px] font-semibold text-red-200">
                      <Icon name="ban" className="h-3 w-3" /> {t("club.sold_out")}
                    </span>
                  )}
                </div>
              )}

              <p className="text-[13px] font-semibold text-brand-soft empty:hidden sm:text-sm">
                <InlineEditText table="clubs" id={club.id} field="music" value={isAdmin ? club.music : ct.music(club.music)} emptyLabel="añadir estilo musical" />
              </p>
              <h1 className="font-display mt-0.5 break-words text-[2rem] leading-[1.04] text-ink sm:text-5xl lg:text-6xl">
                <InlineEditText table="clubs" id={club.id} field="name" value={club.name} />
              </h1>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] sm:text-sm">
                <span className="flex items-center gap-1.5 text-zinc-200">
                  <Icon name="map" className="h-4 w-4 text-zinc-400" />
                  {club.neighborhood ? (
                    <Link href={areaHref(club.neighborhood)} className="underline decoration-white/25 underline-offset-4 transition hover:text-ink hover:decoration-white">
                      {club.neighborhood}
                    </Link>
                  ) : (
                    otherCityName(club) || "Barcelona"
                  )}
                </span>
                {displayRating && (
                  <button type="button" onClick={() => goToTab("reviews")} className="flex items-center gap-1.5 text-zinc-200 hover:underline">
                    <Stars rating={displayRating} />
                    <span className="font-semibold text-ink">{Number(displayRating).toFixed(1)}</span>
                    {reviewCount ? <span className="text-zinc-400">({reviewCount.toLocaleString("es-ES")})</span> : null}
                  </button>
                )}
                {/* «Abierto ahora / Cerrado ahora» se ha ido al pase de esta noche, justo debajo (27/11/2026). */}
              </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {tempClosed && (
          <div className="mt-4 flex max-w-2xl items-start gap-3 rounded-card border border-warn/50 bg-warn/[0.14] px-4 py-3" role="note">
            <Icon name="hourglass" className="mt-0.5 h-5 w-5 shrink-0 text-warn" />
            <div>
              <p className="text-base font-bold text-warn">{t("clubPage.tempClosed")}</p>
              <p className="mt-1 text-sm leading-relaxed text-zinc-100">{t("clubPage.tempClosedNote")}</p>
            </div>
          </div>
        )}
        {/* Avisos del dueño: «hoy cerramos», horario especial, próximos cierres (supabase/60). */}
        {!tempClosed && <ClubNotices notices={club.schedule_notices} />}
      </div>

      {/* HISTORIAS (28/11/2026): fotos de las últimas 24 h que sube el local desde /mi-club. */}
      <ClubStoriesBar clubId={club.id} name={club.name} image={club.image || null} />

      {/* PROMO FLASH (28/11/2026): lo que el local publica solo para esta noche desde /mi-club. */}
      <FlashPromo text={club.flash_promo} night={club.flash_promo_night} />

      {/* PASE DE ESTA NOCHE (27/11/2026): sustituye a la tarjeta Música / Precio / Edad mínima (la música ya sale encima del
          nombre) y a la línea «Abierto / Cerrado ahora» de la portada. Precio y edad se siguen editando aquí con el lápiz. */}
      {/* 27/11/2026: ocupa todo el ancho, alineado con el horario de debajo; en PC los botones van en columna a la derecha. */}
      <section ref={passRef} className="mx-auto mt-4 max-w-6xl px-4 sm:px-6">
        <div className="tp-wrap">
          <TonightPass
            tonight={tonight}
            price={
              club.price || isAdmin
                ? isAdmin
                  ? <InlineEditText table="clubs" id={club.id} field="price" value={club.price} emptyLabel="añadir precio" />
                  : priceT.translated ? priceT.text : tr.price ?? club.price
                : null
            }
            minAge={
              minAge || isAdmin
                ? isAdmin
                  ? <>+<InlineEditText table="clubs" id={club.id} field="age_min" value={minAge ? String(minAge) : ""} emptyLabel="edad" /></>
                  : `+${minAge}`
                : null
            }
            phone={club.phone}
            directionsUrl={directionsUrl}
            ticketUrl={ticketHref(ticketUrl) ?? null}
            onCall={() => trackClick("phone_click")}
            onRoute={() => trackClick("directions_click")}
            onTicket={() => ticketUrl && trackClick("tickets_click", { host: outboundHost(ticketUrl) })}
            vibe={vibe && vibeLevel ? { level: vibeLevel, label: vibe, detail: liveDetail } : null}
          />
        </div>
      </section>

      {/* CÓDIGO NOCTUA (28/11/2026): la promo del local solo para la gente de Noctua, justo debajo del pase de esta noche. */}
      <NoctuaPromo clubId={club.id} slug={club.slug} />
      {/* LISTA NOCTUA (28/11/2026): lista de invitados del local; se apunta la gente de Noctua y el local marca quién entra. */}
      <GuestList clubId={club.id} slug={club.slug} />

      {/* HORARIO (12/11/2026): bolitas con los días que abre y, debajo, las horas. Antes era una celda más de los datos prácticos. */}
      {typeof club.hours === "string" && club.hours.trim() && <ClubHoursWeek clubId={club.id} hours={club.hours} openDays={club.open_days} isAdmin={isAdmin} />}

      {/* ESTA NOCHE (solo con datos reales: el local o check-ins de las últimas horas) y PRÓXIMA NOCHE */}
      {/* 04/12/2026: «tranquilo / animado / lleno» ha subido al pase de esta noche; aquí quedan las notas de la gente. */}
      {((liveNotes.length > 0 && !notesHidden) || nextEvent) && (
        <section className="mx-auto mt-3 max-w-6xl space-y-3 px-4 sm:px-6">
          {liveNotes.length > 0 && !notesHidden && (
            <div className="rounded-card border border-open/25 bg-open/[0.06] p-4 sm:p-5">
              {liveNotes.length > 0 && !notesHidden && (
                <div>
                  <div className="flex items-center justify-end">
                    <button
                      onClick={() => setNotesHidden(true)}
                      aria-label={t("clubPage.notesHide")}
                      className="-m-1.5 rounded-full p-1.5 text-zinc-500 transition hover:bg-white/5 hover:text-ink"
                    >
                      <Icon name="close" className="h-4 w-4" />
                    </button>
                  </div>
                  <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${liveNotes.length > 4 ? "max-h-[420px] overflow-y-auto pr-1" : ""}`}>
                    {liveNotes.map((n) => {
                      const mins = Math.max(0, Math.round((Date.now() - new Date(n.note_created_at).getTime()) / 60000))
                      const ago = mins < 1 ? t("clubPage.justNow") : mins < 60 ? t("clubPage.minAgo").replace("{n}", String(mins)) : t("clubPage.hoursAgo").replace("{n}", String(Math.round(mins / 60)))
                      return (
                        <blockquote key={n.id} className="rounded-ctl border border-white/10 bg-night/40 p-4">
                          <p className="text-sm leading-relaxed text-ink">“{n.note}”</p>
                          <footer className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-zinc-400">
                              {t("clubPage.noteFromDoor")} · {ago}
                            </span>
                            <span className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleNoteVote(n.id, 1)}
                                aria-label={t("clubPage.noteUpvote")}
                                className={`flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition ${
                                  n.myVote === 1 ? "border-open/50 bg-open/15 text-open" : "border-white/10 text-zinc-400 hover:text-ink"
                                }`}
                              >
                                <Icon name="thumbsUp" className="h-3.5 w-3.5" />
                                {n.upvotes > 0 && n.upvotes}
                              </button>
                              <button
                                onClick={() => handleNoteVote(n.id, -1)}
                                aria-label={t("clubPage.noteDownvote")}
                                className={`flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition ${
                                  n.myVote === -1 ? "border-red-500/50 bg-red-500/15 text-red-400" : "border-white/10 text-zinc-400 hover:text-ink"
                                }`}
                              >
                                <Icon name="thumbsDown" className="h-3.5 w-3.5" />
                                {n.downvotes > 0 && n.downvotes}
                              </button>
                              {n.reported ? (
                                <span className="text-[11px] text-zinc-500">{t("clubPage.noteReportedShort")}</span>
                              ) : (
                                <button
                                  onClick={() => handleNoteReport(n.id)}
                                  aria-label={t("clubPage.noteReport")}
                                  className="rounded-full border border-white/10 p-1.5 text-zinc-500 transition hover:border-red-500/40 hover:text-red-400"
                                >
                                  <Icon name="flag" className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </span>
                          </footer>
                        </blockquote>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {nextEvent && (
            <button
              onClick={() => goToTab("nights")}
              className="flex w-full items-center justify-between gap-4 rounded-card border border-white/10 bg-surface p-3.5 text-left transition hover:border-white/20 sm:p-4"
            >
              <span className="min-w-0">
                <span className="block text-[11px] text-zinc-400 sm:text-xs">{t("clubPage.nextNight")}</span>
                <span className="mt-0.5 block truncate text-[15px] font-semibold text-ink">{nextEvent.name || nextEvent.title || club.name}</span>
                {nextEventDate && <span className="block text-[13px] text-zinc-300">{nextEventDate}</span>}
              </span>
              <Icon name="arrow" className="h-5 w-5 shrink-0 text-muted" />
            </button>
          )}
        </section>
      )}

      <section id="club-content" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-4 sm:px-6 lg:pt-8">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-8">
          {/* ACCIONES — en el móvil «contents» las reparte en la misma rejilla que el contenido: guardar,
              asistiré y check-in van justo bajo los datos (antes, al final de la página) y el resto
              (¿no te dejan entrar?, redes, avisar de un error) después del contenido. En escritorio
              forman la columna fija de la derecha. Los botones se montan una sola vez. */}
          <div className="contents lg:col-start-3 lg:row-start-1 lg:block lg:space-y-4 lg:self-start lg:sticky lg:top-24">
            <div className="order-1 rounded-card border border-white/10 bg-surface p-3 sm:p-4">
              {/* 07/12/2026: «Entradas» y «Cómo llegar» ya están en el pase de esta noche (arriba, en la columna de la derecha en
                  PC) y aquí salían otra vez. Queda solo Compartir, que no está en el pase. */}
              <div className="mb-3 hidden lg:block">
                <button type="button" onClick={shareClub} className={`${secondaryBtn} act-share w-full !py-3`}>
                  <Icon name="share" className="h-4 w-4" /> {t("clubPage.share")}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <FavoriteButton itemType="club" itemId={club.id} variant="tile" />
                <AttendanceButton itemType="club" itemId={club.id} title={club.name} variant="tile" disabled={!opensTonight} />
                <CheckInButton clubId={club.id} latitude={club.latitude} longitude={club.longitude} variant="tile" />
              </div>
              {/* El botón Llamar de aquí se quitó el 27/11/2026: ya está en el pase de esta noche. */}
            </div>

            <div className="order-3 rounded-card border border-white/10 bg-surface p-4">
              <NearbyVenuesSheet
                compact
                excludeClubId={club.id}
                venueType="club"
                venueId={club.id}
                name={club.name}
                latitude={club.latitude}
                longitude={club.longitude}
              />
              <SocialLinks
                table="clubs"
                id={club.id}
                instagram={instagram}
                tiktok={club.tiktok}
                // X (SQL 145): solo cuando la columna ya existe, para no guardar en una que falte.
                twitter={club.twitter}
                xEnabled={"twitter" in club}
                website={club.website}
                showWebsite
                // Enlace de compra de entradas (12/11/2026): el admin o el dueño lo ponen aquí; con enlace, la ficha
                // enseña el botón «Entradas» y cada clic se anota (Admin › Datos › Clics) para hablar luego con el local.
                editExtras={[
                  { field: "tickets_url", label: "Entradas", value: club.tickets_url, placeholder: "https://… enlace de compra" },
                  // Teléfono (SQL 131): solo cuando la columna ya existe, para no guardar en una que falte.
                  ...("phone" in club ? [{ field: "phone", label: "Teléfono", value: club.phone, placeholder: "+34 932 07 20 52" }] : []),
                ]}
                onClick={(k) => trackClick(k, k === "website_click" ? { host: outboundHost(website) } : undefined)}
                className="mt-4"
              />
              <a
                href={"/contact?type=report_issue&subject=" + encodeURIComponent("Reporte: " + club.name)}
                className="mt-3 flex items-center justify-center gap-2 text-xs font-semibold text-zinc-400 transition hover:text-ink"
              >
                <Icon name="flag" className="h-3.5 w-3.5" /> {t("clubPage.report")}
              </a>
            </div>

            {hasCoords && (
              <a
                href={directionsUrl || undefined}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackClick("directions_click")}
                className="group hidden w-full overflow-hidden rounded-card border border-white/10 bg-surface text-left lg:block"
              >
                <div className="pointer-events-none h-40">
                  <ClubMap latitude={club.latitude} longitude={club.longitude} name={club.name} />
                </div>
                <span className="flex items-center justify-between px-5 py-4 text-sm font-semibold text-ink">
                  {t("clubPage.mapAndTransport")} <Icon name="arrow" className="h-4 w-4 text-muted" />
                </span>
              </a>
            )}
          </div>

          {/* COLUMNA PRINCIPAL */}
          <div className="order-2 flex min-w-0 flex-col gap-4 lg:col-span-2 lg:col-start-1 lg:row-start-1 lg:gap-6">
            {/* REGISTRO: solo lo ve quien no tiene sesión (ver JoinNoctuaCard). En su mismo hueco, quien
                acaba de crear la cuenta ve el primer reto (ver WelcomeChallenge). */}
            <div className="-mx-4 sm:-mx-6 [&>section]:mt-0 empty:hidden">
              <JoinNoctuaCard kind="club" itemId={club.id} name={club.name} />
              <WelcomeChallenge />
            </div>

            {/* Sin descripción escrita: un resumen con los datos reales del local (ver lib/clubSummary),
                para que la ficha tenga texto propio en el HTML que lee Google. Está en español,
                el idioma del sitio para Google; el admin sigue viendo el campo para escribir una.
                En el móvil se enseñan unas líneas y «Leer más» (el texto entero sigue en el HTML). */}
            <Panel>
              <PanelTitle>{t("clubPage.about").replace("{name}", club.name)}</PanelTitle>
              <p className={`text-[15px] leading-relaxed text-zinc-200 sm:text-base ${canCollapse && !aboutOpen ? "line-clamp-4 lg:line-clamp-none" : ""}`}>
                {club.description || isAdmin ? (
                  <InlineEditText table="clubs" id={club.id} field="description" value={isAdmin ? club.description : tr.description ?? club.description} multiline emptyLabel="añadir descripción" />
                ) : (
                  summary
                )}
              </p>
              {!club.description && isAdmin && (
                <p className="mt-3 text-xs leading-relaxed text-zinc-500">Sin descripción, el público ve: {summary}</p>
              )}
              {/* Desde el 06/11/2026 una descripción escrita se enseña sola: ya no se le añade debajo el resumen
                  automático (antes salía un segundo párrafo con los datos del local si la descripción era corta). */}
              {canCollapse && (
                <button
                  type="button"
                  onClick={() => setAboutOpen((v) => !v)}
                  aria-expanded={aboutOpen}
                  className="mt-2 text-sm font-semibold text-brand-soft hover:underline lg:hidden"
                >
                  {aboutOpen ? t("clubPage.readLess") : t("clubPage.readMore")}
                </button>
              )}
            </Panel>

            {/* FOTOS (28/11/2026): su propia sección, con las fotos en grande, debajo de la descripción. La portada va arriba. */}
            <ClubGallery strip images={allImages} coverAbove name={club.name} />

            <div role="tablist" className="scrollbar-none sticky top-[72px] z-20 sm:top-20 -mx-4 flex gap-2 overflow-x-auto bg-night/95 px-4 py-2.5 backdrop-blur sm:mx-0 sm:px-0">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  role="tab"
                  aria-selected={activeTab === tab.key}
                  onClick={() => openTab(tab.key)}
                  className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition sm:px-5 sm:py-2.5 sm:text-sm ${
                    activeTab === tab.key ? "bg-ink text-night" : "border border-transparent bg-[#23202d] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[#2c2937]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === "about" && (
              <div className="flex flex-col gap-4 lg:gap-6">
                {/* «Antes de ir» (club/ClubInsider) ya no sale en la ficha (03/11/2026: «lo quitamos»). El
                    componente, las columnas de supabase/52 y lib/clubInsider.ts siguen en el proyecto por si
                    se recupera: basta con volver a poner <ClubInsider club={club} /> aquí. */}
                {/* Precios (04/12/2026, SQL 156): copas, botellas, shishas y servicios que pone el propio local en /mi-club. */}
                {parsePriceList(club.price_list).length > 0 && (
                  <Panel>
                    <PanelTitle>{t("clubPage.pricesTitle")}</PanelTitle>
                    <ClubPriceList items={parsePriceList(club.price_list)} />
                  </Panel>
                )}

                {(featureCount > 0 || isAdmin) && (
                  <Panel>
                    <PanelTitle>{t("clubPage.features")}</PanelTitle>
                    <ClubFeatures club={club} capacity={capacity} isAdmin={isAdmin} />
                  </Panel>
                )}

                {/* Normas swinger: solo si el club está marcado como tal Y tiene texto puesto desde
                    /admin (campo swinger_rules). Si está marcado pero sin normas escritas, no se
                    enseña ningún bloque vacío. */}
                {!!club.swinger_friendly && !!club.swinger_rules && (
                  <Panel className="border-brand/30 bg-brand/[0.05]">
                    <div className="flex items-center gap-3">
                      <Icon name="shield" className="h-5 w-5 shrink-0 text-brand-soft" />
                      <PanelTitle>{t("clubPage.swingerRulesTitle")}</PanelTitle>
                    </div>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-200">{club.swinger_rules}</p>
                  </Panel>
                )}

                <Panel>
                  <PanelTitle>{t("clubPage.getThereBack")}</PanelTitle>
                  <ClubTransport club={club} />
                </Panel>

                {hasCoords && (
                  <Panel>
                    <NearbyEssentials latitude={Number(club.latitude)} longitude={Number(club.longitude)} />
                  </Panel>
                )}

                {faqs.length > 0 && (
                  <Panel>
                    <PanelTitle>{t("clubPage.faq")}</PanelTitle>
                    <div className="divide-y divide-white/10">
                      {faqs.map((f, i) => (
                        <div key={i} className="py-3">
                          <button
                            onClick={() => setOpenFaq(openFaq === i ? null : i)}
                            aria-expanded={openFaq === i}
                            className="flex w-full items-center justify-between gap-4 text-left"
                          >
                            <span className="text-sm font-semibold text-ink">{f.q}</span>
                            <span className={`shrink-0 text-xl text-zinc-400 transition-transform ${openFaq === i ? "rotate-45" : ""}`}>+</span>
                          </button>
                          <p hidden={openFaq !== i} className="mt-2 text-sm leading-relaxed text-zinc-300">
                            {f.a}
                          </p>
                        </div>
                      ))}
                    </div>
                  </Panel>
                )}

              </div>
            )}

            {activeTab === "sessions" && hasSessions && (
              <div className="space-y-4">
                {clubSessions.map((session: any) => (
                  <Panel key={session.id}>
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-ctl">
                        {session.image ? (
                          <Image src={session.image} alt={session.name} fill sizes="96px" className="object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center border border-white/10 bg-white/5">
                            <Icon name="calendar" className="h-8 w-8 text-muted" />
                          </div>
                        )}
                        <InlineEditImage table="club_sessions" id={session.id} field="image" bucket="club-images" label="Cambiar" variant="thumb" />
                      </div>
                      <div className="min-w-0 flex-1">
                        {(session.day_of_week || isAdmin) && (
                          <span className="inline-block rounded-full bg-brand/15 px-3 py-1 text-xs font-semibold text-brand-soft">
                            <InlineEditText table="club_sessions" id={session.id} field="day_of_week" value={session.day_of_week} placeholder="Viernes" emptyLabel="día" />
                          </span>
                        )}
                        <h3 className="mt-2 text-lg font-semibold text-ink">
                          <InlineEditText table="club_sessions" id={session.id} field="name" value={session.name} />
                        </h3>
                        <div className="mt-2 flex flex-wrap gap-2 text-sm text-zinc-300">
                          {(session.music || isAdmin) && (
                            <span className="rounded-full border border-white/10 px-3 py-1">
                              <InlineEditText table="club_sessions" id={session.id} field="music" value={session.music} emptyLabel="música" />
                            </span>
                          )}
                          {(session.price || isAdmin) && (
                            <span className="rounded-full border border-white/10 px-3 py-1">
                              <InlineEditText table="club_sessions" id={session.id} field="price" value={session.price} emptyLabel="precio" />
                            </span>
                          )}
                          {(session.dresscode || isAdmin) && (
                            <span className="rounded-full border border-white/10 px-3 py-1">
                              {t("clubPage.fDresscode")}: <InlineEditText table="club_sessions" id={session.id} field="dresscode" value={session.dresscode} emptyLabel="vestimenta" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </Panel>
                ))}
              </div>
            )}

            {activeTab === "nights" && hasNights && (
              <Panel>
                <ClubNightsCalendar clubEvents={clubEvents} clubName={club.name} />
              </Panel>
            )}

            {activeTab === "reviews" && (
              <Panel>
                <ReviewsBlock
                  venueType="club"
                  venueId={club.id}
                  isOwner={!!userId && club.owner_user_id === userId}
                  google={
                    <ClubReviews
                      clubId={club.id}
                      rating={displayRating}
                      count={reviewCount}
                      embedded
                      mapsUrl={googleMapsReviewsUrl(club.name, club.address, club.google_place_id)}
                    />
                  }
                />
              </Panel>
            )}
          </div>
        </div>
      </section>

      {/* SIGUE EXPLORANDO (03/11/2026): lo que pasa después de leer la ficha. Locales parecidos con la
          misma tarjeta que el listado, lo que hay cerca, más del barrio y del estilo, y los accesos al
          mapa y a los esenciales. Cada toque se anota (related_click, nearby_click, next_click). */}
      {related.length > 0 && (
        <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6" aria-label={t("clubPage.related")}>
          {/* 12/11/2026: cuatro locales y «Ver todos». En PC, cuatro columnas y el botón arriba; en móvil, una fila que se
              desliza y que termina en una pieza «Ver todos los clubs». */}
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-ink sm:text-xl">{relatedTonight ? t("clubPage.relatedTonight") : t("clubPage.related")}</h2>
            <Link
              href="/clubs"
              onClick={() => track("related_click", { itemType: "club", itemId: club.id, itemName: club.name, meta: { to: "all" } })}
              className="group flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] py-1.5 pl-3.5 pr-3 text-xs font-semibold text-ink transition hover:border-white/30 hover:bg-white/10 sm:text-sm"
            >
              {t("home.seeAll")}
              <Icon name="arrow" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
          <ul className="scrollbar-none -mx-4 flex scroll-pl-4 snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {related.map((r) => (
              <li
                key={r.id}
                className="w-[58vw] max-w-[250px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                onClickCapture={() => track("related_click", { itemType: "club", itemId: club.id, itemName: club.name, meta: { to: r.name } })}
              >
                <ClubTile
                  name={r.name}
                  slug={r.slug}
                  music={r.music}
                  area={r.neighborhood || otherCityName(r)}
                  image={r.image}
                  rating={r.google_rating || r.rating || null}
                  temporarilyClosed={r.temporarily_closed === true}
                  hours={r.hours ?? null}
                  openDays={r.open_days ?? null}
                  tonightHint={relatedHints[r.id] ?? null}
                  ratio="aspect-[4/5] sm:aspect-[16/10] lg:aspect-[4/5]"
                />
              </li>
            ))}
            {/* Solo en móvil: la última pieza de la fila. En PC el enlace es el botón de arriba. */}
            <li className="w-[58vw] max-w-[250px] shrink-0 snap-start sm:hidden">
              <Link
                href="/clubs"
                onClick={() => track("related_click", { itemType: "club", itemId: club.id, itemName: club.name, meta: { to: "all" } })}
                className="group relative flex aspect-[4/5] flex-col items-center justify-center gap-3 overflow-hidden rounded-card border border-white/15 p-4 text-center transition hover:border-white/30"
                style={{ background: "radial-gradient(120% 90% at 50% 0%, #4b34b8 0%, #231a5e 52%, #120d33 100%)" }}
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#0a0910] shadow-[0_0_28px_rgba(160,139,255,.55)] transition-transform group-hover:translate-x-0.5">
                  <Icon name="arrow" className="h-5 w-5" />
                </span>
                <span className="font-display text-base leading-tight text-ink">{t("clubs.explore")}</span>
              </Link>
            </li>
          </ul>
        </section>
      )}

      <NextStepsRow kind="club" itemId={club.id} name={club.name} neighborhood={club.neighborhood} music={club.music} />

      <ClubsNudgeRow source="club_page" kinds={["map", "essentials"]} className="mt-6 max-w-6xl px-4 sm:px-6" />

      {/* BARRA FIJA EN MÓVIL — pegada abajo; la barra de navegación flotante, al aparecer, se coloca justo encima
          (lib/useDockLift.ts) en vez de taparla */}
      <div
        ref={actionBarRef}
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-night/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden ${passOnScreen && (directionsUrl || ticketUrl) ? "hidden" : ""}`}
      >
        <div className="mx-auto flex max-w-md items-center gap-2">
          {ticketUrl ? (
            <a href={ticketHref(ticketUrl)} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("tickets_click", { host: outboundHost(ticketUrl) })} className={`${primaryBtn} ${ticketsTone} flex-1 whitespace-nowrap !px-3 py-3`}>
              <Icon name="ticket" className="h-4 w-4" /> {t("clubPage.ticketsAdvance")}
            </a>
          ) : directionsUrl ? (
            <a href={directionsUrl} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("directions_click")} className={`${primaryBtn} ${routeTone} flex-1 py-3`}>
              <Icon name="map" className="h-4 w-4" /> {t("clubPage.directions")}
            </a>
          ) : null}
          {ticketUrl && directionsUrl && (
            <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className={`${iconBtn} ${routeTone}`} aria-label={t("clubPage.directions")}>
              <Icon name="map" className="h-5 w-5" />
            </a>
          )}
          <FavoriteButton itemType="club" itemId={club.id} variant="icon" />
          <button onClick={shareClub} className={`${iconBtn} act-share`} aria-label={t("clubPage.share")}>
            <Icon name="share" className="h-5 w-5" />
          </button>
        </div>
      </div>
    </main>
    </ClubPlanProvider>
  )
}
