"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import Header from "../../components/layout/Header"
import BottomNav from "../../components/layout/BottomNav"
import { supabase } from "../../lib/supabase"
import { keepVisibleClubNights } from "../../lib/visibleFavorites"
import { isAdminEmail } from "../../lib/admin"
import { useFavorites } from "../../context/FavoritesContext"
import { EVENTS_HIDDEN } from "../../lib/featureFlags"
import { useLanguage } from "../../context/LanguageContext"
import { getLevelStatus, LEVELS } from "../../lib/xp"
import { Heart, Building2, Camera, Pin, Trash2, MessageSquare, Megaphone, AlarmClock, Bell, ChevronRight, Share2 } from "lucide-react"
import BirthYearSelect from "../../components/ui/BirthYearSelect"
import CountrySelect from "../../components/ui/CountrySelect"
import { createSlug } from "../../lib/slug"
import { notifTexts } from "../../lib/followNotif"
import CheckInDex from "../../components/gamification/CheckInDex"
import { toDateLocale } from "../../lib/dateLocale"
import { ADMIN_EMAIL } from "../../lib/admin"
import DeniedVenuesCard from "../../components/profile/DeniedVenuesCard"
import InstallAppButton from "../../components/system/InstallAppButton"
import LoginWall from "../../components/ui/LoginWall"
import Image from "next/image"
import Wristband from "../../components/profile/Wristband"
import OwnerPass from "../../components/profile/OwnerPass"
import { AVATAR_IMAGE, prepareImageForUpload } from "../../lib/compressImage"
import { clubHoursStatus } from "../../lib/clubHours"
import { nightDate } from "../../lib/picks"
import { TASTE_MUSIC, hasTastes, parseTastes, saveTastes, type Budget, type Tastes } from "../../lib/tastes"
import { drawStoryImage, shareStoryImage, type StoryLine } from "../../lib/storyImage"
import { homeZoneChips } from "../../lib/homeZones"
import { selectAllPages } from "../../lib/fetchAll"
import { CITIES, cityOfClub } from "../../lib/cities"
import { readRememberedCity } from "../../lib/cityMemory"

// Perfil. Rehecho tras la auditoría de octubre 2026: fuera las cifras de relleno ("BCN · Ciudad",
// "🌙 Night owl", "Noctua Member") y los emojis como iconos; arriba, el acceso a todo lo de "tu
// noche" (favoritos, Club Noctua, tu mes, invitar), que antes estaba repartido por la app.
//
// 30/11/2026, perfil nuevo («algo rompedor, de empresa de nivel»; diseño aprobado en Claude Design):
//   · Arriba, tu pulsera de socio del Club Noctua (components/profile/Wristband) del color de tu nivel y con tu número de socio.
//   · Tu historia en una frase: noches fuera, locales distintos, racha y lo que te falta para la siguiente pulsera.
//   · «Esta noche»: lo que pasa hoy en los locales que sigues (si abren, promos de hoy y cambios) y el botón para montar el plan.
//   · Cuatro pestañas en vez de un scroll eterno: Mi noche, Logros, Buzón y Cuenta (/profile#logros, #buzon, #cuenta).
//   · En Cuenta, los interruptores para apagar los avisos de horario, promos o sesiones (profiles.follow_alerts, SQL 153).
// Todo lo que había sigue: solo cambia dónde está.

const timeAgo = (iso: string | null, t: (k: string) => string, locale: string) => {
  if (!iso) return ""
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return t("time.now")
  if (mins < 60) return t("time.minutes").replace("{n}", String(mins))
  const hours = Math.floor(mins / 60)
  if (hours < 24) return t("time.hours").replace("{n}", String(hours))
  const days = Math.floor(hours / 24)
  if (days < 7) return t("time.days").replace("{n}", String(days))
  return new Date(iso).toLocaleDateString(toDateLocale(locale), { day: "numeric", month: "short" })
}

const NOTIF_ICON: Record<string, typeof Bell> = {
  reply: MessageSquare,
  broadcast: Megaphone,
  favorite_reminder: AlarmClock,
  follow_update: Heart,
}

// Los avisos "broadcast" son UNA fila compartida por todos los usuarios (user_id = null), así
// que su estado de leído/prioridad/borrado no puede escribirse en esa fila en Supabase — eso
// cambiaría el aviso para todo el mundo. En vez de eso, cada persona guarda su propio estado en
// su navegador. Usa las mismas claves que el badge de notificaciones del Header, así los dos
// sitios están siempre de acuerdo sobre qué avisos ha leído.
const readBroadcastIds = (): number[] => {
  try {
    return JSON.parse(localStorage.getItem("noctua_read_broadcasts") || "[]")
  } catch { return [] }
}
const pinnedBroadcastIds = (): number[] => {
  try {
    return JSON.parse(localStorage.getItem("noctua_pinned_broadcasts") || "[]")
  } catch { return [] }
}
const hiddenBroadcastIds = (): number[] => {
  try {
    return JSON.parse(localStorage.getItem("noctua_hidden_broadcasts") || "[]")
  } catch { return [] }
}
const addToLocalIdSet = (key: string, id: number) => {
  try {
    const current: number[] = JSON.parse(localStorage.getItem(key) || "[]")
    if (!current.includes(id)) localStorage.setItem(key, JSON.stringify([...current, id]))
  } catch {}
}
const removeFromLocalIdSet = (key: string, id: number) => {
  try {
    const current: number[] = JSON.parse(localStorage.getItem(key) || "[]")
    localStorage.setItem(key, JSON.stringify(current.filter((x) => x !== id)))
  } catch {}
}

const sortByPinned = <T extends { pinned?: boolean | null; created_at?: string | null }>(list: T[]): T[] =>
  [...list].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)
    if (pinDiff !== 0) return pinDiff
    return (b.created_at || "").localeCompare(a.created_at || "")
  })

