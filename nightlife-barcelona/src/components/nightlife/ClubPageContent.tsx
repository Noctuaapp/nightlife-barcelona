"use client"

import { useDockLift } from "../../lib/useDockLift"
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import Link from "../system/CityLink"
import NextLink from "next/link"
import { cityOfClub, otherCityName } from "../../lib/cities"
import { selectAllPages } from "../../lib/fetchAll"
import Image from "../ui/SafeImage" // <Image> que nunca deja una foto rota
import ArrowIcon from "../ui/ArrowIcon"
import { useLanguage } from "../../context/LanguageContext"
import { useClubText } from "../../lib/useClubText"
import { textItems, useTranslatedTexts } from "../../lib/useTranslatedTexts"
import { displayPrice, shortPrice } from "../../lib/clubDisplay"
import { clubSummary as intlClubSummary } from "../../lib/intl/clubText"
import { isIntlLang } from "../../lib/intl/lang"
import { track } from "../../lib/track"
import { outboundHost } from "../../lib/outbound"
import FavoriteButton from "../favorites/FavoriteButton"
import NearbyVenuesSheet from "../nightlife/NearbyVenuesSheet"
import ClubMap from "../map/ClubMap"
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
import { addDaysYmd, nightDateMadrid } from "../../lib/homeEvents"
import { daysUntil, sessionDow } from "../../lib/sessionDay"
import { EVENTS_HIDDEN } from "../../lib/featureFlags"
import { LIVE_STATUS_MAX_AGE_MS, type LiveStatus } from "../../lib/liveStatus"
import { InlineEditText, InlineEditImage } from "../admin/InlineEdit"
import { useCanEdit, useIsOwnerOnly } from "../admin/EditAccess"
import { ClubPlanProvider } from "../../lib/clubPlan"
import { FALLBACK_IMAGE as FALLBACK_CLUB_IMAGE } from "../../lib/fallbackImage"
import { areaHref } from "../../lib/zonePages"
import { clubOpensOn, madridClock } from "../../lib/clubHours"
import { effectiveOpenNow, isClosedTonight, nightDay } from "../../lib/scheduleNotices"
import ClubNotices from "./club/ClubNotices"
import { toDateLocale } from "../../lib/dateLocale"
import { clubSummary } from "../../lib/clubSummary"
import { safeUrl } from "../../lib/safeUrl"
import { ticketHref } from "../../lib/affiliate"
import CinePass, { MeterBlocks, type PassAction, type PassFact, type PassMeter } from "./cine/CinePass"
import CineSection from "./cine/CineSection"
import { cineFont } from "./cine/cineFont"
import { nameVars } from "./cine/nameSize"
import NoctuaPromo from "./club/NoctuaPromo"
import GuestList from "./club/GuestList"
import FlashPromo from "./club/FlashPromo"
import ClubStoriesBar from "../stories/ClubStoriesBar"
import { parseOwnerFaq } from "../owner/OwnerFaqEditor"
import { formatDuration, tonightStatus, type Tonight } from "../../lib/tonightStatus"
import ClubHoursWeek from "./ClubHoursWeek"
import ClubPriceList from "./club/ClubPriceList"
import { formatPrice, parsePriceList } from "../../lib/priceList"
import { dressCodeLabel, dressCodeOf } from "../../lib/dressCode"
import { phoneHref } from "../../lib/phone"
import { NO_LIMITS, limitPhotos, type PublicLimits } from "../../lib/planFeatures"
import { directionsUrl as buildDirectionsUrl } from "../../lib/directions"

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s)

// Tipo de local para la línea de encima del nombre, en el idioma de la web (mismas reglas que venueKind en lib/clubSummary.ts).
function venueKindKey(venueType: unknown): string {
  const v = String(venueType || "").toLowerCase()
  if (/^\s*local\s*$/.test(v)) return "local"
  if (/karaoke/.test(v)) return "karaoke"
  if (/billar|pool/.test(v)) return "billiards"
  if (/cocktail|coctel|cóctel/.test(v)) return "cocktail"
  if (/pub/.test(v)) return "pub"
  if (/bar/.test(v)) return "bar"
  if (/sala|concert|live/.test(v)) return "live"
  return "club"
}

const toMinutes = (hm: string): number | null => {
  const m = hm.trim().match(/^(\d{1,2}):(\d{2})$/)
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null
}

// Precio más bajo de las copas que pone el local («desde 9 €»). Solo los que son un número; «2x15» y parecidos no cuentan.
function cheapestDrink(items: { cat: string; price: string }[]): string | null {
  const nums = items
    .filter((x) => x.cat === "drinks")
    .map((x) => x.price.trim().match(/^(\d{1,5})(?:[.,](\d{1,2}))?\s*€?$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ n: Number(`${m[1]}.${m[2] || "0"}`), raw: m[0] }))
    .sort((a, b) => a.n - b.n)
  return nums[0]?.raw ?? null
}

// Ficha de club. 11/12/2026: diseño «cine» (aprobado por Jordi): portada a todo el ancho con el nombre encima, el pase de esta
// noche flotando sobre ella (columna fija a la derecha en el ordenador) y todo en secciones seguidas, sin pestañas. Cada bloque
// sale solo si el local tiene ese dato (lo que rellena en «Mi club»): nunca un título con un hueco vacío debajo.
// Antes, reordenada tras la auditoría de octubre 2026:
//   1. Arriba lo que decide la noche: nombre, si está abierto, valoración y dos botones.
//   2. Datos prácticos (música, precio, horario, edad) sin "TBA" ni valores inventados.
//   3. Lo que pasa hoy de verdad: notas y check-ins recientes (nada de "estimados").
//   4. Detalle: servicios, cómo llegar y volver, preguntas frecuentes, mapa.
//   5. Fotos, reseñas de Google y locales parecidos.
// Antes: "Comprar entradas" salía 4 veces (y enlazaba a la web aunque no vendiera entradas),
// "Cómo llegar" 3, la valoración 3, había dos botones de volver, una cola fija que parecía en
// directo, un nivel de ambiente inventado y efectos (paralaje, foco que sigue al ratón,
// contadores animados) que no ayudaban a decidir nada.


const CHECKINS_MIN_FOR_LIVE = 3
const CHECKINS_FOR_FULL = 10


/** Evento vinculado al local (17/12/2026, supabase/173): lo que hace falta para su tarjeta en «Próximas noches». */
export type LinkedEvent = {
  id: number
  slug: string | null
  title: string
  image: string | null
  date: string | null
  date_end: string | null
  start_time?: string | null
  music: string | null
  price: string | null
  sold_out: boolean | null
}