function ProfileInner() {
  const { favorites } = useFavorites()
  const { t, locale } = useLanguage()
  const ago = (iso: string | null) => timeAgo(iso, t, locale)
  const [pendingDelete, setPendingDelete] = useState<number | null>(null)

  const [userId, setUserId] = useState<string | null>(null)
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState("")
  const [showDeleteModal, setShowDeleteModal] = useState(false)

  const [username, setUsername] = useState("")
  const [newUsername, setNewUsername] = useState("")
  const [birthYear, setBirthYear] = useState("")
  const [birthYearMsg, setBirthYearMsg] = useState("")
  // «Sobre ti» (27/10/2026): género y país, opcionales. Ya no se piden al registrarse.
  const [gender, setGender] = useState("")
  const [country, setCountry] = useState("")
  const [aboutMsg, setAboutMsg] = useState("")
  const [usernameUpdatedAt, setUsernameUpdatedAt] = useState<string | null>(null)
  const [usernameError, setUsernameError] = useState("")
  const [usernameSuccess, setUsernameSuccess] = useState("")
  const [savingUsername, setSavingUsername] = useState(false)
  const [editingUsername, setEditingUsername] = useState(false)

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [xp, setXp] = useState(0)
  const [loginStreakDays, setLoginStreakDays] = useState(0)
  // Nivel efectivo gateado por tiempo (profiles.level_key/level_since). Null hasta que se ejecute
  // supabase/9_niveles_y_moderacion.sql o si la consulta falla por cualquier motivo — en ese caso
  // getLevelStatus cae de vuelta al cálculo de nivel puro por XP, sin romper nada.
  const [levelKey, setLevelKey] = useState<string | null>(null)
  const [levelSince, setLevelSince] = useState<string | null>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [avatarError, setAvatarError] = useState("")

  const [calendarItems, setCalendarItems] = useState<any[]>([])
  const [loadingCalendar, setLoadingCalendar] = useState(true)

  const [recentVisits, setRecentVisits] = useState<any[]>([])
  const [loadingVisits, setLoadingVisits] = useState(true)

  const [inboxTab, setInboxTab] = useState<"notifications" | "messages">("notifications")
  const [notifHistory, setNotifHistory] = useState<any[]>([])
  const [sentMessages, setSentMessages] = useState<any[]>([])
  const [loadingInbox, setLoadingInbox] = useState(true)

  // Los botones "Mi club" / "Mis festivales" solo se enseñan a quien de verdad tiene algo
  // vinculado a su cuenta (owner_user_id en clubs / events) — mostrarlos a todo el mundo solo
  // generaría confusión y mensajes de gente que no es dueña de nada. Las noches de club no
  // llevan link propio aquí: se gestionan dentro de /mi-club, ligadas al club.
  // Quien tiene un club vinculado ve arriba una tarjeta destacada con su club y atajos (30/10/2026).
  const [ownerClub, setOwnerClub] = useState<{ name: string; image: string | null; slug: string | null; hidden: boolean } | null>(null)
  const [ownerUnread, setOwnerUnread] = useState(0)
  const [hasLinkedFestival, setHasLinkedFestival] = useState(false)
  // Organizador de eventos (04/12/2026): como los dueños, sin pulsera ni XP; lleva la acreditación de organizador.
  const [organizer, setOrganizer] = useState<{ title: string; image: string | null; count: number } | null>(null)

  // Pestañas del perfil (30/11/2026). Van en la dirección (#logros, #buzon, #cuenta) para que la campana pueda abrir el buzón
  // directamente y para que «atrás» no te saque de la pestaña.
  type ProfileTab = "noche" | "logros" | "buzon" | "cuenta"
  const [tab, setTab] = useState<ProfileTab>("noche")
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.replace("#", "")
      if (h === "logros" || h === "buzon" || h === "cuenta") setTab(h)
      else if (h === "" || h === "noche") setTab("noche")
    }
    fromHash()
    window.addEventListener("hashchange", fromHash)
    return () => window.removeEventListener("hashchange", fromHash)
  }, [])
  const openTab = (next: ProfileTab) => {
    setTab(next)
    try {
      window.history.replaceState(null, "", next === "noche" ? window.location.pathname : `#${next}`)
    } catch {}
  }

  // Tus gustos (04/12/2026, SQL 159): música, barrios y presupuesto. Se guardan al tocarlos.
  const [tastes, setTastes] = useState<Tastes>({ music: [], zones: [], budget: null })
  const [tastesError, setTastesError] = useState(false)
  const [zoneOptions, setZoneOptions] = useState<{ slug: string; name: string }[] | null>(null)
  // Check-ins con su noche (para la imagen de stories: las noches y los locales de este mes).
  const [checkinRows, setCheckinRows] = useState<{ club_id: number; checkin_date: string }[]>([])
  // Imagen para stories (04/12/2026): se prepara al abrir Logros para que «Compartir» abra el menú al momento.
  const [story, setStory] = useState<{ blob: Blob; url: string } | null>(null)
  const [storyBusy, setStoryBusy] = useState(false)
  const [storyNote, setStoryNote] = useState("")
  const storyJob = useRef(false)

  // Número de socio y avisos apagados (SQL 153). Si aún no se ha ejecutado, la pulsera sale sin número y los avisos, todos encendidos.
  const [memberNo, setMemberNo] = useState<number | null>(null)
  const [followAlerts, setFollowAlerts] = useState<Record<string, boolean>>({})
  const [alertsError, setAlertsError] = useState(false)
  // Tu historia: noches distintas con check-in y locales distintos (club_checkins, lo mismo que cuenta «Donde más vas»).
  const [checkinStats, setCheckinStats] = useState<{ nights: number; venues: number } | null>(null)

  useEffect(() => {
    const getUser = async () => {
      const { data } = await supabase.auth.getUser()
      if (!data.user) { window.location.href = "/login"; return }
      setUserId(data.user.id)
      setEmail(data.user.email || "")

      const { data: profile } = await supabase.from("profiles").select("username, username_updated_at, avatar_url, xp, birth_year, login_streak_days, gender, country").eq("id", data.user.id).single()
      if (profile) {
        setUsername(profile.username || "")
        setNewUsername(profile.username || "")
        setUsernameUpdatedAt(profile.username_updated_at || null)
        // La cuenta oficial de Noctua lleva el logo como foto si no se ha subido otra.
        setAvatarUrl(profile.avatar_url || (isAdminEmail(data.user.email) ? "/noctua_logo.png" : null))
        setXp(profile.xp || 0)
        setBirthYear(profile.birth_year ? String(profile.birth_year) : "")
        setGender(profile.gender || "")
        setCountry(profile.country || "")
        setLoginStreakDays(profile.login_streak_days || 0)
      }

      // Consulta aparte y a propósito: si las columnas level_key/level_since todavía no existen
      // (no se ha ejecutado supabase/9_niveles_y_moderacion.sql), esta llamada falla sola sin
      // tumbar el resto de la página — getLevelStatus ya sabe comportarse igual que antes sin ellas.
      try {
        const { data: levelData, error: levelError } = await supabase
          .from("profiles")
          .select("level_key, level_since")
          .eq("id", data.user.id)
          .maybeSingle()
        if (!levelError && levelData) {
          setLevelKey(levelData.level_key || null)
          setLevelSince(levelData.level_since || null)
        }
      } catch {}

      try {
        const { data: extra, error: extraError } = await supabase.from("profiles").select("member_no, follow_alerts").eq("id", data.user.id).maybeSingle()
        if (!extraError && extra) {
          setMemberNo(typeof extra.member_no === "number" ? extra.member_no : null)
          setFollowAlerts(extra.follow_alerts && typeof extra.follow_alerts === "object" ? (extra.follow_alerts as Record<string, boolean>) : {})
        }
      } catch {}

      // Gustos aparte (SQL 159): si aún no está la columna, el resto del perfil carga igual.
      try {
        const { data: tRow, error: tErr } = await supabase.from("profiles").select("tastes").eq("id", data.user.id).maybeSingle()
        if (!tErr && tRow) setTastes(parseTastes((tRow as { tastes?: unknown }).tastes))
      } catch {}

      try {
        const { data: rows } = await supabase.from("club_checkins").select("club_id, checkin_date").eq("user_id", data.user.id)
        const list = (rows || []) as { club_id: number; checkin_date: string }[]
        setCheckinRows(list)
        setCheckinStats({ nights: new Set(list.map((r) => r.checkin_date)).size, venues: new Set(list.map((r) => r.club_id)).size })
      } catch {
        setCheckinStats({ nights: 0, venues: 0 })
      }

      const [{ data: ownedClub }, { data: ownedFestivals, count: festCount }] = await Promise.all([
        supabase.from("clubs").select("id, name, image, slug, hidden").eq("owner_user_id", data.user.id).maybeSingle(),
        supabase.from("events").select("id, title, image", { count: "exact" }).eq("owner_user_id", data.user.id).order("date", { ascending: false }).limit(1),
      ])
      if (ownedClub) {
        setOwnerClub({
          name: ownedClub.name || "",
          image: ownedClub.image || null,
          slug: ownedClub.slug || null,
          hidden: !!ownedClub.hidden,
        })
      }
      const festRows = (ownedFestivals || []) as { id: number; title: string | null; image: string | null }[]
      const ownedFestival = festRows[0] || null
      setHasLinkedFestival(!!ownedFestival)
      if (ownedFestival) setOrganizer({ title: ownedFestival.title || "", image: ownedFestival.image || null, count: festCount ?? festRows.length })

      // Mensajes de Noctua sin leer en el buzón de propietarios (supabase/59). Si falla, no se avisa.
      if (ownedClub || ownedFestival) {
        const { count } = await supabase
          .from("owner_messages")
          .select("id", { count: "exact", head: true })
          .eq("owner_user_id", data.user.id)
          .eq("sender", "admin")
          .is("read_at", null)
        setOwnerUnread(count || 0)
      }

      setLoading(false)
    }
    getUser()
  }, [])

  useEffect(() => {
    const loadCalendar = async () => {
      setLoadingCalendar(true)

      const eventIds = favorites.filter((f) => f.item_type === "event").map((f) => f.item_id)
      const clubEventIds = favorites.filter((f) => f.item_type === "club_event").map((f) => f.item_id)

      const [eventsRes, clubEventsRes] = await Promise.all([
        eventIds.length > 0 ? supabase.from("events").select("*").in("id", eventIds).eq("hidden", false) : Promise.resolve({ data: [] as any[] }),
        clubEventIds.length > 0 ? supabase.from("club_events").select("*").in("id", clubEventIds) : Promise.resolve({ data: [] as any[] }),
      ])
      // Lo que ya no está en la web (evento oculto o noche de un local oculto) no sale (11/12/2026).
      const visibleNights = await keepVisibleClubNights((clubEventsRes.data || []) as any[])

      const merged = [
        ...(eventsRes.data || []).map((e: any) => ({
          id: e.id,
          kind: "event" as const,
          title: e.title,
          date: e.date,
          time: e.start_time,
          slug: e.slug || createSlug(e.title || ""),
        })),
        ...visibleNights.map((e: any) => ({
          id: e.id,
          kind: "club_event" as const,
          title: e.title || e.name || t("clubEvent.defaultClubName"),
          date: e.date,
          time: e.start_time || e.time,
          slug: null,
        })),
      ]

      merged.sort((a, b) => (a.date || "").localeCompare(b.date || ""))
      setCalendarItems(merged)
      setLoadingCalendar(false)
    }
    loadCalendar()
  }, [favorites])

  // Cuántos favoritos hay de verdad (04/11/2026). El contador de arriba usaba favorites.length, que
  // incluye eventos ocultos y favoritos de locales que ya no existen; /favorites solo enseña los que
  // existen, y por eso el perfil decía 6 y la lista tenía 2. Ahora se cuentan igual que allí.
  const [, setFavShown] = useState<number | null>(null)
  // «Locales que sigues» (29/11/2026): los mismos favoritos de locales de siempre, ahora con nombre y foto para enseñarlos en el perfil.
  type FollowedClub = {
    id: number
    name: string
    slug: string | null
    image: string | null
    hours?: string | null
    open_days?: string[] | null
    flash_promo?: string | null
    flash_promo_night?: string | null
  }
  const [followedClubs, setFollowedClubs] = useState<FollowedClub[] | null>(null)
  useEffect(() => {
    let cancelled = false
    const countShown = async () => {
      const ids = (type: string) => favorites.filter((f) => f.item_type === type).map((f) => f.item_id)
      const clubIds = ids("club")
      const clubEventIds = ids("club_event")
      const eventIds = EVENTS_HIDDEN ? [] : ids("event")
      const count = async (table: string, list: number[]) => {
        if (list.length === 0) return 0
        // Solo lo que sigue en la web (11/12/2026): eventos no ocultos y noches de locales no ocultos.
        if (table === "events") {
          const { data } = await supabase.from("events").select("id").in("id", list).eq("hidden", false)
          return (data || []).length
        }
        const { data } = await supabase.from(table).select("id, club_id").in("id", list)
        return (await keepVisibleClubNights((data || []) as { id: number; club_id?: number | null }[])).length
      }
      const loadClubs = async () => {
        if (clubIds.length === 0) return []
        // Con horario y promo flash para «Esta noche» (30/11/2026). Si esas columnas fallaran, se piden sin ellas.
        let res = await supabase.from("clubs").select("id, name, slug, image, hours, open_days, flash_promo, flash_promo_night").in("id", clubIds).eq("hidden", false)
        if (res.error) res = (await supabase.from("clubs").select("id, name, slug, image").in("id", clubIds).eq("hidden", false)) as typeof res
        // En el orden en que se siguieron, el último primero.
        const byId = new Map(((res.data || []) as FollowedClub[]).map((c) => [c.id, c]))
        return [...clubIds].reverse().map((id) => byId.get(id)).filter((c): c is FollowedClub => !!c)
      }
      const [clubs, b, c] = await Promise.all([loadClubs(), count("club_events", clubEventIds), count("events", eventIds)])
      if (!cancelled) {
        setFollowedClubs(clubs)
        setFavShown(clubs.length + b + c)
      }
    }
    countShown()
    return () => {
      cancelled = true
    }
  }, [favorites])

  useEffect(() => {
    if (!userId) return
    const loadRecentVisits = async () => {
      setLoadingVisits(true)
      // Traemos más de la cuenta porque un mismo club/evento puede aparecer varias veces
      // (visitas repetidas) — nos quedamos solo con la más reciente de cada uno.
      const { data } = await supabase
        .from("analytics")
        .select("item_type, item_id, item_name, created_at")
        .eq("user_id", userId)
        .eq("event_type", "page_view")
        .order("created_at", { ascending: false })
        .limit(40)

      const seen = new Set<string>()
      const unique: any[] = []
      for (const row of data || []) {
        const key = `${row.item_type}-${row.item_id}`
        if (seen.has(key)) continue
        seen.add(key)
        unique.push(row)
        if (unique.length >= 6) break
      }
      setRecentVisits(unique)
      setLoadingVisits(false)
    }
    loadRecentVisits()
  }, [userId])

  useEffect(() => {
    if (!userId || !email) return
    const loadInbox = async () => {
      setLoadingInbox(true)
      const [notifRes, messagesRes] = await Promise.all([
        // Antes esto era .eq("user_id", userId), lo que excluía los avisos "broadcast" del admin
        // (user_id = null) — nunca aparecían en el buzón de nadie. Con .or() se incluyen también.
        supabase.from("notifications").select("*").or(`user_id.eq.${userId},user_id.is.null`).order("created_at", { ascending: false }).limit(50),
        // 11/12/2026: por user_id (la cuenta), con permiso de lectura propio (SQL 167). Antes no había permiso y salía siempre vacío.
        supabase.from("contact_messages").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
      ])

      const readIds = readBroadcastIds()
      const pinnedIds = pinnedBroadcastIds()
      const hiddenIds = hiddenBroadcastIds()
      const withLocalState = (notifRes.data || [])
        .filter((n: any) => n.type !== "broadcast" || !hiddenIds.includes(n.id))
        .map((n: any) => (n.type === "broadcast" ? { ...n, read: readIds.includes(n.id), pinned: pinnedIds.includes(n.id) } : n))

      setNotifHistory(sortByPinned(withLocalState))
      setSentMessages(sortByPinned(messagesRes.data || []))
      setLoadingInbox(false)
    }
    loadInbox()
  }, [userId, email])

  const canChangeUsername = () => {
    if (!usernameUpdatedAt) return true
    const lastChange = new Date(usernameUpdatedAt)
    const now = new Date()
    const daysDiff = (now.getTime() - lastChange.getTime()) / (1000 * 60 * 60 * 24)
    return daysDiff >= 30
  }

  const daysUntilChange = () => {
    if (!usernameUpdatedAt) return 0
    const lastChange = new Date(usernameUpdatedAt)
    const now = new Date()
    const daysDiff = (now.getTime() - lastChange.getTime()) / (1000 * 60 * 60 * 24)
    return Math.ceil(30 - daysDiff)
  }

  const saveBirthYear = async (v: string) => {
    setBirthYear(v)
    setBirthYearMsg("")
    if (!userId) return
    const { error } = await supabase.from("profiles").update({ birth_year: v ? Number(v) : null }).eq("id", userId)
    setBirthYearMsg(error ? t("profilePage.saveError") : t("profilePage.saved"))
  }

  const saveAbout = async (field: "gender" | "country", value: string) => {
    if (field === "gender") setGender(value)
    else setCountry(value)
    setAboutMsg("")
    if (!userId) return
    const { error } = await supabase.from("profiles").update({ [field]: value || null }).eq("id", userId)
    setAboutMsg(error ? t("profilePage.saveError") : t("profilePage.saved"))
  }

  // Encender o apagar un tipo de aviso de los locales que sigues (SQL 153).
  const toggleAlert = async (key: "hours" | "promo" | "session") => {
    if (!userId) return
    const next = { ...followAlerts, [key]: followAlerts[key] === false }
    setFollowAlerts(next)
    setAlertsError(false)
    const { error } = await supabase.from("profiles").update({ follow_alerts: next }).eq("id", userId)
    if (error) {
      setFollowAlerts(followAlerts)
      setAlertsError(true)
    }
  }

  const updateTastes = async (next: Tastes) => {
    if (!userId) return
    const before = tastes
    setTastes(next)
    setTastesError(false)
    const ok = await saveTastes(userId, next)
    if (!ok) {
      setTastes(before)
      setTastesError(true)
    }
  }
  const toggleTaste = (kind: "music" | "zones", value: string) => {
    const list = tastes[kind]
    const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value].slice(0, kind === "zones" ? 6 : 12)
    updateTastes({ ...tastes, [kind]: next })
  }
  const pickBudget = (b: Budget) => updateTastes({ ...tastes, budget: tastes.budget === b ? null : b })
  // «música latina» → «Música latina» (las claves areas.style.* van en minúscula para usarlas dentro de frases).
  const styleName = (slug: string) => {
    const v = t(`areas.style.${slug}`)
    return v.charAt(0).toUpperCase() + v.slice(1)
  }
  const goToTastes = () => {
    openTab("cuenta")
    setTimeout(() => document.getElementById("gustos")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60)
  }

  const saveUsername = async () => {
    setUsernameError("")
    setUsernameSuccess("")
    if (!newUsername || newUsername.length < 3) { setUsernameError(t("profile.username_too_short")); return }
    if (newUsername === username) { setEditingUsername(false); return }
    if (!canChangeUsername()) { setUsernameError(t("profile.days_until_change").replace("{days}", String(daysUntilChange()))); return }

    setSavingUsername(true)
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) return

    const { error } = await supabase.from("profiles").update({
      username: newUsername.toLowerCase().trim(),
      username_updated_at: new Date().toISOString(),
    }).eq("id", userData.user.id)

    setSavingUsername(false)

    if (error) {
      if (error.code === "23505") {
        setUsernameError(t("profile.username_taken"))
      } else {
        setUsernameError(error.message)
      }
      return
    }

    setUsername(newUsername.toLowerCase().trim())
    setUsernameUpdatedAt(new Date().toISOString())
    setUsernameSuccess(t("profile.username_updated"))
    setEditingUsername(false)
  }

  const uploadAvatar = async (file: File) => {
    if (!userId) return
    setAvatarError("")

    if (!file.type.startsWith("image/")) { setAvatarError(t("profile.avatar_must_be_image")); return }

    setUploadingAvatar(true)
    // 04/12/2026: se reduce a 600 px antes de subirla (una foto del móvil pesaba varios MB para verse a 80 px).
    const prepared = await prepareImageForUpload(file, AVATAR_IMAGE)
    if (prepared.blob.size > 5 * 1024 * 1024) {
      setUploadingAvatar(false)
      setAvatarError(t("profile.avatar_too_big"))
      return
    }
    // Carpeta = userId, así las políticas de Storage solo dejan a cada usuario subir/borrar
    // dentro de su propia carpeta (auth.uid() = primer segmento de la ruta).
    const fileName = `${userId}/avatar-${Date.now()}.${prepared.ext}`

    const { error: uploadError } = await supabase.storage.from("avatars").upload(fileName, prepared.blob, { upsert: true, contentType: prepared.contentType })
    if (uploadError) {
      setUploadingAvatar(false)
      setAvatarError(uploadError.message)
      return
    }

    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(fileName)
    const publicUrl = pub.publicUrl

    const { error: updateError } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", userId)
    setUploadingAvatar(false)
    if (updateError) { setAvatarError(updateError.message); return }

    setAvatarUrl(publicUrl)
  }

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) uploadAvatar(file)
    e.target.value = ""
  }

  const logout = async () => {
    await supabase.auth.signOut()
    window.location.href = "/login"
  }

  const askDeleteAccount = () => {
    setDeleteError("")
    if (email === ADMIN_EMAIL) { setDeleteError(t("profilePage.adminNoDelete")); return }
    setShowDeleteModal(true)
  }

  const confirmDeleteAccount = async () => {
    setShowDeleteModal(false)
    setDeleting(true)
    // Borrar la cuenta (delete_current_user) elimina los datos de la base de datos, pero NO los archivos
    // del almacenamiento: las fotos de perfil (un archivo nuevo cada vez que se cambia la foto) se
    // quedaban publicadas para siempre. Se borran aquí, antes, mientras la sesión sigue activa. Si falla,
    // no se bloquea el borrado de la cuenta.
    if (userId) {
      try {
        const { data: files } = await supabase.storage.from("avatars").list(userId, { limit: 200 })
        if (files && files.length > 0) {
          await supabase.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`))
        }
      } catch {
        /* se sigue con el borrado de la cuenta */
      }
    }
    const { error } = await supabase.rpc("delete_current_user")
    if (error) { setDeleteError(error.message); setDeleting(false); return }
    await supabase.auth.signOut()
    window.location.href = "/signup"
  }

  const toggleNotifRead = async (id: number, current: boolean) => {
    const next = !current
    const notif = notifHistory.find((n) => n.id === id)
    setNotifHistory((prev) => prev.map((n) => (n.id === id ? { ...n, read: next } : n)))

    if (notif?.type === "broadcast") {
      // Fila compartida por todos los usuarios: el estado de leído se guarda solo en este
      // navegador, nunca se escribe en la fila de Supabase (afectaría a todo el mundo).
      if (next) addToLocalIdSet("noctua_read_broadcasts", id)
      else removeFromLocalIdSet("noctua_read_broadcasts", id)
      return
    }
    await supabase.from("notifications").update({ read: next }).eq("id", id)
  }

  const toggleNotifPinned = async (id: number, current: boolean) => {
    const next = !current
    const notif = notifHistory.find((n) => n.id === id)
    setNotifHistory((prev) => sortByPinned(prev.map((n) => (n.id === id ? { ...n, pinned: next } : n))))

    if (notif?.type === "broadcast") {
      if (next) addToLocalIdSet("noctua_pinned_broadcasts", id)
      else removeFromLocalIdSet("noctua_pinned_broadcasts", id)
      return
    }
    await supabase.from("notifications").update({ pinned: next }).eq("id", id)
  }

  const deleteNotif = async (id: number) => {
    const notif = notifHistory.find((n) => n.id === id)
    setNotifHistory((prev) => prev.filter((n) => n.id !== id))

    if (notif?.type === "broadcast") {
      // No se borra la fila (es de todos) — solo se oculta para este usuario/navegador.
      addToLocalIdSet("noctua_hidden_broadcasts", id)
      return
    }
    await supabase.from("notifications").delete().eq("id", id)
  }

  const toggleMessagePinned = async (id: number, current: boolean) => {
    const next = !current
    setSentMessages((prev) => sortByPinned(prev.map((m) => (m.id === id ? { ...m, pinned: next } : m))))
    await supabase.from("contact_messages").update({ pinned: next }).eq("id", id)
  }

  // Borrar un mensaje pide una segunda pulsación (antes salía un confirm() del navegador).
  const deleteMessage = async (id: number) => {
    if (pendingDelete !== id) {
      setPendingDelete(id)
      return
    }
    setPendingDelete(null)
    setSentMessages((prev) => prev.filter((m) => m.id !== id))
    await supabase.from("contact_messages").delete().eq("id", id)
  }

  // Barrios para «Por dónde sales» (04/12/2026): los que tienen más locales en tu ciudad. Se piden al abrir Cuenta.
  useEffect(() => {
    if (tab !== "cuenta" || zoneOptions !== null) return
    let cancelled = false
    const city = readRememberedCity() ?? "barcelona"
    selectAllPages((from, to) => supabase.from("clubs").select("neighborhood, city, latitude, longitude").eq("hidden", false).order("id").range(from, to))
      .then((res) => {
        if (cancelled) return
        const rows = ((res.data || []) as unknown as Record<string, unknown>[]).filter((c) => cityOfClub(c as never) === city)
        setZoneOptions(homeZoneChips(rows as never, 12).map((z) => ({ slug: z.slug, name: z.name })))
        // (en tus gustos se guarda el nombre del barrio)
      })
      .catch(() => !cancelled && setZoneOptions([]))
    return () => {
      cancelled = true
    }
  }, [tab, zoneOptions])

  // Imagen para stories (04/12/2026): se dibuja al abrir Logros con tus noches y tus locales de este mes (o de siempre, si este
  // mes aún no has salido) para que al tocar «Compartir» se abra el menú del móvil al instante.
  useEffect(() => {
    if (tab !== "logros" || ownerClub || organizer || story || storyJob.current || checkinStats === null) return
    storyJob.current = true
    setStoryBusy(true)
    ;(async () => {
      const lv = getLevelStatus(xp, levelKey, levelSince)
      const cityName = CITIES[readRememberedCity() ?? "barcelona"].name
      const monthKey = nightDate().slice(0, 7)
      const monthRows = checkinRows.filter((r) => r.checkin_date?.startsWith(monthKey))
      const rows = monthRows.length > 0 ? monthRows : checkinRows
      const monthName = new Date(`${monthKey}-15T12:00:00`).toLocaleDateString(toDateLocale(locale), { month: "long" })
      const title = (monthRows.length > 0 ? t("profilePage.shareMonthTitle").replace("{month}", monthName) : t("profilePage.shareAllTitle")).replace("{city}", cityName)
      const lines: StoryLine[] = []
      if (rows.length === 0) {
        lines.push({ text: t("profilePage.shareNew") })
      } else {
        const nights = new Set(rows.map((r) => r.checkin_date)).size
        const counts = new Map<number, number>()
        for (const r of rows) counts.set(r.club_id, (counts.get(r.club_id) || 0) + 1)
        lines.push({ big: String(nights), text: nights === 1 ? t("profilePage.shareNight") : t("profilePage.shareNights") })
        lines.push({ big: String(counts.size), text: counts.size === 1 ? t("profilePage.shareVenue") : t("profilePage.shareVenues") })
        const topId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
        if (topId) {
          const { data: top } = await supabase.from("clubs").select("name").eq("id", topId).maybeSingle()
          const name = (top as { name?: string } | null)?.name
          if (name) lines.push({ text: t("profilePage.shareTop"), strong: name })
        }
      }
      const blob = await drawStoryImage({
        title,
        username: username ? `@${username}` : t("profilePage.bandClub"),
        levelName: t(`levels.${lv.current.key}`),
        levelColor: lv.current.color,
        clubLabel: t("profilePage.bandClub"),
        memberLabel: memberNo ? t("profilePage.bandMember").replace("{n}", String(memberNo).padStart(4, "0")) : null,
        lines,
        footer: t("profilePage.shareFooter"),
        site: "noctuaapp.com",
      })
      if (blob) setStory({ blob, url: URL.createObjectURL(blob) })
    })()
      .catch(() => {})
      .finally(() => {
        storyJob.current = false
        setStoryBusy(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, checkinStats, story])

  useEffect(() => () => {
    if (story) URL.revokeObjectURL(story.url)
  }, [story])

  const shareStory = async () => {
    if (!story) return
    setStoryNote("")
    const res = await shareStoryImage(story.blob, "noctua-mi-noche.png")
    if (res === "downloaded") setStoryNote(t("profilePage.shareSaved"))
  }

  if (loading) {
    return (
      <>
        <Header />
        <main className="flex min-h-screen items-center justify-center bg-night text-ink">
          <p className="text-sm text-zinc-400">{t("common.loading")}</p>
        </main>
      </>
    )
  }

  const initials = username ? username.slice(0, 2).toUpperCase() : email.slice(0, 2).toUpperCase()
  const today = new Date().toISOString().split("T")[0]
  const unreadCount = notifHistory.filter((n) => !n.read).length
  const isAdmin = email === ADMIN_EMAIL
  // Antes el admin se veía siempre a nivel Élite al 100% sin tocar su XP real — pero eso hacía
  // que Noc se quedara fijo en el color de Élite y que el XP mostrado no coincidiera con la
  // insignia. Ahora el admin ve su nivel y su XP real, igual que cualquier usuario.
  const level = getLevelStatus(xp, levelKey, levelSince)
  // Dueño de un local (04/12/2026): no lleva pulsera ni gana XP (supabase/160); lleva la acreditación de su local, sin la
  // pestaña Logros. Su color es el violeta de Noctua en vez del de un nivel.
  const isOwner = !!ownerClub || !!organizer
  const accent = isOwner ? "#a08bff" : level.current.color
  const fmtN = (n: number) => n.toLocaleString(toDateLocale(locale))

  // Tu historia en una frase (30/11/2026): «14 noches fuera, 9 locales distintos y 4 días seguidos entrando.»
  // Las partes se unen con la «y» de cada idioma (Intl.ListFormat) y los números van en la letra de los títulos.
  const clause = (key: string, n: number) => {
    const [a, b] = t(key).split("{n}")
    return (
      <>
        {a}
        <strong className="font-display font-bold text-ink">{fmtN(n)}</strong>
        {b ?? ""}
      </>
    )
  }
  const clauses: React.ReactNode[] = []
  if (checkinStats && checkinStats.nights > 0) clauses.push(clause(checkinStats.nights === 1 ? "profilePage.nightsOne" : "profilePage.nightsMany", checkinStats.nights))
  if (checkinStats && checkinStats.venues > 0) clauses.push(clause(checkinStats.venues === 1 ? "profilePage.venuesOne" : "profilePage.venuesMany", checkinStats.venues))
  if (loginStreakDays > 1) clauses.push(clause("profilePage.streakMany", loginStreakDays))
  let storyLine: React.ReactNode = null
  if (checkinStats !== null) {
    if (clauses.length === 0) storyLine = t("profilePage.storyEmpty")
    else {
      let parts: { type: string; value: string }[]
      try {
        parts = new Intl.ListFormat(toDateLocale(locale), { style: "long", type: "conjunction" }).formatToParts(clauses.map((_, i) => `#${i}`))
      } catch {
        parts = clauses.flatMap((_, i) => [...(i ? [{ type: "literal", value: ", " }] : []), { type: "element", value: `#${i}` }])
      }
      let ci = 0
      storyLine = (
        <>
          {parts.map((part, i) => (part.type === "element" ? <span key={i}>{clauses[ci++]}</span> : <span key={i}>{part.value}</span>))}.
        </>
      )
    }
  }
  // «Te faltan 560 XP para Platino.» con «560 XP» en el color de tu pulsera.
  const nextTpl = level.next ? t("profilePage.nextLevel").replace("{level}", t(`levels.${level.next.key}`)) : ""
  const [nextBefore, nextAfterRaw] = nextTpl.split("{n}")
  const nextParts = [nextBefore || "", `${fmtN(level.xpToNext ?? 0)} XP`, (nextAfterRaw || "").replace(/^\s*XP/, "")]

  // Esta noche: lo que pasa hoy en los locales que sigues (cambios y promos de las últimas horas, promo flash de hoy y quién abre).
  const night = nightDate()
  const tonightDateLabel = (() => {
    const d = new Date(`${night}T12:00:00`).toLocaleDateString(toDateLocale(locale), { weekday: "long", day: "numeric", month: "long" })
    return d.charAt(0).toUpperCase() + d.slice(1)
  })()
  type TonightItem = { key: string; pre: string; club: string; post: string; tag: string; color: string; href: string }
  const splitAround = (text: string, name: string) => {
    const at = name ? text.indexOf(name) : -1
    return at >= 0 ? { pre: text.slice(0, at), club: name, post: text.slice(at + name.length) } : { pre: "", club: "", post: text }
  }
  const clubHref = (c: { slug: string | null; name: string }) => `/clubs/${c.slug || createSlug(c.name)}`
  const changes: TonightItem[] = []
  const promos: TonightItem[] = []
  const opens: TonightItem[] = []
  const promoClubs = new Set<number>()
  for (const n of notifHistory) {
    if (n.type !== "follow_update" || !n.created_at || Date.now() - new Date(n.created_at).getTime() > 18 * 3600e3) continue
    const isPromo = n.change_kind === "promo"
    if (isPromo && n.club_id) promoClubs.add(n.club_id)
    const item = {
      key: `n${n.id}`,
      ...splitAround(notifTexts(n, t).title, n.club_name || ""),
      tag: isPromo ? t("profilePage.tagPromo") : t("profilePage.tagChange"),
      color: isPromo ? "#f472b6" : "#fbbf24",
      href: typeof n.link === "string" && n.link.startsWith("/") ? n.link : "/favorites",
    }
    if (isPromo) promos.push(item)
    else changes.push(item)
  }
  for (const c of followedClubs || []) {
    if (c.flash_promo && c.flash_promo_night === night && !promoClubs.has(c.id)) {
      promos.push({ key: `p${c.id}`, pre: "", club: c.name, post: `: ${c.flash_promo}`, tag: t("profilePage.tagPromo"), color: "#f472b6", href: clubHref(c) })
    }
    const st = clubHoursStatus(c.hours, c.open_days)
    if (st) {
      const tpl = (st.open ? t("profilePage.tonightOpenNow") : t("profilePage.tonightOpens")).replace("{time}", st.at)
      const [pre, post] = tpl.split("{club}")
      opens.push({ key: `o${c.id}`, pre: pre || "", club: c.name, post: post || "", tag: st.open ? t("profilePage.tagOpenNow") : t("profilePage.tagOpen"), color: "#34d399", href: clubHref(c) })
    }
  }
  const tonightItems = [...changes.slice(0, 2), ...promos.slice(0, 2), ...opens].slice(0, 5)

  type TabDef = { id: "noche" | "logros" | "buzon" | "cuenta"; label: string; badge: number }
  const tabs: TabDef[] = [
    { id: "noche", label: t("profilePage.tabNight"), badge: 0 },
    ...(isOwner ? [] : [{ id: "logros" as const, label: t("profilePage.tabAchievements"), badge: 0 }]),
    { id: "buzon", label: t("profilePage.tabInbox"), badge: unreadCount },
    { id: "cuenta", label: t("profilePage.tabAccount"), badge: 0 },
  ]

  const card = "rounded-card border border-white/10 bg-surface p-5 sm:p-6"
  const h2 = "text-lg font-semibold text-ink"
  const pill = (active: boolean) =>
    `rounded-full px-4 py-2 text-sm font-semibold transition ${active ? "bg-white text-night" : "border border-transparent bg-[#23202d] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-[#2c2937]"}`
  const ghostBtn = "btn-pill btn-secondary px-5 py-2.5 text-sm"
  const iconBtn = "rounded-ctl p-1.5 transition"


  return (
    <>
      <Header />
      {/* Fondo (05/12/2026, «sigo viendo fea la página, con el fondo ese lila difuminado»): el mismo negro noche que el resto de
          la web, sin degradados. El color de tu nivel queda solo en la pulsera y en el aro de la foto. (Del 04/12 al 05/12 fue
          un violeta más claro con un brillo detrás de la pulsera.) */}
      <main className="noc-profile min-h-screen overflow-x-clip bg-night pb-40 text-ink">
        <section className="mx-auto max-w-3xl px-4 pt-8 sm:pt-12">
          <div className="flex items-center gap-4">
            {/* Ventaja propia de la app (no depende de ningún local): el aro del avatar lleva el
                color de tu nivel, así se nota de un vistazo sin tener que entrar a mirarlo. */}
            <label
              className="group relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center rounded-full ring-[3px] ring-offset-2 ring-offset-night"
              style={{ ["--tw-ring-color" as any]: accent }}
              aria-label={t("profilePage.changePhoto")}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" className="h-20 w-20 rounded-full object-cover" />
              ) : (
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand text-2xl font-semibold text-white">{initials}</span>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-night bg-white text-night">
                {uploadingAvatar ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-night/30 border-t-night" /> : <Camera size={14} />}
              </span>
              <input type="file" accept="image/*" className="sr-only" onChange={handleAvatarChange} disabled={uploadingAvatar} />
            </label>
            <div className="min-w-0">
              <h1 className="font-display truncate text-2xl sm:text-3xl">{username ? `@${username}` : t("profile.title")}</h1>
              <p className="mt-1 truncate text-sm text-zinc-400">{email}</p>
            </div>
          </div>
          {avatarError && <p className="mt-3 text-sm text-red-300">{avatarError}</p>}

        </section>

        {/* La pulsera de socio: lo primero que se ve (30/11/2026). Al tocarla, la pestaña Logros.
            Si eres dueño de un local, en su lugar tu acreditación de local (04/12/2026), que lleva a «Mi club». */}
        {organizer && !ownerClub ? (
          <div className="mx-auto max-w-3xl">
            <OwnerPass
              clubName={organizer.count > 1 ? t("profilePage.passEvents").replace("{n}", String(organizer.count)) : organizer.title}
              clubImage={organizer.image}
              passLabel={t("profilePage.passLabelOrganizer")}
              roleLabel={t("profilePage.passRoleOrganizer")}
              status={ownerUnread > 0 ? (ownerUnread === 1 ? t("profilePage.ownerCardUnreadOne") : t("profilePage.ownerCardUnreadMany").replace("{n}", String(ownerUnread))) : null}
              statusTone={ownerUnread > 0 ? "warn" : "dim"}
              href="/mi-festival"
              ariaLabel={t("profilePage.passAriaOrganizer")}
            />
          </div>
        ) : ownerClub ? (
          <div className="mx-auto max-w-3xl">
            <OwnerPass
              clubName={ownerClub.name}
              clubImage={ownerClub.image}
              passLabel={t("profilePage.passLabel")}
              roleLabel={t("profilePage.passRole")}
              status={
                ownerClub.hidden
                  ? t("profilePage.ownerCardHidden")
                  : ownerUnread > 0
                    ? ownerUnread === 1
                      ? t("profilePage.ownerCardUnreadOne")
                      : t("profilePage.ownerCardUnreadMany").replace("{n}", String(ownerUnread))
                    : null
              }
              statusTone={ownerClub.hidden || ownerUnread > 0 ? "warn" : "dim"}
              ariaLabel={t("profilePage.passAria").replace("{club}", ownerClub.name)}
            />
          </div>
        ) : (
        <div className="mx-auto max-w-3xl">
          <Wristband
            color={level.current.color}
            levelName={t(`levels.${level.current.key}`)}
            clubLabel={t("profilePage.bandClub")}
            memberLabel={memberNo ? t("profilePage.bandMember").replace("{n}", String(memberNo).padStart(4, "0")) : null}
            ariaLabel={t("profilePage.bandAria").replace("{level}", t(`levels.${level.current.key}`))}
            onClick={() => openTab("logros")}
          />
        </div>
        )}

        {/* Tu historia, en una frase (los dueños no: no tienen nivel ni XP) */}
        <section className="mx-auto max-w-3xl px-4">
          {!isOwner && (
          <p className="mt-9 text-[17px] leading-relaxed text-zinc-300">
            {storyLine}{" "}
            {level.unlocksAt ? (
              <span className="text-zinc-300">
                {t("levels.waitingUntil").replace("{date}", level.unlocksAt.toLocaleDateString(toDateLocale(locale), { day: "numeric", month: "short" }))}
              </span>
            ) : level.next ? (
              <span>
                {nextParts[0]}
                <span className="font-bold" style={{ color: accent }}>
                  {nextParts[1]}
                </span>
                {nextParts[2]}
              </span>
            ) : (
              <span>{t("levels.maxLevel")}</span>
            )}
          </p>
          )}

          {/* Tus gustos (04/12/2026): de un vistazo, y a un toque de cambiarlos en Cuenta. */}
          <div className={`${isOwner ? "mt-7" : "mt-4"} flex flex-wrap items-center gap-2`}>
            {hasTastes(tastes) ? (
              <>
                {tastes.music.map((m) => (
                  <span key={`m-${m}`} className="rounded-2xl bg-[#f472b6]/[0.14] px-3 py-1.5 text-[13px] font-semibold text-[#f9a8d4]">
                    {styleName(m)}
                  </span>
                ))}
                {tastes.zones.map((z) => (
                  <span key={`z-${z}`} className="rounded-2xl bg-[#60a5fa]/[0.14] px-3 py-1.5 text-[13px] font-semibold text-[#93c5fd]">
                    {z}
                  </span>
                ))}
                {tastes.budget && tastes.budget !== "any" && (
                  <span className="rounded-2xl bg-[#34d399]/[0.14] px-3 py-1.5 text-[13px] font-semibold text-[#6ee7b7]">
                    {tastes.budget === "free" ? t("profilePage.budgetFree") : t("profilePage.budget15")}
                  </span>
                )}
                <button type="button" onClick={goToTastes} className="px-1 py-1.5 text-[13px] font-semibold text-brand-soft hover:underline">
                  {t("profilePage.tastesChange")}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={goToTastes}
                className="rounded-2xl border border-dashed border-white/25 px-3.5 py-2 text-[13px] font-semibold text-zinc-200 transition hover:border-brand/60 hover:bg-white/[0.04]"
              >
                {t("profilePage.tastesEmpty")}
              </button>
            )}
          </div>
        </section>

        {/* Si eres dueño de un local, tu local va aquí, justo después de tu pulsera (30/11/2026). */}
        <section className="mx-auto max-w-3xl px-4">
          {/* Propietario de un club: su club, a un toque (antes solo había una casilla pequeña más abajo). */}
          {ownerClub && (
            <section aria-label={t("profilePage.ownerCardKicker")} className="mt-6 overflow-hidden rounded-card border border-brand/40 bg-brand/[0.07]">
              {/* 04/12/2026: el nombre, la foto y los avisos del local van ya en la acreditación de arriba; aquí, los atajos. */}
              <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
                <Link href="/mi-club" className="btn-pill btn-primary px-3 py-2.5 text-center text-sm">
                  {t("profilePage.ownerCardManage")}
                </Link>
                <Link href="/mi-club#avisos" className="btn-pill btn-secondary px-3 py-2.5 text-center text-sm">
                  {t("profilePage.ownerCardNotice")}
                </Link>
                <Link href="/mi-club#noches" className="btn-pill btn-secondary px-3 py-2.5 text-center text-sm">
                  {t("profilePage.ownerCardNights")}
                </Link>
                <Link
                  href={`/clubs/${ownerClub.slug || createSlug(ownerClub.name)}`}
                  className="btn-pill btn-secondary px-3 py-2.5 text-center text-sm"
                >
                  {t("profilePage.ownerCardView")}
                </Link>
              </div>
            </section>
          )}

        </section>

        {/* Esta noche: lo que pasa hoy en los locales que sigues */}
        <section aria-labelledby="tonight-title" className="mx-auto mt-8 max-w-3xl px-4">
          <div className="rounded-[24px] bg-surface px-5 pb-4 pt-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="tonight-title" className="font-display text-base font-bold">{t("profilePage.tonightTitle")}</h2>
              <span className="text-[13px] text-zinc-400">{tonightDateLabel}</span>
            </div>
            <p className="mt-1 text-[13px] text-zinc-400">{t("profilePage.tonightSub")}</p>
            {followedClubs !== null && followedClubs.length === 0 ? (
              <p className="py-4 text-sm text-zinc-300">{t("profilePage.tonightNoFollow")}</p>
            ) : tonightItems.length === 0 ? (
              <p className="py-4 text-sm text-zinc-300">{followedClubs === null ? t("common.loading") : t("profilePage.tonightEmpty")}</p>
            ) : (
              <ul className="mt-1">
                {tonightItems.map((it) => (
                  <li key={it.key} className="border-b border-white/[0.06] last:border-b-0">
                    <Link href={it.href} className="flex items-center gap-3 py-3 text-ink">
                      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: it.color, boxShadow: `0 0 0 4px color-mix(in srgb, ${it.color} 18%, transparent)` }} />
                      <span className="min-w-0 flex-1 text-[15px] leading-snug">
                        {it.pre}
                        <strong className="font-bold">{it.club}</strong>
                        {it.post}
                      </span>
                      <span className="shrink-0 text-[13px] font-semibold" style={{ color: it.color }}>
                        {it.tag}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/plan"
              className="mt-3 flex h-[50px] items-center justify-center rounded-2xl bg-brand text-[15px] font-bold text-white shadow-[0_10px_30px_rgba(124,92,255,0.35)] transition hover:bg-brand-strong"
            >
              {t("profilePage.planCta")}
            </Link>
          </div>
        </section>

        {/* Pestañas */}
        <div className="mx-auto mt-8 max-w-3xl px-4">
          <div role="tablist" aria-label={t("profilePage.tabsLabel")} className={`grid ${isOwner ? "grid-cols-3" : "grid-cols-4"} gap-1 rounded-2xl bg-surface p-1`}>
            {tabs.map((tb) => {
              const on = (isOwner && tab === "logros" ? "noche" : tab) === tb.id
              return (
                <button
                  key={tb.id}
                  type="button"
                  role="tab"
                  id={`tab-${tb.id}`}
                  aria-selected={on}
                  aria-controls={`panel-${tb.id}`}
                  onClick={() => openTab(tb.id)}
                  className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-[13px] transition ${on ? "bg-ink font-bold text-night" : "font-semibold text-zinc-300 hover:text-ink"}`}
                >
                  {tb.label}
                  {tb.badge > 0 && (
                    <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">{tb.badge}</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {(tab === "noche" || (isOwner && tab === "logros")) && (
          <div id="panel-noche" role="tabpanel" aria-labelledby="tab-noche">
        {/* Locales que sigues (29/11/2026): los ves de un vistazo y entras a su ficha. Solo los ves tú. */}
        <section className="mx-auto mt-8 max-w-3xl px-4" aria-labelledby="following-title">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="following-title" className={h2}>{t("profilePage.followingTitle")}</h2>
            {followedClubs && followedClubs.length > 0 && (
              <Link href="/favorites" className="text-sm font-semibold text-brand-soft">
                {t("profilePage.followingAll")}
              </Link>
            )}
          </div>
          {followedClubs === null ? (
            <p className="text-sm text-zinc-400">{t("common.loading")}</p>
          ) : followedClubs.length === 0 ? (
            <div className={card}>
              <p className="text-sm text-zinc-300">{t("profilePage.followingEmpty")}</p>
              <Link href="/clubs" className={`${ghostBtn} mt-4 inline-flex`}>
                {t("favoritesPage.discoverClubs")}
              </Link>
            </div>
          ) : (
            <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
              {followedClubs.slice(0, 12).map((c) => (
                <li key={c.id} className="w-24 shrink-0">
                  <Link href={`/clubs/${c.slug || createSlug(c.name)}`} className="group block text-center">
                    <span className="mx-auto block h-20 w-20 overflow-hidden rounded-full border border-white/15 bg-surface transition group-hover:border-brand/60">
                      {c.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-2xl font-bold text-zinc-500">{c.name.slice(0, 1)}</span>
                      )}
                    </span>
                    <span className="mt-2 line-clamp-2 block text-xs font-semibold leading-tight text-ink">{c.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-zinc-500">{t("profilePage.followingHint")}</p>
        </section>

        <section className="mx-auto mt-8 max-w-3xl space-y-5 px-4">
          <div className={card}>
            <h2 className={`${h2} mb-4`}>{t("profilePage.calendar")}</h2>
            {loadingCalendar ? (
              <p className="text-sm text-zinc-400">{t("common.loading")}</p>
            ) : calendarItems.length === 0 ? (
              <p className="text-sm text-zinc-400">{t("profilePage.calendarEmpty")}</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {calendarItems.map((item) => {
                  const isPast = item.date ? item.date < today : false
                  const isToday = item.date === today
                  const dateLabel = item.date
                    ? new Date(`${item.date}T12:00:00`).toLocaleDateString(toDateLocale(locale), { weekday: "short", day: "numeric", month: "short" })
                    : t("eventPage.dateTbc")
                  return (
                    <li key={`${item.kind}-${item.id}`}>
                      <Link
                        href={item.kind === "event" ? `/event/${item.slug}` : `/club-event/${item.id}`}
                        className={`flex items-center justify-between gap-4 py-3 ${isPast ? "opacity-50" : ""}`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink">{item.title}</span>
                          <span className={`mt-0.5 block text-xs ${isToday ? "font-semibold text-open" : "text-zinc-400"}`}>
                            {isToday ? t("profilePage.today") : dateLabel}
                            {item.time ? ` · ${item.time}` : ""}
                          </span>
                        </span>
                        <ChevronRight size={16} className="shrink-0 text-zinc-500" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* Noctadex: los locales donde has hecho check-in y cuántas veces (ocultable). */}
          {userId && !isOwner && <CheckInDex userId={userId} />}

          <div className={card}>
            <h2 className={`${h2} mb-4`}>{t("profilePage.recent")}</h2>
            {loadingVisits ? (
              <p className="text-sm text-zinc-400">{t("common.loading")}</p>
            ) : recentVisits.length === 0 ? (
              <p className="text-sm text-zinc-400">{t("profilePage.recentEmpty")}</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {recentVisits.map((visit) => (
                  <li key={`${visit.item_type}-${visit.item_id}`}>
                    <Link
                      href={visit.item_type === "event" ? `/event/${createSlug(visit.item_name || "")}` : `/clubs/${createSlug(visit.item_name || "")}`}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-ink">{visit.item_name}</span>
                        <span className="mt-0.5 block text-xs text-zinc-400">
                          {visit.item_type === "event" ? t("profilePage.kindEvent") : t("profilePage.kindClub")} · {ago(visit.created_at)}
                        </span>
                      </span>
                      <ChevronRight size={16} className="shrink-0 text-zinc-500" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {hasLinkedFestival && (
            <Link href="/mi-festival" className={`${card} flex items-center justify-between gap-4 transition hover:border-white/25`}>
              <span>
                <span className="block font-semibold text-ink">{t("profilePage.myFestivals")}</span>
                <span className="mt-0.5 block text-sm text-zinc-400">{t("profilePage.myFestivalsSub")}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-zinc-500" />
            </Link>
          )}
        </section>
          </div>
        )}

        {tab === "logros" && !isOwner && (
          <div id="panel-logros" role="tabpanel" aria-labelledby="tab-logros">
            <section className="mx-auto mt-8 max-w-3xl px-4">
              <h2 className="font-display text-4xl font-extrabold tracking-tight" style={{ color: level.current.color }}>
                {t(`levels.${level.current.key}`)}
              </h2>
              <p className="mt-2 text-[15px] text-zinc-300">
                {level.next
                  ? t("profilePage.levelProgress")
                      .replace("{xp}", xp.toLocaleString(toDateLocale(locale)))
                      .replace("{n}", (level.xpToNext ?? 0).toLocaleString(toDateLocale(locale)))
                      .replace("{next}", t(`levels.${level.next.key}`))
                  : `${xp.toLocaleString(toDateLocale(locale))} XP. ${t("levels.maxLevel")}`}
              </p>
              <div
                role="img"
                aria-label={`${Math.round(level.progressPct)} %`}
                className="mt-4 h-[34px] overflow-hidden rounded-[10px]"
                style={{ background: `color-mix(in srgb, ${level.current.color} 12%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${level.current.color} 30%, transparent)` }}
              >
                <div
                  className="h-full"
                  style={{
                    width: `${level.next ? level.progressPct : 100}%`,
                    background: `repeating-linear-gradient(90deg, rgba(0,0,0,0.10) 0 2px, transparent 2px 7px), linear-gradient(180deg, color-mix(in srgb, ${level.current.color} 70%, white), color-mix(in srgb, ${level.current.color} 80%, black))`,
                  }}
                />
              </div>
              {level.next && (
                <div className="mt-2 flex justify-between text-xs text-zinc-400">
                  <span>{t("profilePage.levelFrom").replace("{level}", t(`levels.${level.current.key}`)).replace("{n}", level.current.min.toLocaleString(toDateLocale(locale)))}</span>
                  <span>{t("profilePage.levelAt").replace("{level}", t(`levels.${level.next.key}`)).replace("{n}", level.next.min.toLocaleString(toDateLocale(locale)))}</span>
                </div>
              )}

              {/* Compartir en stories (04/12/2026): la imagen con tu pulsera, tus noches y tus locales de este mes. */}
              <div className="mt-6 flex items-center gap-4 rounded-[20px] border border-white/10 bg-white/[0.04] p-4">
                <div className="relative aspect-[9/16] w-[72px] shrink-0 overflow-hidden rounded-xl bg-[#1a1530] ring-1 ring-white/10">
                  {story && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={story.url} alt={t("profilePage.shareAlt")} className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{t("profilePage.shareTitle")}</p>
                  <p className="mt-0.5 text-sm leading-snug text-zinc-400">{t("profilePage.shareSub")}</p>
                  <button
                    type="button"
                    onClick={shareStory}
                    disabled={!story}
                    className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-night transition hover:bg-zinc-200 disabled:opacity-60"
                  >
                    <Share2 size={15} aria-hidden="true" />
                    {story ? t("profilePage.shareCta") : t("profilePage.sharePreparing")}
                  </button>
                  {storyNote && <p className="mt-2 text-xs text-zinc-300">{storyNote}</p>}
                </div>
              </div>

              {/* Qué te da tu pulsera y qué te dará la siguiente (las ventajas de Club Noctua; «Pronto» las que aún no están activas) */}
              <ul className="mt-5 rounded-[18px] bg-surface px-4">
                {[level.current, ...(level.next ? [level.next] : [])].map((lv, i) => {
                  const soon = lv.key !== "bronce"
                  return (
                    <li key={lv.key} className="flex gap-3 border-b border-white/[0.06] py-3 last:border-b-0">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={i === 0 ? { background: lv.color } : { boxShadow: `inset 0 0 0 2px ${lv.color}` }}
                      />
                      <span className={`flex-1 text-sm leading-relaxed ${i === 0 ? "text-ink" : "text-zinc-300"}`}>
                        <strong className="font-bold text-ink">{t("profilePage.perkWith").replace("{level}", t(`levels.${lv.key}`))}</strong>
                        {": "}
                        {soon ? t(`clubNoctua.perkSoon_${lv.key}`) : t("clubNoctua.perkBase")}
                      </span>
                      {soon && <span className="self-start rounded-lg bg-white/[0.08] px-2 py-0.5 text-[11px] font-bold text-zinc-300">{t("profilePage.soon")}</span>}
                    </li>
                  )
                })}
              </ul>
            </section>

            {/* La colección de pulseras */}
            <section className="mx-auto mt-9 max-w-3xl px-4">
              <h2 className={`${h2} mb-3`}>{t("profilePage.bandsTitle")}</h2>
              <ul className="flex flex-col gap-2">
                {LEVELS.map((lv) => {
                  const curIdx = LEVELS.findIndex((x) => x.key === level.current.key)
                  const i = LEVELS.findIndex((x) => x.key === lv.key)
                  const got = i <= curIdx
                  const wearing = i === curIdx
                  const note = wearing
                    ? t("profilePage.bandWearing")
                    : got
                      ? t("profilePage.bandGot")
                      : i === curIdx + 1 && level.xpToNext !== null
                        ? t("profilePage.bandNext").replace("{n}", (level.xpToNext ?? 0).toLocaleString(toDateLocale(locale)))
                        : t("profilePage.bandFrom").replace("{n}", lv.min.toLocaleString(toDateLocale(locale)))
                  return (
                    <li
                      key={lv.key}
                      className="flex h-10 items-center gap-3 rounded-[10px] px-3.5"
                      style={
                        got
                          ? {
                              background: `linear-gradient(180deg, color-mix(in srgb, ${lv.color} 70%, white), color-mix(in srgb, ${lv.color} 82%, black))`,
                              color: ["zafiro", "elite"].includes(lv.key) ? "#fff" : "#1f1600",
                              boxShadow: wearing ? `0 0 0 2px #0a0910, 0 0 0 4px ${lv.color}` : undefined,
                            }
                          : { boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${lv.color} 55%, transparent)`, color: "#a19fad" }
                      }
                    >
                      <span className="flex-1 font-display text-sm font-bold">{t(`levels.${lv.key}`)}</span>
                      <span className="text-xs font-semibold opacity-85">{note}</span>
                    </li>
                  )
                })}
              </ul>
            </section>

            {loginStreakDays > 1 && (
              <section className="mx-auto mt-9 max-w-3xl px-4">
                <div className="rounded-[20px] bg-surface p-5">
                  <p className="text-[17px] font-bold">{t("levels.streakDays").replace("{days}", String(loginStreakDays))}</p>
                  <p className="mt-1 text-[13px] text-zinc-400">{t("profilePage.streakHint")}</p>
                  <div className="mt-4 grid grid-cols-7 gap-1.5" aria-hidden="true">
                    {Array.from({ length: 7 }, (_, i) => (
                      <span key={i} className="h-[30px] rounded-lg" style={{ background: i < Math.min(loginStreakDays, 7) ? level.current.color : "rgba(255,255,255,0.06)" }} />
                    ))}
                  </div>
                </div>
              </section>
            )}

            <section className="mx-auto mt-9 max-w-3xl space-y-3 px-4">
              {[
                { href: "/club-noctua", title: t("profilePage.challenges"), sub: t("profilePage.challengesSub") },
                { href: "/invitar", title: t("profilePage.inviteTitle"), sub: t("profilePage.inviteSub") },
              ].map((l) => (
                <Link key={l.href} href={l.href} className={`${card} flex items-center justify-between gap-4 transition hover:border-white/25`}>
                  <span>
                    <span className="block font-semibold text-ink">{l.title}</span>
                    <span className="mt-0.5 block text-sm text-zinc-400">{l.sub}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-zinc-500" />
                </Link>
              ))}
            </section>
          </div>
        )}

        {tab === "buzon" && (
          <section id="panel-buzon" role="tabpanel" aria-labelledby="tab-buzon" className="mx-auto mt-8 max-w-3xl px-4">
          <div id="buzon" className={`${card} scroll-mt-24`}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className={h2}>{t("profilePage.inbox")}</h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-brand/15 px-3 py-1 text-xs font-semibold text-brand-soft">
                  {t("profilePage.unread").replace("{n}", String(unreadCount))}
                </span>
              )}
            </div>

            <div className="mb-4 flex gap-2" role="tablist">
              <button role="tab" aria-selected={inboxTab === "notifications"} onClick={() => setInboxTab("notifications")} className={pill(inboxTab === "notifications")}>
                {t("header.notifications")}
              </button>
              <button role="tab" aria-selected={inboxTab === "messages"} onClick={() => setInboxTab("messages")} className={pill(inboxTab === "messages")}>
                {t("profilePage.yourMessages")}
              </button>
            </div>

            {loadingInbox ? (
              <p className="text-sm text-zinc-400">{t("common.loading")}</p>
            ) : inboxTab === "notifications" ? (
              notifHistory.length === 0 ? (
                <p className="text-sm text-zinc-400">{t("header.noNotifications")}</p>
              ) : (
                <ul className="space-y-2">
                  {notifHistory.map((n) => {
                    const NIcon = NOTIF_ICON[n.type] || Bell
                    return (
                      <li
                        key={n.id}
                        className={`rounded-ctl border p-4 ${n.pinned ? "border-warn/40 bg-warn/5" : n.read ? "border-white/5" : "border-brand/30 bg-brand/5"}`}
                      >
                        <div className="flex items-start gap-3">
                          <button onClick={() => !n.read && toggleNotifRead(n.id, n.read)} className="flex flex-1 items-start gap-3 text-left">
                            <NIcon size={18} className={`mt-0.5 shrink-0 ${n.read ? "text-zinc-500" : "text-brand-soft"}`} />
                            <span>
                              <span className="block font-semibold text-ink">{notifTexts(n, t).title}</span>
                              {notifTexts(n, t).body && <span className="mt-1 block text-sm text-zinc-300">{notifTexts(n, t).body}</span>}
                              <span className="mt-1 block text-xs text-zinc-400">{ago(n.created_at)}</span>
                              {typeof n.link === "string" && n.link.startsWith("/") && (
                                <Link href={n.link} className="mt-2 inline-flex text-sm font-semibold text-brand-soft underline underline-offset-4">
                                  {t("follow.open")}
                                </Link>
                              )}
                            </span>
                          </button>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              onClick={() => toggleNotifPinned(n.id, !!n.pinned)}
                              aria-label={n.pinned ? t("profilePage.unpin") : t("profilePage.pin")}
                              title={n.pinned ? t("profilePage.unpin") : t("profilePage.pin")}
                              className={`${iconBtn} ${n.pinned ? "text-warn" : "text-zinc-400 hover:text-ink"}`}
                            >
                              <Pin size={16} />
                            </button>
                            <button
                              onClick={() => toggleNotifRead(n.id, n.read)}
                              aria-label={n.read ? t("profilePage.markUnread") : t("profilePage.markRead")}
                              title={n.read ? t("profilePage.markUnread") : t("profilePage.markRead")}
                              className={`${iconBtn} text-zinc-400 hover:text-ink`}
                            >
                              <span className={`block h-2.5 w-2.5 rounded-full ${n.read ? "border border-zinc-500" : "bg-brand"}`} />
                            </button>
                            <button onClick={() => deleteNotif(n.id)} aria-label={t("profilePage.delete")} title={t("profilePage.delete")} className={`${iconBtn} text-zinc-400 hover:text-red-300`}>
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )
            ) : sentMessages.length === 0 ? (
              <p className="text-sm text-zinc-400">
                {t("profilePage.noMessages")}{" "}
                <Link href="/contact" className="font-semibold text-brand-soft underline underline-offset-4">
                  {t("footer.link_contact")}
                </Link>
              </p>
            ) : (
              <ul className="space-y-2">
                {sentMessages.map((m) => (
                  <li key={m.id} className={`rounded-ctl border p-4 ${m.pinned ? "border-warn/40 bg-warn/5" : "border-white/10"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold text-ink">{m.subject || t("profilePage.messageSent")}</p>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className={`mr-1 rounded-full px-2.5 py-1 text-xs font-semibold ${m.admin_reply ? "bg-open/15 text-open" : "bg-white/10 text-zinc-300"}`}>
                          {m.admin_reply ? t("profilePage.answered") : t("profilePage.pending")}
                        </span>
                        <button
                          onClick={() => toggleMessagePinned(m.id, !!m.pinned)}
                          aria-label={m.pinned ? t("profilePage.unpin") : t("profilePage.pin")}
                          className={`${iconBtn} ${m.pinned ? "text-warn" : "text-zinc-400 hover:text-ink"}`}
                        >
                          <Pin size={16} />
                        </button>
                        <button onClick={() => deleteMessage(m.id)} aria-label={t("profilePage.delete")} className={`${iconBtn} text-zinc-400 hover:text-red-300`}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                    {pendingDelete === m.id && (
                      <div className="mt-3 flex items-center gap-2 text-sm">
                        <span className="text-zinc-300">{t("profilePage.confirmDelete")}</span>
                        <button onClick={() => deleteMessage(m.id)} className="rounded-ctl bg-red-500 px-3 py-1.5 text-xs font-semibold text-white">
                          {t("profilePage.delete")}
                        </button>
                        <button onClick={() => setPendingDelete(null)} className="rounded-ctl border border-white/15 px-3 py-1.5 text-xs font-semibold text-ink">
                          {t("common.cancel")}
                        </button>
                      </div>
                    )}
                    <p className="mt-2 text-sm text-zinc-300">{m.message}</p>
                    <p className="mt-2 text-xs text-zinc-400">{ago(m.created_at)}</p>
                    {m.admin_reply && (
                      <div className="mt-3 rounded-ctl border border-open/20 bg-open/5 p-3">
                        <p className="mb-1 text-xs font-semibold text-open">{t("profilePage.replyFromNoctua")}</p>
                        <p className="text-sm text-zinc-200">{m.admin_reply}</p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          </section>
        )}

        {tab === "cuenta" && (
          <section id="panel-cuenta" role="tabpanel" aria-labelledby="tab-cuenta" className="mx-auto mt-8 max-w-3xl space-y-5 px-4">
          {/* Tus gustos (04/12/2026, SQL 159): lo que encaja sale antes en «Esta noche» y tiene más papeletas en Sorpréndeme. */}
          <div id="gustos" className={`${card} scroll-mt-24`}>
            <h2 className={h2}>{t("profilePage.tastesTitle")}</h2>
            <p className="mt-1 text-sm text-zinc-400">{t("profilePage.tastesSub")}</p>

            <h3 className="mb-2 mt-5 text-[13px] font-semibold text-zinc-300">{t("profilePage.tastesMusic")}</h3>
            <div className="flex flex-wrap gap-2">
              {TASTE_MUSIC.map((m) => {
                const on = tastes.music.includes(m)
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleTaste("music", m)}
                    className={`h-[38px] rounded-full px-3.5 text-[13px] font-semibold transition ${
                      on ? "bg-[#f472b6] text-[#2a0716]" : "border border-white/15 text-zinc-200 hover:bg-white/5"
                    }`}
                  >
                    {styleName(m)}
                  </button>
                )
              })}
            </div>

            <h3 className="mb-2 mt-5 text-[13px] font-semibold text-zinc-300">{t("profilePage.tastesZones")}</h3>
            <div className="flex flex-wrap gap-2">
              {zoneOptions === null ? (
                <p className="text-sm text-zinc-500">{t("common.loading")}</p>
              ) : (
                [...zoneOptions.map((z) => z.name), ...tastes.zones.filter((z) => !zoneOptions.some((o) => o.name === z))].map((name) => {
                  const on = tastes.zones.includes(name)
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleTaste("zones", name)}
                      className={`h-[38px] rounded-full px-3.5 text-[13px] font-semibold transition ${
                        on ? "bg-[#60a5fa] text-[#051a33]" : "border border-white/15 text-zinc-200 hover:bg-white/5"
                      }`}
                    >
                      {name}
                    </button>
                  )
                })
              )}
            </div>

            <h3 className="mb-2 mt-5 text-[13px] font-semibold text-zinc-300">{t("profilePage.tastesBudget")}</h3>
            <div role="group" aria-label={t("profilePage.tastesBudget")} className="grid grid-cols-3 gap-1 rounded-2xl bg-white/[0.05] p-1">
              {(
                [
                  ["free", t("profilePage.budgetFree")],
                  ["15", t("profilePage.budget15")],
                  ["any", t("profilePage.budgetAny")],
                ] as const
              ).map(([key, label]) => {
                const on = tastes.budget === key
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => pickBudget(key)}
                    className={`h-10 rounded-xl text-[13px] font-semibold transition ${on ? "bg-[#34d399] text-[#062b1e]" : "text-zinc-200 hover:bg-white/5"}`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            {tastesError && <p className="mt-3 text-sm text-red-300">{t("profilePage.tastesError")}</p>}
          </div>

          {/* Avisos de los locales que sigues: se pueden apagar por tipo (SQL 153) */}
          <div className={card}>
            <h2 className={h2}>{t("profilePage.alertsTitle")}</h2>
            <p className="mt-1 text-sm text-zinc-400">{t("profilePage.alertsSub")}</p>
            <ul className="mt-3">
              {(
                [
                  ["hours", t("profilePage.alertHours"), t("profilePage.alertHoursHint")],
                  ["promo", t("profilePage.alertPromo"), t("profilePage.alertPromoHint")],
                  ["session", t("profilePage.alertSession"), t("profilePage.alertSessionHint")],
                ] as const
              ).map(([key, label, hint]) => {
                const on = followAlerts[key] !== false
                return (
                  <li key={key} className="flex min-h-[58px] items-center gap-3 border-b border-white/[0.06] py-2 last:border-b-0">
                    <span className="flex-1">
                      <span className="block font-semibold text-ink">{label}</span>
                      <span className="block text-xs text-zinc-400">{hint}</span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={label}
                      onClick={() => toggleAlert(key)}
                      className={`relative h-[30px] w-[50px] shrink-0 rounded-full transition ${on ? "bg-brand" : "bg-white/15"}`}
                    >
                      <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white transition-all ${on ? "left-[23px]" : "left-[3px]"}`} />
                    </button>
                  </li>
                )
              })}
            </ul>
            {alertsError && <p className="mt-2 text-sm text-red-300">{t("profilePage.alertsError")}</p>}
          </div>

          {/* Locales donde no le dejaron entrar: no se le recomiendan hasta que los vuelva a mostrar. */}
          <DeniedVenuesCard cardClass={card} titleClass={h2} />

          {/* «Instalar Noctua en tu móvil»: solo en móvil y si aún no está instalada. */}
          <InstallAppButton from="profile" variant="card" cardClass={card} titleClass={h2} />

          <div className={card}>
            <h2 className={`${h2} mb-5`}>{t("profilePage.settings")}</h2>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-zinc-400">{t("profile.username")}</p>
                <p className="mt-0.5 font-semibold text-ink">@{username || "—"}</p>
              </div>
              {!editingUsername && canChangeUsername() && (
                <button onClick={() => { setEditingUsername(true); setUsernameError(""); setUsernameSuccess("") }} className={ghostBtn}>
                  {t("profile.change_username")}
                </button>
              )}
            </div>
            {editingUsername && (
              <div className="mt-4">
                <input
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  aria-label={t("profile.username")}
                  placeholder={t("profile.username")}
                  className="w-full rounded-ctl border border-white/15 bg-night px-4 py-3 text-ink outline-none focus:border-brand"
                />
                <p className="mt-2 text-xs text-zinc-400">{t("profile.username_hint")}</p>
                {usernameError && <p className="mt-2 text-sm text-red-300">{usernameError}</p>}
                <div className="mt-3 flex gap-2">
                  <button onClick={saveUsername} disabled={savingUsername} className="btn-pill btn-primary px-5 py-2.5 text-sm disabled:opacity-50">
                    {savingUsername ? t("profile.saving") : t("profile.save")}
                  </button>
                  <button onClick={() => { setEditingUsername(false); setNewUsername(username); setUsernameError("") }} className={ghostBtn}>
                    {t("profile.cancel")}
                  </button>
                </div>
              </div>
            )}
            {!editingUsername && !canChangeUsername() && (
              <p className="mt-2 text-sm text-zinc-400">{t("profile.days_until_change").replace("{days}", String(daysUntilChange()))}</p>
            )}
            {usernameSuccess && <p className="mt-2 text-sm text-open">{usernameSuccess}</p>}

            <div className="mt-6 border-t border-white/10 pt-5">
              <p className="mb-2 text-sm text-zinc-400">{t("profilePage.birthYear")}</p>
              <BirthYearSelect value={birthYear} onChange={saveBirthYear} />
              {birthYearMsg && <p className="mt-2 text-sm text-open">{birthYearMsg}</p>}
            </div>

            <div className="mt-6 border-t border-white/10 pt-5">
              <p className="text-sm text-zinc-400">{t("profilePage.aboutYou")}</p>
              <p className="mb-3 mt-0.5 text-xs text-zinc-500">{t("profilePage.aboutYouHelp")}</p>
              <div className="space-y-3">
                <CountrySelect value={country} onChange={(v) => saveAbout("country", v)} locale={locale} placeholder={t("signup.country")} />
                <select
                  value={gender}
                  onChange={(e) => saveAbout("gender", e.target.value)}
                  aria-label={t("signup.gender")}
                  style={{ colorScheme: "dark" }}
                  className="w-full rounded-ctl border border-white/15 bg-night px-4 py-3.5 text-base text-zinc-300 outline-none transition focus:border-brand"
                >
                  <option style={{ backgroundColor: "#18181b", color: "#fff" }} value="">
                    {t("signup.gender")}
                  </option>
                  <option style={{ backgroundColor: "#18181b", color: "#fff" }} value="Hombre">
                    {t("signup.gender_male")}
                  </option>
                  <option style={{ backgroundColor: "#18181b", color: "#fff" }} value="Mujer">
                    {t("signup.gender_female")}
                  </option>
                  <option style={{ backgroundColor: "#18181b", color: "#fff" }} value="Prefiero no decirlo">
                    {t("signup.gender_unspecified")}
                  </option>
                </select>
              </div>
              {aboutMsg && <p className="mt-2 text-sm text-open">{aboutMsg}</p>}
            </div>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-white/10 pt-5">
              <Link href="/profile/change-password" className={ghostBtn}>
                {t("profile.change_password")}
              </Link>
              <button onClick={logout} className={ghostBtn}>
                {t("profile.logout")}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-card border border-red-500/20 p-5">
            <div>
              <p className="text-sm font-semibold text-red-300">{t("profile.danger")}</p>
              <p className="mt-1 text-xs text-zinc-400">{t("profile.delete_subtitle")}</p>
              {deleteError && <p className="mt-2 text-xs text-red-300">{deleteError}</p>}
            </div>
            <button
              onClick={askDeleteAccount}
              disabled={deleting}
              className="shrink-0 rounded-ctl border border-red-500/30 px-4 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500 hover:text-white disabled:opacity-50"
            >
              {deleting ? t("profile.deleting") : t("profile.delete")}
            </button>
          </div>
          </section>
        )}

        {showDeleteModal && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 px-4" role="dialog" aria-modal="true" aria-labelledby="delete-title">
            <div className="w-full max-w-md rounded-card border border-red-500/30 bg-surface p-6 sm:p-8">
              <h2 id="delete-title" className="text-xl font-semibold text-ink">{t("profile.delete_confirm_title")}</h2>
              <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                {t("profile.delete_confirm_body_1")} <span className="font-semibold text-red-300">{t("profile.delete_confirm_body_2")}</span>. {t("profile.delete_confirm_body_3")}
              </p>
              <div className="mt-6 flex flex-col gap-2">
                <button onClick={confirmDeleteAccount} disabled={deleting} className="rounded-ctl bg-red-500 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-red-600 disabled:opacity-50">
                  {deleting ? t("profile.deleting") : t("profile.delete_confirm_yes")}
                </button>
                <button onClick={() => setShowDeleteModal(false)} disabled={deleting} className="btn-pill btn-secondary px-6 py-3.5 text-sm">
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
      <BottomNav />
    </>
  )
}

// Zona privada (29/10/2026): sin sesión ya no se redirige de golpe a /login; se enseña la puerta con
// «Continuar con Google», crear cuenta con email e iniciar sesión, y se vuelve aquí al terminar.
export default function ProfilePage() {
  const { t } = useLanguage()
  const [state, setState] = useState<"checking" | "in" | "out">("checking")
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState(data.session ? "in" : "out"))
  }, [])
  if (state === "checking") {
    // Pantalla de carga con el logo (autocontenida: no depende de ningún componente aparte).
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-night">
        <Image src="/noctua_logo.png" alt="Noctua" width={88} height={54} className="h-12 w-auto object-contain" />
        <p className="mt-5 text-xs text-zinc-500">{t("common.loading")}</p>
      </main>
    )
  }
  if (state === "out") {
    return (
      <>
        <Header />
        <LoginWall titleKey="profilePage.gateTitle" subtitleKey="profilePage.gateSubtitle" next="/profile" />
        <BottomNav />
      </>
    )
  }
  return <ProfileInner />
}