export default function ClubPageContent({
  club,
  clubEvents,
  linkedEvents = [],
  clubSessions = [],
  initialRelated,
  limits = NO_LIMITS,
}: {
  club: any
  clubEvents: any[]
  /** Eventos vinculados a este local en el admin (17/12/2026): salen con las noches y llevan a su ficha. */
  linkedEvents?: LinkedEvent[]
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
  const passRef = useRef<HTMLDivElement | null>(null)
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
  // ?tab=reviews (enlaces de los avisos del admin, «ver opiniones»…): ya no hay pestañas (11/12/2026), baja a las opiniones.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") !== "reviews") return
    const id = setTimeout(() => document.getElementById("opiniones")?.scrollIntoView({ behavior: "smooth", block: "start" }), 400)
    return () => clearTimeout(id)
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
  const [liveCheckins] = useState(0) // check-ins ya no existen (14/12/2026): siempre 0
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
  // La noche en curso («2026-12-11»; hasta las 06:00 sigue siendo la de ayer) y la hora de Madrid en minutos: solo en el navegador.
  const [nightIso, setNightIso] = useState<string | null>(null)
  // Eventos vinculados, al momento (17/12/2026: «si voy a la Sala Apolo no me aparece el evento»). La ficha se guarda 7 días,
  // así que la lista que trae (linkedEvents) puede ser vieja: al abrirla se vuelven a pedir, y un evento recién vinculado o que
  // entra en el plazo de un mes sale solo, sin esperar a que la ficha se regenere. Es una consulta pequeña (como mucho 24 filas).
  const [freshLinked, setFreshLinked] = useState<LinkedEvent[] | null>(null)
  useEffect(() => {
    if (EVENTS_HIDDEN) return
    let alive = true
    const since = addDaysYmd(nightDateMadrid(), -1)
    supabase
      .from("events")
      .select("id, slug, title, image, date, date_end, start_time, music, price, sold_out")
      .eq("club_id", club.id)
      .eq("hidden", false)
      .or(`date_end.gte.${since},date.gte.${since}`)
      .order("date", { ascending: true })
      .limit(24)
      .then(({ data, error }) => {
        if (alive && !error) setFreshLinked((data || []) as LinkedEvent[])
      })
    return () => {
      alive = false
    }
  }, [club.id])
  const [clockMin, setClockMin] = useState<number | null>(null)
  const [nightsOpen, setNightsOpen] = useState(false)
  // Sesión semanal desplegada en «Próximas noches» (17/12/2026): su id, o null.
  const [openSession, setOpenSession] = useState<number | null>(null)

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
      setNightIso(nightDay())
      setClockMin(madridClock().minutes)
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

    // Notas de check-in en directo: quitadas las consultas (14/12/2026). Los check-ins ya no existen y eran 3–4 consultas
    // más en cada visita a la ficha para no enseñar nada.
    const loadUser = async () => {
      const { data } = await supabase.auth.getUser()
      const uid = data.user?.id ?? null
      setUserId(uid)
      return uid
    }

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
    loadUser()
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

  // A la dirección de la ficha, no al punto guardado (lib/directions.ts).
  const directionsUrl = buildDirectionsUrl(club)

  // ---- Estado de esta noche: solo datos reales ----
  // 04/12/2026: el estado que marca el dueño se pide al abrir la ficha (la página está en caché 6 h y el estado dura 4).
  // 11/12/2026: con la hora del navegador (now), no la del servidor: la ficha está en caché y un estado que era reciente
  // cuando se generó podía salir días después hasta que el navegador lo quitaba.
  const liveAge = now != null && liveRow.live_status_updated_at ? now - new Date(liveRow.live_status_updated_at).getTime() : Infinity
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

  // «Sobre»: en el móvil, 4 líneas y «Leer más» si hay bastante texto; el texto entero sigue en el HTML.
  // Sin descripción escrita se enseña un resumen con los datos del local; en inglés, alemán, francés e italiano, en su idioma.
  const summary = isIntlLang(locale) ? intlClubSummary(locale, club) : clubSummary(club)
  const descText = String(club.description || "").trim()
  const canCollapse = !isAdmin && (club.description ? descText.length : summary.length) > 200


  // ================= Ficha «cine» (11/12/2026) =================
  const tel = phoneHref(club.phone)
  const kindLabel = t(`cine.kind_${venueKindKey(club.venue_type)}`)
  const musicText: string | null = (isAdmin ? club.music : ct.music(club.music)) || null
  const priceText: ReactNode | null = club.price ? (priceT.translated ? priceT.text : tr.price ?? club.price) : null
  const priceItems = parsePriceList(club.price_list)
  const drinkFrom = cheapestDrink(priceItems)
  const dress = dressCodeOf(club)
  // Ancho de la palabra más larga del nombre (y el sello de verificado, si lo lleva): fija el tamaño del nombre (.cine-name).
  const nameStyle = nameVars(club.name, club.verified ? 1.1 : 0) as CSSProperties
  const scrollToReviews = () => document.getElementById("opiniones")?.scrollIntoView({ behavior: "smooth", block: "start" })

  // La noche de hoy (nombre del día) y lo que dice el pase: horario de esta noche, barra de la noche si está abierto, o qué pasa.
  // Sin mayúscula forzada: cada idioma escribe el día como toca («Hoy, viernes», «Today, Friday», «Heute, Freitag»).
  const nightName = nightIso ? new Date(`${nightIso}T12:00:00`).toLocaleDateString(toDateLocale(locale), { weekday: "long" }) : null
  const kind = tonight?.kind ?? null
  const closesIn = kind === "open" && tonight?.minutesTo != null ? t("tonightPass.closesIn").replace("{d}", formatDuration(tonight.minutesTo, t)) : null
  const opensIn = kind === "opens" && tonight?.minutesTo != null ? t("tonightPass.opensIn").replace("{d}", formatDuration(tonight.minutesTo, t)) : null
  const passRange = tonight
    ? tonight.range ||
      (kind === "closedTonight" ? t("attendance.closedTonight") : kind === "variable" ? t("tonightPass.variable") : kind === "tempClosed" ? t("clubPage.tempClosed") : null)
    : null
  const hasHours = typeof club.hours === "string" && club.hours.trim() !== ""
  // La noche por horas (13/12/2026): un bloque por hora entre abrir y cerrar; si está abierto, las pasadas y la de ahora en ámbar.
  // Antes era una barra con una bolita y la hora encima, y parecía que se podía arrastrar.
  const meter: PassMeter | null = (() => {
    if ((kind !== "open" && kind !== "opens") || !tonight?.range || clockMin == null) return null
    const [a, b] = tonight.range.split(/[–-]/).map((x) => toMinutes(x))
    if (a == null || b == null) return null
    const end = b <= a ? b + 1440 : b
    const len = end - a
    const step = len > 16 * 60 ? 120 : 60
    const blocks = Math.max(1, Math.ceil(len / step))
    if (kind === "opens") return { blocks, done: 0, current: null }
    const cur = clockMin < a ? clockMin + 1440 : clockMin
    if (cur > end) return null
    const index = Math.min(blocks - 1, Math.floor((cur - a) / step))
    return { blocks, done: index, current: { index, frac: (cur - a - index * step) / step } }
  })()
  const statusLine =
    kind === "opens"
      ? [opensIn, tonight?.range ? null : tonight?.at ? t("tonightPass.opensAt").replace("{time}", tonight.at) : null].filter(Boolean).join(" · ") || null
      : kind === "closedTonight"
        ? hasHours
          ? null
          : t("tonightPass.seeWeek")
        : kind === "variable"
          ? t("tonightPass.variableHint")
          : kind === "open"
            ? closesIn
            : null

  // Estado en la portada (píldora sobre el nombre).
  const heroStatus: { tone: "open" | "opens" | "off" | "warn"; strong: string; rest: string | null } | null = tempClosed
    ? { tone: "warn", strong: t("clubPage.tempClosed"), rest: null }
    : !tonight
      ? null
      : kind === "open"
        ? { tone: "open", strong: t("clubPage.openNow"), rest: closesIn ? lowerFirst(closesIn) : null }
        : kind === "opens" && tonight.at
          ? { tone: "opens", strong: t("tonightPass.opensAt").replace("{time}", tonight.at), rest: opensIn ? lowerFirst(opensIn) : null }
          : kind === "closedTonight"
            ? { tone: "off", strong: t("attendance.closedTonight"), rest: null }
            : kind === "variable"
              ? { tone: "off", strong: t("tonightPass.variable"), rest: null }
              : null
  const toneDot = {
    open: "bg-[#34d399] shadow-[0_0_0_4px_rgba(52,211,153,0.22),0_0_14px_#34d399]",
    opens: "bg-[#f5a54a] shadow-[0_0_0_4px_rgba(245,165,74,0.22),0_0_14px_#f5a54a]",
    off: "bg-[#8f8a9f]",
    warn: "bg-warn shadow-[0_0_0_4px_rgba(251,191,36,0.22)]",
  }
  const toneBorder = { open: "border-[#34d399]/35", opens: "border-[#f5a54a]/35", off: "border-white/15", warn: "border-warn/45" }

  // Datos del pase: solo los que tiene el local. Quien edita ve siempre entrada y edad, para poder rellenarlas.
  const facts: PassFact[] = [
    (priceText || isAdmin) && {
      key: "entry",
      label: t("tonightPass.entry"),
      value: isAdmin ? (
        <InlineEditText table="clubs" id={club.id} field="price" value={club.price} emptyLabel="añadir precio" />
      ) : typeof priceText === "string" ? (
        shortPrice(priceText, 26)
      ) : (
        priceText
      ),
    },
    drinkFrom && { key: "drinks", label: t("cine.drinks"), value: t("cine.from").replace("{price}", formatPrice(drinkFrom, toDateLocale(locale))) },
    (minAge || isAdmin) && {
      key: "age",
      label: t("cine.age"),
      value: isAdmin ? <>+<InlineEditText table="clubs" id={club.id} field="age_min" value={minAge ? String(minAge) : ""} emptyLabel="edad" /></> : `+${minAge}`,
    },
    dress && { key: "dress", label: t("clubPage.fDresscode"), value: dressCodeLabel(dress, t) },
  ].filter(Boolean) as PassFact[]

  // La entrada entera debajo de las casillas cuando no cabe en la suya (13/12/2026: un precio largo ocupaba medio pase).
  const entryNote = !isAdmin && typeof priceText === "string" && shortPrice(priceText, 26) !== priceText.trim() ? priceText : null

  const ticketAction: PassAction | null = ticketUrl
    ? { key: "tickets", href: ticketHref(ticketUrl) || ticketUrl, label: t("tonightPass.tickets"), icon: "ticket", external: true, onClick: () => trackClick("tickets_click", { host: outboundHost(ticketUrl) }) }
    : null
  const routeAction: PassAction | null = directionsUrl
    ? { key: "route", href: directionsUrl, label: t("clubPage.directions"), icon: "navigate", external: true, onClick: () => trackClick("directions_click") }
    : null
  const callAction: PassAction | null = tel ? { key: "call", href: tel, label: t("clubPage.call"), icon: "phone", external: false, onClick: () => trackClick("phone_click") } : null
  const webAction: PassAction | null = website
    ? { key: "web", href: website, label: t("cine.web"), icon: "globe", external: true, onClick: () => trackClick("website_click", { host: outboundHost(website) }) }
    : null
  const primary = ticketAction || routeAction || callAction
  const secondary = [routeAction, callAction, webAction].filter((a): a is PassAction => !!a && a !== primary)

  // Noches: las semanales (sesiones) y las de fecha de hoy en adelante (se calcula en el navegador: depende del día).
  const tonightNight = nightIso ? (clubEvents || []).find((e: any) => String(e?.date || "").slice(0, 10) === nightIso) : null
  const upcoming = nightIso
    ? [...(clubEvents || [])]
        .filter((e: any) => e?.date && String(e.date).slice(0, 10) >= nightIso)
        .sort((a: any, b: any) => String(a.date).localeCompare(String(b.date)))
    : []
  // Eventos del local (17/12/2026): los que empiezan en los próximos 30 días (antes no: Jordi quiere que salgan con un mes de
  // antelación) y los de varios días que siguen en marcha (salen como «Hoy»).
  const eventDay = (e: LinkedEvent) => {
    const start = String(e?.date || "").slice(0, 10)
    return nightIso && start < nightIso ? nightIso : start
  }
  const LINKED_DAYS_AHEAD = 30
  const upcomingEvents = nightIso
    ? (freshLinked ?? linkedEvents ?? []).filter(
        (e) =>
          e?.slug &&
          e?.date &&
          String(e.date_end || e.date).slice(0, 10) >= nightIso &&
          String(e.date).slice(0, 10) <= addDaysYmd(nightIso, LINKED_DAYS_AHEAD),
      )
    : []
  // Los eventos van en su propia sección, «Próximos eventos», encima de las noches (17/12/2026: en Razzmatazz, con cuatro noches
  // semanales, Los Zigarros quedaba escondido tras «Ver todas»).
  const eventCards = upcomingEvents
    .map((x) => ({ x, day: eventDay(x) }))
    .sort((a, b) => a.day.localeCompare(b.day))
  // En orden de calendario empezando por esta noche (17/12/2026: un jueves salían las sesiones de lunes a jueves y quedaban
  // escondidas las de viernes, sábado y domingo). Cada sesión semanal cuenta en su próxima fecha y se mezcla con las noches de
  // fecha; a igual día, primero la de fecha (es la especial). Las sesiones con un día que no se entiende, al final.
  const todayDow = nightIso ? new Date(`${nightIso}T12:00:00`).getDay() : null
  const nightCards = [
    ...(clubSessions || []).map((x: any) => {
      const dow = sessionDow(x.day_of_week)
      const ahead = todayDow !== null && dow !== null ? daysUntil(dow, todayDow) : null
      return { kind: "session" as const, x, day: ahead !== null && nightIso ? addDaysYmd(nightIso, ahead) : "9999-99-99", tonight: ahead === 0 }
    }),
    ...upcoming.map((x: any) => ({ kind: "night" as const, x, day: String(x.date).slice(0, 10), tonight: false })),
  ]
  if (nightIso) nightCards.sort((a, b) => a.day.localeCompare(b.day) || (a.kind === b.kind ? 0 : a.kind === "night" ? -1 : 1))
  const shownNights = nightsOpen ? nightCards : nightCards.slice(0, 4)
  const nightLabel = (date: string) =>
    date === nightIso ? t("nav.tonight") : cap(new Date(`${date}T12:00:00`).toLocaleDateString(toDateLocale(locale), { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, ""))

  const vibeBars = vibeLevel === "lleno" ? 5 : vibeLevel === "animado" ? 3 : 2
  // La web no cuenta aquí (13/12/2026): ya sale como botón en el pase y en «Síguelos» salía repetida. Quien edita la sigue viendo abajo.
  const hasSocial = !!(instagram || club.tiktok || club.twitter || club.email)
  const footLinks = (
    <p className="flex flex-wrap justify-between gap-x-4 gap-y-2 text-[13px]">
      <a href={"/contact?type=report_issue&subject=" + encodeURIComponent("Reporte: " + club.name)} className="text-[#8f8a9f] hover:text-[#f6f4fa]">
        {t("cine.wrong")}
      </a>
      <Link href="/para-locales" className="font-bold text-[#b9b5c6] hover:text-[#f6f4fa]">
        {t("cine.yours")}
      </Link>
    </p>
  )

  // Barra fija del móvil: aparece cuando el pase sale de la pantalla. El precio (o el nombre) y la acción principal.
  // Precio corto en la barra (13/12/2026): «Entrada: 30€ onl…» → «Entrada: 30€ online».
  const barTitle = priceText && typeof priceText === "string" ? t("cine.entryBar").replace("{price}", shortPrice(priceText, 16)) : club.name
  const barSub =
    kind === "open" && tonight?.at
      ? t("tonightPass.openUntil").replace("{time}", tonight.at)
      : kind === "opens" && tonight?.at
        ? t("tonightPass.opensAt").replace("{time}", tonight.at)
        : kind === "closedTonight"
          ? t("attendance.closedTonight")
          : null

  return (
    <ClubPlanProvider clubId={club.id} enabled={isOwnerOnly}>
    <main className={`ficha cine ${cineFont.variable} relative min-h-screen pb-[calc(13.5rem+env(safe-area-inset-bottom))] text-ink lg:pb-16`}>
      {/* Hueco abajo en el móvil (14/12/2026): la barra fija de entrada/cómo llegar y el menú de abajo, juntos, tapaban lo último de
          la página («Más música latina», «Planifica tu noche»). */}
      {/* PORTADA: la foto a todo el ancho y, encima, si está abierto, qué es, el nombre, el barrio y la nota. Al tocar la foto se
          abren todas. */}
      <section className="relative h-[560px] overflow-hidden lg:h-[560px]" aria-label={club.name}>
        <div className={`absolute inset-0 ${tempClosed ? "[&_img]:opacity-60 [&_img]:grayscale" : ""}`}>
          <ClubGallery backdrop images={allImages} fallback={FALLBACK_CLUB_IMAGE} name={club.name} />
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_45%_at_85%_8%,rgba(245,165,74,0.42)_0%,rgba(245,165,74,0)_70%)] mix-blend-screen lg:bg-[radial-gradient(45%_55%_at_82%_0%,rgba(245,165,74,0.4)_0%,rgba(245,165,74,0)_70%)]" />
        <svg aria-hidden="true" className="cine-grain absolute inset-0 h-full w-full">
          <filter id="cine-grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter="url(#cine-grain)" />
        </svg>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,7,13,0.55)_0%,rgba(8,7,13,0)_22%,rgba(8,7,13,0)_40%,rgba(8,7,13,0.85)_76%,#08070d_100%)] lg:bg-[linear-gradient(180deg,rgba(8,7,13,0.35)_0%,rgba(8,7,13,0)_25%,rgba(8,7,13,0)_45%,rgba(8,7,13,0.85)_82%,#08070d_100%),linear-gradient(90deg,rgba(8,7,13,0.55)_0%,rgba(8,7,13,0)_55%)]" />

        <div className="pointer-events-none relative mx-auto flex h-full max-w-[1280px] flex-col px-4 lg:px-10">
          <div className="pointer-events-auto flex items-start justify-end gap-2.5 pt-4 lg:items-center lg:pt-6">
            {/* «Compartir» y «Seguir» ya no van aquí (17/12/2026): están en el pase, bajo «Cómo llegar». Arriba quedan las historias. */}
            <ClubStoriesBar clubId={club.id} name={club.name} image={club.image || null} variant="pill" />
          </div>

          <div className="mt-auto pb-[76px] lg:max-w-[720px] lg:pb-[72px]">
            {(heroStatus || club.trending || club.sold_out) && (
              <div className="mb-4 flex flex-wrap items-center gap-2 lg:mb-[18px]">
                {heroStatus && (
                  <p role="status" className={`cine-glass inline-flex items-center gap-2 rounded-full !border py-2 pl-3 pr-3.5 text-[13px] lg:text-sm ${toneBorder[heroStatus.tone]}`}>
                    <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${toneDot[heroStatus.tone]}`} />
                    <strong className="text-[#f6f4fa]">{heroStatus.strong}</strong>
                    {/* En el móvil el pase, justo debajo, ya dice cuánto queda: aquí solo «Abierto ahora». */}
                    {heroStatus.rest && <span className="text-[#b9b5c6] max-lg:hidden">· {heroStatus.rest}</span>}
                  </p>
                )}
                {club.trending && (
                  <span className="cine-glass inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-[#f6f4fa]">
                    <Icon name="flame" className="h-3.5 w-3.5 text-warn" /> {t("club.trending")}
                  </span>
                )}
                {club.sold_out && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/25 px-3 py-2 text-xs font-bold text-red-100 backdrop-blur">
                    <Icon name="ban" className="h-3.5 w-3.5" /> {t("club.sold_out")}
                  </span>
                )}
              </div>
            )}
            <p className="pointer-events-auto text-[13px] font-bold text-[#f5a54a] lg:text-[15px]">
              {kindLabel}
              {(musicText || isAdmin) && (
                <>
                  {" · "}
                  <InlineEditText table="clubs" id={club.id} field="music" value={musicText ?? ""} emptyLabel="añadir estilo musical" />
                </>
              )}
            </p>
            <h1
              style={nameStyle}
              className="font-display cine-name pointer-events-auto mt-1.5 flex items-end gap-2.5 font-bold leading-[0.95] tracking-[-0.025em] text-[#f6f4fa] [text-shadow:0_10px_40px_rgba(0,0,0,0.5)] lg:mt-2 lg:leading-[0.92]"
            >
              <span className="min-w-0">
                <InlineEditText table="clubs" id={club.id} field="name" value={club.name} />
              </span>
              {club.verified && (
                <svg viewBox="0 0 24 24" role="img" aria-label={t("clubPage.verified")} className="mb-1.5 h-[26px] w-[26px] shrink-0 lg:mb-4 lg:h-10 lg:w-10">
                  <path d="M12 2l2.4 2.1 3.2-.3.9 3.1 2.8 1.6-1 3.1 1 3.1-2.8 1.6-.9 3.1-3.2-.3L12 22l-2.4-2.1-3.2.3-.9-3.1-2.8-1.6 1-3.1-1-3.1 2.8-1.6.9-3.1 3.2.3z" fill="#8b6dff" />
                  <path d="M8 12.2l2.6 2.6L16 9.4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </h1>
            <p className="pointer-events-auto mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-[#d8d4e2] lg:mt-[18px] lg:gap-x-[18px] lg:text-[15px]">
              <span className="flex items-center gap-1.5">
                <Icon name="pin" className="h-[15px] w-[15px] text-[#f5a54a] lg:h-4 lg:w-4" />
                {club.address && <span className="hidden lg:inline">{club.address} · </span>}
                {club.neighborhood ? (
                  <Link href={areaHref(club.neighborhood)} className="underline decoration-white/25 underline-offset-4 hover:decoration-white">
                    {club.neighborhood}
                  </Link>
                ) : (
                  otherCityName(club) || "Barcelona"
                )}
              </span>
              {displayRating && (
                <button type="button" onClick={scrollToReviews} className="hover:underline">
                  <strong className="text-[#f6f4fa]">★ {Number(displayRating).toLocaleString(toDateLocale(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</strong>
                  {reviewCount ? <> · {t("cine.googleCount").replace("{n}", reviewCount.toLocaleString(toDateLocale(locale)))}</> : null}
                </button>
              )}
            </p>
          </div>
        </div>
        <InlineEditImage table="clubs" id={club.id} field="image" bucket="club-images" label="Cambiar foto" className="!left-4 !right-auto !top-4 lg:!left-auto lg:!right-10 lg:!top-20" />
      </section>

      <div className="relative mx-auto max-w-[1280px] lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-14 lg:px-10">
        {/* PASE DE ESTA NOCHE: flota sobre la portada en el móvil; columna fija a la derecha en el ordenador. */}
        <aside className="relative z-10 mx-3 -mt-14 max-lg:[&:not(:has([role=region]))]:mt-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:mx-0 lg:-mt-[200px] lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:none]">
          <CinePass
            passRef={passRef}
            ariaLabel={t("nav.tonight")}
            // El horario de hoy va en su propia sección, encima de «Sobre el local» (13/12/2026, lo pidió Jordi); en el pase queda
            // el desplegable de la semana.
            dayLabel={null}
            range={null}
            statusLine={null}
            meter={null}
            facts={facts}
            factsNote={entryNote ? <><strong className="font-bold text-[#f6f4fa]">{t("tonightPass.entry")}:</strong> {entryNote}</> : null}
            primary={primary}
            secondary={secondary}
            // «Seguir» y «Compartir» bajo «Cómo llegar» (17/12/2026, lo pidió Jordi): sobre la foto de portada no se veían.
            social={
              <>
                <FavoriteButton itemType="club" itemId={club.id} variant="cineRow" />
                <button type="button" onClick={shareClub} className="cine-ghost flex h-12 min-w-0 items-center justify-center gap-2 px-3 text-sm font-extrabold">
                  <Icon name="share" className="h-5 w-5 shrink-0" />
                  <span className="truncate">{t("clubPage.share")}</span>
                </button>
              </>
            }
            // El horario de la semana va plegado en el pase, bajo el de hoy (13/12/2026: la sección propia ocupaba demasiado).
            // Si hoy no abre, sale ya desplegado: es lo que se viene a mirar.
            week={hasHours ? <ClubHoursWeek clubId={club.id} hours={club.hours} openDays={club.open_days} isAdmin={isAdmin} variant="compact" /> : null}
            weekLabel={t("cine.weekHours")}
            weekOpen={kind === "closedTonight"}
          />
          <div className="mt-4 hidden px-2 lg:block">{footLinks}</div>
        </aside>

        <div className="min-w-0 px-5 lg:col-start-1 lg:row-start-1 lg:px-0 lg:pb-12 lg:pt-0">
          {/* Gestión de fotos (solo el admin o el dueño), bajo el pase: encima de él tapaba la tira. */}
          <div className="mt-4 empty:hidden lg:mt-12">
            <ClubGallery manage images={allImages} name={club.name} edit={{ table: "clubs", id: club.id, bucket: "club-photos", gallery: Array.isArray(club.gallery) ? club.gallery : [] }} />
          </div>
          {/* Cerrado temporalmente y avisos del propio local («hoy cerramos», horario especial…). */}
          {(tempClosed || club.schedule_notices) && (
            <div className="mt-4 space-y-2.5 empty:hidden lg:mt-12">
              {tempClosed ? (
                <div className="cine-note flex items-start gap-3 px-4 py-3.5" role="note">
                  <Icon name="hourglass" className="mt-0.5 h-5 w-5 shrink-0 text-warn" />
                  <span>
                    <span className="block text-sm font-bold text-warn">{t("clubPage.tempClosed")}</span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed text-zinc-200">{t("clubPage.tempClosedNote")}</span>
                  </span>
                </div>
              ) : (
                <ClubNotices notices={club.schedule_notices} variant="cine" />
              )}
            </div>
          )}

          {/* ESTA NOCHE: lo que el local ha publicado hoy (promo flash, ambiente, la noche de hoy, la lista) y las notas de la
              gente en la puerta. Todo se decide en el navegador; sin nada de esto, la sección no sale. */}
          <CineSection id="esta-noche" auto title={t("nav.tonight")} sub={t("cine.tonightSub")} className="lg:!pt-12">
            <div className="flex flex-col gap-2.5 lg:gap-3">
              <FlashPromo text={club.flash_promo} night={club.flash_promo_night} variant="cine" />
              {((vibe && vibeLevel) || tonightNight) && (
                <div className="grid grid-cols-2 gap-2.5 lg:gap-3">
                  {vibe && vibeLevel && (
                    <div data-cine-item className={`cine-card p-4 lg:p-[18px] ${tonightNight ? "" : "col-span-2"}`}>
                      <p className="text-xs font-bold text-[#8f8a9f]">{t("cine.vibe")}</p>
                      <div aria-hidden="true" className="mt-3 flex h-[34px] items-end gap-1">
                        {[10, 16, 22, 28, 34].map((h, i) => (
                          <span key={h} className={`flex-1 rounded ${i < vibeBars ? "bg-[#f5a54a]" : "bg-white/[0.12]"}`} style={{ height: h }} />
                        ))}
                      </div>
                      <p className="font-display mt-3 text-[17px] font-semibold lg:text-lg">{vibe}</p>
                      {liveDetail && <p className="mt-0.5 text-[11px] text-[#8f8a9f] lg:text-xs">{cap(liveDetail)}</p>}
                    </div>
                  )}
                  {tonightNight && (
                    <NextLink data-cine-item href={`/club-event/${tonightNight.id}`} className={`cine-card block p-4 transition hover:border-white/20 lg:p-[18px] ${vibe && vibeLevel ? "" : "col-span-2"}`}>
                      <p className="text-xs font-bold text-[#8f8a9f]">{t("cine.playing")}</p>
                      <div aria-hidden="true" className="mt-3 flex h-[34px] items-center gap-[3px]">
                        {[12, 26, 18, 30, 14, 22].map((h, i) => (
                          <span key={i} className="w-1 rounded-sm bg-[#f6f4fa]" style={{ height: h }} />
                        ))}
                      </div>
                      <p className="font-display mt-3 line-clamp-2 text-[17px] font-semibold leading-tight lg:text-lg">
                        {tonightNight.music || tonightNight.artist || tonightNight.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#8f8a9f] lg:text-xs">
                        {[tonightNight.music || tonightNight.artist ? tonightNight.title : null, tonightNight.start_time ? t("cine.startsAt").replace("{time}", String(tonightNight.start_time).slice(0, 5)) : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </NextLink>
                  )}
                </div>
              )}
              {liveNotes.length > 0 && !notesHidden && (
                <div data-cine-item className="cine-card p-4 lg:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-bold text-[#8f8a9f]">{t("clubPage.noteFromDoor")}</p>
                    <button onClick={() => setNotesHidden(true)} aria-label={t("clubPage.notesHide")} className="-m-1.5 rounded-full p-1.5 text-zinc-500 transition hover:bg-white/5 hover:text-ink">
                      <Icon name="close" className="h-4 w-4" />
                    </button>
                  </div>
                  <div className={`mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${liveNotes.length > 4 ? "max-h-[420px] overflow-y-auto pr-1" : ""}`}>
                    {liveNotes.map((n) => {
                      const mins = now ? Math.max(0, Math.round((now - new Date(n.note_created_at).getTime()) / 60000)) : 0
                      const ago = mins < 1 ? t("clubPage.justNow") : mins < 60 ? t("clubPage.minAgo").replace("{n}", String(mins)) : t("clubPage.hoursAgo").replace("{n}", String(Math.round(mins / 60)))
                      return (
                        <blockquote key={n.id} className="rounded-2xl bg-[#1a1724] p-3.5">
                          <p className="text-sm leading-relaxed text-ink">“{n.note}”</p>
                          <footer className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-zinc-400">{ago}</span>
                            <span className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleNoteVote(n.id, 1)}
                                aria-label={t("clubPage.noteUpvote")}
                                className={`flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition ${n.myVote === 1 ? "border-open/50 bg-open/15 text-open" : "border-white/10 text-zinc-400 hover:text-ink"}`}
                              >
                                <Icon name="thumbsUp" className="h-3.5 w-3.5" />
                                {n.upvotes > 0 && n.upvotes}
                              </button>
                              <button
                                onClick={() => handleNoteVote(n.id, -1)}
                                aria-label={t("clubPage.noteDownvote")}
                                className={`flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition ${n.myVote === -1 ? "border-red-500/50 bg-red-500/15 text-red-400" : "border-white/10 text-zinc-400 hover:text-ink"}`}
                              >
                                <Icon name="thumbsDown" className="h-3.5 w-3.5" />
                                {n.downvotes > 0 && n.downvotes}
                              </button>
                              {n.reported ? (
                                <span className="text-[11px] text-zinc-500">{t("clubPage.noteReportedShort")}</span>
                              ) : (
                                <button onClick={() => handleNoteReport(n.id)} aria-label={t("clubPage.noteReport")} className="rounded-full border border-white/10 p-1.5 text-zinc-500 transition hover:border-red-500/40 hover:text-red-400">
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
              <GuestList clubId={club.id} slug={club.slug} variant="cine" />
            </div>
          </CineSection>

          {/* CÓDIGO NOCTUA: la promo del local solo para la gente de Noctua. */}
          <div className="pt-12 empty:hidden lg:pt-16">
            <NoctuaPromo clubId={club.id} slug={club.slug} variant="cine" />
          </div>

          {/* HORARIO DE HOY (13/12/2026): encima de «Sobre el local». La noche de hoy, sus horas, si está abierto y, si abre hoy, la
              noche por horas. La semana entera está en el desplegable del pase. Se decide en el navegador (depende de la hora): hasta
              entonces no sale. */}
          {(hasHours || statusLine) && (
            <CineSection id="hoy" auto title={t("cine.todayHours")}>
              {nightName && (passRange || statusLine) && (
                <div data-cine-item className="cine-card flex items-start gap-3.5 px-4 py-3.5 lg:px-5 lg:py-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#f5a54a]/[0.12] text-[#f5a54a] ring-1 ring-[#f5a54a]/25">
                    <Icon name="clock" className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-extrabold leading-tight text-[#f6f4fa]">{cap(nightName)}</span>
                      {/* Solo horas de verdad («21:00–06:00»). «Según programación» o «No abre esta noche» ya los dice la línea de
                          debajo; en letra grande se salían de la tarjeta y salían repetidos (14/12/2026). */}
                      {tonight?.range && <span className="font-display shrink-0 text-right text-[16px] font-semibold tabular-nums text-[#f6f4fa] lg:text-lg">{tonight.range}</span>}
                    </span>
                    {heroStatus && (
                      <span className="mt-1 flex items-start gap-1.5 text-[13px] leading-snug text-[#b9b5c6]">
                        <span aria-hidden="true" className={`mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full ${toneDot[heroStatus.tone]}`} />
                        <span className="min-w-0 break-words">
                          <strong className="font-bold text-[#f6f4fa]">{heroStatus.strong}</strong>
                          {heroStatus.rest && <> · {heroStatus.rest}</>}
                        </span>
                      </span>
                    )}
                    {meter && <MeterBlocks meter={meter} className="mt-3" />}
                    {!heroStatus && statusLine && <span className="mt-1 block text-[13px] text-[#ffcf8f]">{statusLine}</span>}
                    {kind === "variable" && <span className="mt-1 block text-[13px] leading-snug text-[#b9b5c6]">{t("tonightPass.variableHint")}</span>}
                  </span>
                </div>
              )}
            </CineSection>
          )}

          {/* SOBRE EL LOCAL: su descripción (o, sin ella, un resumen con sus datos, que también lee Google) y lo que tiene. */}
          <CineSection id="sobre" title={t("cine.about")}>
            <p className={`text-[15px] leading-[1.55] text-[#d8d4e2] lg:text-base ${canCollapse && !aboutOpen ? "line-clamp-4 lg:line-clamp-none" : ""}`}>
              {club.description || isAdmin ? (
                <InlineEditText table="clubs" id={club.id} field="description" value={isAdmin ? club.description : tr.description ?? club.description} multiline emptyLabel="añadir descripción" />
              ) : (
                summary
              )}
            </p>
            {!club.description && isAdmin && <p className="mt-3 text-xs leading-relaxed text-zinc-500">Sin descripción, el público ve: {summary}</p>}
            {canCollapse && (
              <button type="button" onClick={() => setAboutOpen((v) => !v)} aria-expanded={aboutOpen} className="mt-2 text-sm font-bold text-[#f5a54a] hover:underline lg:hidden">
                {aboutOpen ? t("clubPage.readLess") : t("clubPage.readMore")}
              </button>
            )}
            {(featureCount > 0 || isAdmin) && (
              <div className="mt-4 empty:hidden">
                <ClubFeatures club={club} capacity={capacity} isAdmin={isAdmin} variant="chips" />
              </div>
            )}
            {/* Normas swinger: solo si el local está marcado como tal y tiene las normas escritas. */}
            {!!club.swinger_friendly && !!club.swinger_rules && (
              <div className="cine-card mt-4 p-4 lg:p-5">
                <p className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Icon name="shield" className="h-4 w-4 text-brand-soft" /> {t("clubPage.swingerRulesTitle")}
                </p>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-zinc-200">{club.swinger_rules}</p>
              </div>
            )}
          </CineSection>

          {/* PRÓXIMOS EVENTOS (17/12/2026): conciertos y eventos vinculados a este local que empiezan en los próximos 30 días. Una fila
              por evento, con su cartel, como en la agenda de Eventos. */}
          {eventCards.length > 0 && (
            <CineSection id="eventos" title={t("cine.eventsHere")}>
              <ul className="space-y-2.5">
                {eventCards.map(({ x, day }) => (
                  <li key={`event-${x.id}`}>
                    <NextLink href={`/event/${x.slug}`} className="cine-card group flex items-center gap-3.5 p-2.5 pr-4 transition hover:border-white/20">
                      <span className="relative h-[92px] w-[70px] shrink-0 overflow-hidden rounded-[12px] bg-[#1d1338]">
                        {x.image ? (
                          <Image src={x.image} alt="" fill sizes="70px" className="object-cover" />
                        ) : (
                          <span className="grid h-full w-full place-items-center bg-[radial-gradient(90%_90%_at_70%_20%,#3a2413_0%,#1d1338_70%)]">
                            <Icon name="ticket" className="h-6 w-6 text-white/40" />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-extrabold text-[#f5a54a]">
                          {nightLabel(day)}
                          {x.start_time ? ` · ${String(x.start_time).slice(0, 5)}` : ""}
                        </span>
                        <span className="mt-1 line-clamp-2 block text-[15px] font-extrabold leading-snug text-[#f6f4fa]">{x.title}</span>
                        {(x.music || x.price) && <span className="mt-0.5 block truncate text-xs text-[#8f8a9f]">{[x.music, x.price].filter(Boolean).join(" · ")}</span>}
                      </span>
                      {x.sold_out ? (
                        <span className="shrink-0 rounded-full bg-red-500/90 px-2 py-0.5 text-[11px] font-bold text-white">{t("event.soldOut")}</span>
                      ) : (
                        <ArrowIcon className="h-4 w-4 shrink-0 text-[#8f8a9f] transition-transform group-hover:translate-x-0.5 group-hover:text-[#f6f4fa] motion-reduce:transition-none" />
                      )}
                    </NextLink>
                  </li>
                ))}
              </ul>
            </CineSection>
          )}

          {/* PRÓXIMAS NOCHES: las semanales y las de fecha, de hoy en adelante. */}
          <CineSection
            id="noches"
            auto
            title={t("cine.nights")}
            action={
              nightCards.length > 4 ? (
                <button type="button" onClick={() => setNightsOpen((v) => !v)} aria-expanded={nightsOpen} className="shrink-0 text-[13px] font-bold text-[#f5a54a] hover:underline lg:text-sm">
                  {nightsOpen ? t("cine.seeLess") : t("cine.seeAll")}
                </button>
              ) : null
            }
          >
            {/* Al tocar una sesión semanal con más datos, su detalle se abre a todo el ancho justo debajo de su fila y empuja lo de
                abajo: no tapa nada (17/12/2026). «grid-flow-row-dense» rellena el hueco que deja en su fila. */}
            <ul className="grid grid-flow-row-dense grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-3">
              {shownNights.flatMap((card) => {
                const x = card.x
                const img: string | null = x.image || null
                const meta = [x.music, x.price].filter(Boolean).join(" · ")
                const lineup: { room?: string | null; djs?: string | null; music?: string | null }[] =
                  card.kind === "session" && Array.isArray(x.lineup)
                    ? (x.lineup as { room?: string | null; djs?: string | null; music?: string | null }[]).filter((r) => r && (r.room || r.djs || r.music))
                    : []
                // Entradas de la sesión (17/12/2026): su propio enlace o, si no tiene, el de entradas del local.
                const sessionTicket: string | null = card.kind === "session" ? safeUrl(x.ticket_url) || ticketUrl : null
                const hasDetails = card.kind === "session" && !!(x.description || lineup.length > 0 || x.start_time || x.end_time || x.dresscode || safeUrl(x.ticket_url))
                const isOpen = hasDetails && openSession === x.id
                const toggle = () => setOpenSession((cur) => (cur === x.id ? null : x.id))
                const dayText = card.kind === "session" ? (card.tonight ? t("nav.tonight") : x.day_of_week || t("cine.weekly")) : nightLabel(card.day)
                const body = (
                  <>
                    <div className="relative h-[110px] bg-[#1d1338] lg:h-[140px]">
                      {img ? (
                        <Image src={img} alt="" fill sizes="(max-width: 1024px) 50vw, 280px" className="object-cover" />
                      ) : (
                        <div className="grid h-full place-items-center bg-[radial-gradient(90%_90%_at_70%_20%,#3a2413_0%,#1d1338_70%)]">
                          <Icon name="calendar" className="h-7 w-7 text-white/40" />
                        </div>
                      )}
                      {card.kind === "session" && isAdmin && <InlineEditImage table="club_sessions" id={x.id} field="image" bucket="club-images" label="Cambiar" variant="thumb" />}
                      {x.sold_out && <span className="absolute left-2 top-2 rounded-full bg-red-500/90 px-2 py-0.5 text-[11px] font-bold text-white">{t("event.soldOut")}</span>}
                    </div>
                    <div className="p-3">
                      <p className="text-[11px] font-extrabold text-[#f5a54a]">
                        {card.kind === "session" && isAdmin ? (
                          <InlineEditText table="club_sessions" id={x.id} field="day_of_week" value={x.day_of_week} placeholder="Viernes" emptyLabel="día" />
                        ) : (
                          dayText
                        )}
                      </p>
                      <p className="mt-1 line-clamp-2 text-sm font-extrabold leading-snug text-[#f6f4fa]">
                        {card.kind === "session" && isAdmin ? <InlineEditText table="club_sessions" id={x.id} field="name" value={x.name} /> : x.name || x.title}
                      </p>
                      {meta && <p className="mt-0.5 truncate text-xs text-[#8f8a9f]">{meta}</p>}
                      {hasDetails && !isAdmin && (
                        <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#f5a54a]">
                          {isOpen ? t("cine.sessionClose") : t("cine.sessionDetails")}
                          <Icon name="chevronDown" className={`h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`} />
                        </span>
                      )}
                    </div>
                  </>
                )
                const items = [
                  <li key={`${card.kind}-${x.id}`} data-cine-item>
                    {card.kind === "night" ? (
                      <NextLink href={`/club-event/${x.id}`} className="cine-card block h-full overflow-hidden transition hover:border-white/20">
                        {body}
                      </NextLink>
                    ) : hasDetails && !isAdmin ? (
                      <button
                        type="button"
                        onClick={toggle}
                        aria-expanded={isOpen}
                        aria-controls={`sesion-${x.id}`}
                        className={`cine-card block h-full w-full overflow-hidden text-left transition hover:border-white/20 ${isOpen ? "!border-[#f5a54a]/60" : ""}`}
                      >
                        {body}
                      </button>
                    ) : (
                      <div className={`cine-card h-full overflow-hidden ${isOpen ? "!border-[#f5a54a]/60" : ""}`}>
                        {body}
                        {/* Quien edita: el despliegue con un botón aparte (la tarjeta tiene sus propios campos editables). */}
                        {hasDetails && isAdmin && (
                          <button type="button" onClick={toggle} aria-expanded={isOpen} aria-controls={`sesion-${x.id}`} className="mx-3 mb-3 text-xs font-bold text-[#f5a54a] hover:underline">
                            {isOpen ? t("cine.sessionClose") : t("cine.sessionDetails")}
                          </button>
                        )}
                      </div>
                    )}
                  </li>,
                ]
                if (isOpen) {
                  // Diseño de pase (17/12/2026, «la ficha desplegable se ve pobre»): el mismo lenguaje que el pase de entradas de los
                  // eventos. A la izquierda, el día en un resguardo blanco; a la derecha, el nombre, el horario y la entrada; una línea
                  // perforada; y debajo la descripción, la música y el dress code, las salas con sus DJs y el botón de entradas.
                  const dow = sessionDow(x.day_of_week)
                  const stubDay = dow !== null ? cap(new Date(2026, 0, 4 + dow, 12).toLocaleDateString(toDateLocale(locale), { weekday: "short" }).replace(/\./g, "")) : null
                  const hours = x.start_time && x.end_time ? `${x.start_time} → ${x.end_time}` : x.start_time ? t("cine.sessionFrom").replace("{time}", x.start_time) : x.end_time ? `→ ${x.end_time}` : null
                  const ACCENTS = ["#f5a54a", "#9b7bff", "#ff6fae", "#45d0c1"]
                  items.push(
                    <li key={`detalle-${x.id}`} id={`sesion-${x.id}`} className="ses-open col-span-2 lg:col-span-3">
                      <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[rgba(23,20,32,0.92)] p-5 shadow-[0_24px_50px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] lg:p-6">
                        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_100%_0%,rgba(245,165,74,0.16)_0%,rgba(245,165,74,0)_70%),radial-gradient(50%_70%_at_0%_100%,rgba(106,70,245,0.14)_0%,rgba(106,70,245,0)_70%)]" />
                        <div className="relative flex items-center gap-4">
                          <div className="w-[74px] shrink-0 rounded-[18px] bg-[#f6f4fa] px-1 py-2.5 text-center text-[#08070d]">
                            {stubDay ? (
                              <p className="font-display text-[26px] font-bold leading-none">{stubDay}</p>
                            ) : (
                              <Icon name="calendar" className="mx-auto h-7 w-7" />
                            )}
                            <p className="mt-1.5 text-[10px] font-extrabold leading-tight text-[#6a46f5]">{card.tonight ? t("nav.tonight") : t("cine.weekly")}</p>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-xl font-semibold leading-tight text-[#f6f4fa] lg:text-[22px]">{x.name}</p>
                            {(hours || x.price) && (
                              <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#d8d4e2]">
                                {hours && (
                                  <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                                    <Icon name="clock" className="h-4 w-4 text-[#f5a54a]" />
                                    {hours}
                                  </span>
                                )}
                                {x.price && (
                                  <span className="inline-flex items-center gap-1.5 font-semibold">
                                    <Icon name="ticket" className="h-4 w-4 text-[#f5a54a]" />
                                    {x.price}
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setOpenSession(null)}
                            aria-label={t("cine.sessionClose")}
                            className="cine-glass grid h-10 w-10 shrink-0 place-items-center self-start rounded-full text-[#f6f4fa] transition hover:bg-white/10"
                          >
                            <Icon name="close" className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Línea perforada, como en el pase de entradas. */}
                        <div aria-hidden="true" className="relative -mx-5 my-5 border-t-2 border-dashed border-white/[0.12] lg:-mx-6">
                          <span className="absolute -left-[11px] -top-3 h-[22px] w-[22px] rounded-full bg-[#08070d]" />
                          <span className="absolute -right-[11px] -top-3 h-[22px] w-[22px] rounded-full bg-[#08070d]" />
                        </div>

                        <div className="relative">
                          {x.description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-[#e4e0ec]">{x.description}</p>}
                          {(x.music || x.dresscode) && (
                            <ul className={`flex flex-wrap gap-2 ${x.description ? "mt-4" : ""}`}>
                              {x.music && (
                                <li className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-[13px] font-semibold text-[#f6f4fa]">
                                  <Icon name="music" className="h-3.5 w-3.5 text-[#f5a54a]" />
                                  {x.music}
                                </li>
                              )}
                              {x.dresscode && (
                                <li className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-[13px] font-semibold text-[#f6f4fa]">
                                  <Icon name="shirt" className="h-3.5 w-3.5 text-[#f5a54a]" />
                                  <span className="text-[#b9b5c6]">{t("clubPage.fDresscode")}:</span> {x.dresscode}
                                </li>
                              )}
                            </ul>
                          )}

                          {lineup.length > 0 && (
                            <div className="mt-5">
                              <p className="text-[13px] font-extrabold text-[#f6f4fa]">{t("cine.sessionLineup")}</p>
                              <ul className="mt-2.5 space-y-2">
                                {lineup.map((r, i) => (
                                  <li key={i} className="relative overflow-hidden rounded-[16px] bg-[#1a1724] py-3 pl-4 pr-3.5 ring-1 ring-white/[0.07]">
                                    <span aria-hidden="true" className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full" style={{ background: ACCENTS[i % ACCENTS.length] }} />
                                    <div className="flex items-start justify-between gap-3">
                                      <p className="min-w-0 text-[15px] font-extrabold leading-snug text-[#f6f4fa]">{r.room || r.djs}</p>
                                      {r.music && (
                                        <span className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ color: ACCENTS[i % ACCENTS.length], background: `${ACCENTS[i % ACCENTS.length]}1f` }}>
                                          {r.music}
                                        </span>
                                      )}
                                    </div>
                                    {r.room && r.djs && (
                                      <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[#d8d4e2]">
                                        <Icon name="headphones" className="h-3.5 w-3.5 shrink-0 text-[#8f8a9f]" />
                                        <span className="min-w-0">{r.djs}</span>
                                      </p>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {sessionTicket && (
                            <a
                              href={ticketHref(sessionTicket) || sessionTicket}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => trackClick("tickets_click", { host: outboundHost(sessionTicket), source: "session" })}
                              className="cine-raise mt-5 flex h-[54px] items-center justify-center gap-2 px-4 text-base"
                            >
                              <Icon name="ticket" className="h-5 w-5 shrink-0" />
                              <span className="truncate">{t("clubEvent.getTickets")}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </li>,
                  )
                }
                return items
              })}
            </ul>
          </CineSection>

          {/* LA CARTA: los precios que pone el local en «Mi club». */}
          {priceItems.length > 0 && (
            <CineSection id="carta" title={t("cine.menu")}>
              <ClubPriceList items={priceItems} variant="tabs" />
            </CineSection>
          )}

          {/* FOTOS: desde la segunda (la primera es la portada). Sin más fotos, no sale. */}
          <div className="pt-12 empty:hidden lg:pt-16">
            <ClubGallery mosaic coverAbove images={allImages} name={club.name} />
          </div>

          {/* REGISTRO: solo lo ve quien no tiene sesión; quien acaba de crear la cuenta ve aquí su primer reto. */}
          <div className="-mx-5 pt-12 empty:hidden lg:mx-0 [&>section]:mt-0">
            <JoinNoctuaCard kind="club" itemId={club.id} name={club.name} />
            <WelcomeChallenge />
          </div>

          {/* LLEGAR Y VOLVER: el mapa (abre la ruta), metro, Nitbus, taxi y lo que hay alrededor. */}
          <CineSection id="llegar" title={t("cine.getThere")}>
            <div className={`cine-card overflow-hidden ${hasCoords ? "lg:grid lg:grid-cols-2" : ""}`}>
              {hasCoords && (
                <a href={directionsUrl || undefined} target="_blank" rel="noopener noreferrer" onClick={() => trackClick("directions_click")} className="relative block h-[180px] overflow-hidden bg-[#100e17] lg:h-auto lg:min-h-[260px]" aria-label={t("clubPage.directions")}>
                  {/* ClubMap trae su propia altura (220 px) y esquinas: aquí llena la mitad de la tarjeta. */}
                  <div className="pointer-events-none absolute inset-0 [&>div]:!h-full [&>div]:!min-h-0 [&>div]:!rounded-none">
                    <ClubMap latitude={club.latitude} longitude={club.longitude} name={club.name} />
                  </div>
                  {club.address && <span className="absolute left-3 right-3 top-3 truncate rounded-[10px] bg-[rgba(8,7,13,0.75)] px-2.5 py-1.5 text-[11px] font-bold text-[#f6f4fa] lg:right-auto lg:text-xs">{club.address}</span>}
                </a>
              )}
              <div className="p-4 lg:p-5">
                <ClubTransport club={club} />
                <NearbyVenuesSheet compact excludeClubId={club.id} venueType="club" venueId={club.id} name={club.name} latitude={club.latitude} longitude={club.longitude} />
              </div>
            </div>
          </CineSection>

          {/* SÚPER, COMIDA Y CAJERO: el más cercano de cada uno al local. Antes se llamaba «Cerca y abierto» y parecía una lista de
              locales parecidos (13/12/2026): ahora el título y cada fila dicen qué es. Sin ninguno cerca, no sale. */}
          {hasCoords && (
            <CineSection id="cerca" auto title={t("cine.nearby")} sub={t("cine.nearbySub")}>
              <NearbyEssentials latitude={Number(club.latitude)} longitude={Number(club.longitude)} variant="cards" />
            </CineSection>
          )}

          {/* PREGUNTAS AL LOCAL: las que escribe el local en «Mi club», la promo del día y las condiciones de entrada gratis. Junto a
              las opiniones (13/12/2026). */}
          {faqs.length > 0 && (
            <CineSection id="preguntas" title={t("cine.faq")}>
              <div className="-mt-2">
                {faqs.map((f, i) => (
                  <div key={i} className={i > 0 ? "border-t border-white/[0.07]" : ""}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === i ? null : i)}
                      aria-expanded={openFaq === i}
                      className="flex w-full items-center justify-between gap-4 py-3.5 text-left text-[15px] font-bold text-[#f6f4fa]"
                    >
                      {f.q}
                      <Icon name="chevronDown" className={`h-[18px] w-[18px] shrink-0 text-[#8f8a9f] transition-transform ${openFaq === i ? "rotate-180" : ""}`} />
                    </button>
                    <p hidden={openFaq !== i} className="-mt-1 pb-3.5 text-[13px] leading-relaxed text-[#b9b5c6] lg:text-sm">
                      {f.a}
                    </p>
                  </div>
                ))}
              </div>
            </CineSection>
          )}

          {/* OPINIONES: las de Noctua (con las respuestas del local) y las de Google. Al final (13/12/2026): antes salían de lo
              primero y lo que decide la noche (horario, entrada, cómo llegar) quedaba debajo. */}
          <CineSection id="opiniones" auto title={t("clubPage.tabReviews")}>
            <ReviewsBlock
              venueType="club"
              venueId={club.id}
              isOwner={!!userId && club.owner_user_id === userId}
              google={
                <ClubReviews clubId={club.id} rating={displayRating} count={reviewCount} embedded mapsUrl={googleMapsReviewsUrl(club.name, club.address, club.google_place_id)} />
              }
            />
          </CineSection>

          {/* SÍGUELOS: sus redes, su web y su correo. Quien edita ve aquí los campos para ponerlos. */}
          {(hasSocial || isAdmin) && (
            <CineSection id="siguelos" title={t("clubPage.followThem")}>
              <SocialLinks
                variant="tiles"
                table="clubs"
                id={club.id}
                instagram={instagram}
                tiktok={club.tiktok}
                // X (SQL 145): solo cuando la columna ya existe, para no guardar en una que falte.
                twitter={club.twitter}
                xEnabled={"twitter" in club}
                website={club.website}
                showWebsite={isAdmin}
                // Correo (SQL 166): solo cuando la columna ya existe, para no guardar en una que falte.
                email={club.email}
                emailEnabled={"email" in club}
                // Enlace de compra de entradas: con enlace, el pase enseña «Entradas» y cada clic se anota (Admin › Datos › Clics).
                editExtras={[
                  { field: "tickets_url", label: "Entradas", value: club.tickets_url, placeholder: "https://… enlace de compra" },
                  ...("phone" in club ? [{ field: "phone", label: "Teléfono", value: club.phone, placeholder: "+34 932 07 20 52" }] : []),
                ]}
                onClick={(k) => trackClick(k, k === "website_click" ? { host: outboundHost(website) } : undefined)}
              />
            </CineSection>
          )}
          <div className="mt-7 lg:hidden">{footLinks}</div>
        </div>
      </div>

      {/* SIGUE EXPLORANDO: locales parecidos (primero los abiertos esta noche), lo que hay cerca y los accesos al mapa. */}
      {related.length > 0 && (
        <section className="mx-auto mt-16 max-w-[1280px] px-5 lg:px-10" aria-label={t("clubPage.related")}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="cine-st">{relatedTonight ? t("clubPage.relatedTonight") : t("clubPage.related")}</h2>
            <Link
              href="/clubs"
              onClick={() => track("related_click", { itemType: "club", itemId: club.id, itemName: club.name, meta: { to: "all" } })}
              className="shrink-0 text-[13px] font-bold text-[#f5a54a] hover:underline lg:text-sm"
            >
              {t("home.seeAll")}
            </Link>
          </div>
          <ul className="scrollbar-none -mx-5 flex scroll-pl-5 snap-x gap-3 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-4">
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
          </ul>
        </section>
      )}

      <NextStepsRow kind="club" itemId={club.id} name={club.name} neighborhood={club.neighborhood} music={club.music} />

      <ClubsNudgeRow source="club_page" kinds={["map", "essentials"]} className="mt-6 max-w-[1280px] px-5 lg:px-10" />

      {/* BARRA FIJA EN EL MÓVIL: sale cuando el pase ya no se ve. La barra de navegación flotante se coloca encima (lib/useDockLift). */}
      {primary && (
        <div
          ref={actionBarRef}
          className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:hidden ${passOnScreen ? "hidden" : ""}`}
        >
          <div className="pointer-events-auto mx-auto flex max-w-md items-center gap-3 rounded-3xl border border-white/[0.12] bg-[rgba(23,20,32,0.86)] py-2.5 pl-[18px] pr-2.5 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] backdrop-blur-[20px]">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-extrabold text-[#f6f4fa]">{barTitle}</span>
              {barSub && <span className="mt-0.5 block truncate text-xs text-[#8f8a9f]">{barSub}</span>}
            </span>
            <a
              href={primary.href}
              onClick={primary.onClick}
              {...(primary.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="cine-raise flex h-[52px] shrink-0 items-center gap-2 px-5 text-[15px]"
            >
              <Icon name={primary.icon} className="h-5 w-5" />
              {primary.label}
            </a>
          </div>
        </div>
      )}
    </main>
    </ClubPlanProvider>
  )
}
