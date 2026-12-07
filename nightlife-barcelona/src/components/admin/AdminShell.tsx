"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePagePath } from "../../lib/pagePath"
import {
  LayoutDashboard, BarChart3, BadgeCheck, Headphones, Users, Vote,
  MessageSquare, Ban, Wrench, Flag, Star, Activity, Menu, X, ExternalLink, Trophy, Sparkles, Wallet, BadgeEuro, History, Bell, Footprints, TrendingUp, Inbox, Lightbulb, Moon, Sunrise, MapPin, FileText, KeyRound, CalendarHeart, type LucideIcon,
} from "lucide-react"
import { supabase } from "../../lib/supabase"
import { SECTION_ICONS } from "../../lib/sectionIcons"
import { AccentContext, type Accent } from "./ui"
import { AdminCityBadge, AdminCitySwitch } from "./AdminCity"

// Rediseño del admin (24/10/2026, tras el análisis completo del panel). Antes: 13 pestañas en una
// sola fila horizontal que había que deslizar, sin orden, con dos pantallas que existían pero no
// salían en el menú (/admin/club-sessions y /admin/analytics) y sin ninguna señal de qué tenía
// cosas pendientes. Ahora:
//   - Secciones agrupadas por para qué sirven (contenido, comunidad, datos, sistema), como en
//     cualquier panel de administración serio (Shopify, Stripe, Supabase...).
//   - Barra lateral fija en ordenador; en móvil, un botón "Menú" que abre la lista completa.
//   - Contadores de lo que pide atención (mensajes nuevos, notas denunciadas sin revisar)
//     directamente en el menú, visibles desde cualquier pantalla del admin.
//   - (25/10/2026) Avisos: bandeja con todo lo importante que pasa (campana arriba en el móvil).
//   - (30/10/2026) Buzón de propietarios: contador de mensajes de dueños sin leer.
//   - (06/11/2026) Mismo diseño que el Resumen en todo el admin: cada sección del menú tiene su acento
//     (General violeta, Contenido rosa, Comunidad cian, Datos coral), el icono de la pantalla activa se
//     tiñe de ese color y la cabecera de cada pantalla lleva su icono y un brillo suave del acento.
//   - (19/11/2026) «Sesiones semanales» y «Noches de club» eran lo mismo (qué pasa en cada club): ahora una sola entrada, «Programación de clubs».
//   - (15/11/2026) Ciudad: selector Barcelona | Madrid arriba del menú. Los apartados marcados con `city` enseñan y gestionan
//     solo la ciudad elegida (se marcan con un pin en el menú y con la ciudad en la cabecera); el resto es común.
//     Mismo día: Visitas, Retención y Cuándo sale la gente también (analítica por ciudad, supabase/104). El Resumen mezcla las dos cosas:
//     tráfico y contenido son de la ciudad elegida (lo dice su etiqueta) y pendientes, estado de la web y usuarios son comunes.
type NavItem = { href: string; label: string; hint: string; icon: LucideIcon; badge?: "messages" | "reports" | "notices" | "owners"; city?: boolean }
// color (29/11/2026, «¿podrías poner las secciones del admin por colores?»): cada sección tiene el suyo en el menú (nombre,
// iconos y la marca de la pantalla abierta) y en la cabecera de cada pantalla, para saber de un vistazo dónde estás.
type NavGroup = { label: string; accent: Accent; color: string; items: NavItem[] }

// 29/11/2026 («veo como un puñetero caos todas las opciones del admin, ya ni me aclaro»): el menú se ordena por PARA QUÉ lo usas
// y cada entrada lleva debajo una línea que dice qué hay dentro.
//   - Lo del día: lo que pide atención (avisos, mensajes, buzón, denuncias).
//   - Locales y contenido: lo que sale en la web.
//   - Monetización: todo lo que se vende o ayuda a vender, junto (antes repartido entre Contenido y Datos), con una página que
//     lo explica todo (/admin/monetizacion).
//   - Personas, Estadísticas y Sistema.
// Ninguna pantalla cambia: solo dónde está en el menú.
const ADMIN_NAV: NavGroup[] = [
  {
    label: "Lo del día",
    accent: "violet",
    color: "#a08bff",
    items: [
      { href: "/admin/dashboard", label: "Resumen", hint: "Cómo va todo de un vistazo", icon: LayoutDashboard },
      { href: "/admin/avisos", label: "Avisos", hint: "Lo importante que ha pasado", icon: Bell, badge: "notices" },
      { href: "/admin/messages", label: "Mensajes", hint: "Lo que escriben en Contacto", icon: MessageSquare, badge: "messages" },
      { href: "/admin/buzon", label: "Buzón de propietarios", hint: "Chat con los dueños", icon: Inbox, badge: "owners" },
      { href: "/admin/notas", label: "Notas denunciadas", hint: "Notas de check-in denunciadas", icon: Flag, badge: "reports" },
    ],
  },
  {
    // Las secciones van en el mismo orden que la web (Clubs, Eventos, Esenciales) y cada una lleva pegadas las
    // pantallas que dependen de ella.
    label: "Locales y contenido",
    accent: "pink",
    color: "#f472b6",
    items: [
      { href: "/admin", label: "Clubs", hint: "Crear y editar fichas", icon: SECTION_ICONS.clubs, city: true },
      { href: "/admin/programacion", label: "Programación de clubs", hint: "Sesiones y noches de cada club", icon: Headphones, city: true },
      { href: "/admin/calidad", label: "Calidad de fichas", hint: "Qué le falta a cada ficha", icon: BadgeCheck, city: true },
      { href: "/admin/events", label: "Eventos y festivales", hint: "Festivales y fiestas de barrio", icon: SECTION_ICONS.events, city: true },
      { href: "/admin/mananeo", label: "Mañaneo", hint: "Afters para cuando sale el sol", icon: Sunrise, city: true },
      { href: "/admin/essentials", label: "Esenciales", hint: "Farmacias, cajeros, comida", icon: SECTION_ICONS.essentials, city: true },
      { href: "/admin/sugerencias", label: "Sugerencias de esenciales", hint: "Lo que propone la gente", icon: Lightbulb, city: true },
    ],
  },
  {
    label: "Monetización",
    accent: "coral",
    color: "#f5c542",
    items: [
      { href: "/admin/monetizacion", label: "Todo lo que vendes", hint: "Qué es cada cosa y cuándo usarla", icon: Wallet },
      { href: "/admin/destacados", label: "Destacados (de pago)", hint: "Que un local salga el primero", icon: Sparkles, city: true },
      { href: "/admin/planes", label: "Planes de los locales", hint: "Qué plan tiene cada local y si paga", icon: BadgeEuro },
      { href: "/admin/recomendados", label: "Top 3 (de pago)", hint: "Bloque patrocinado de la portada", icon: Trophy, city: true },
      { href: "/admin/local-del-dia", label: "Local del día (de pago)", hint: "Un local por día en la portada", icon: CalendarHeart, city: true },
      // Informe para el local (27/11/2026): la hoja que se enseña o se envía a un club al proponerle ser local fundador.
      { href: "/admin/informe", label: "Informe para locales", hint: "La hoja para proponer a un club", icon: FileText },
      { href: "/admin/datos", label: "Datos de negocio", hint: "Cifras de la noche para vender", icon: BarChart3, city: true },
    ],
  },
  {
    label: "Personas",
    accent: "cyan",
    color: "#2dd4bf",
    items: [
      { href: "/admin/users", label: "Usuarios", hint: "Cuentas registradas", icon: Users },
      { href: "/admin/duenos", label: "Dueños vinculados", hint: "Qué clubs tienen dueño y si lo usan", icon: KeyRound },
      { href: "/admin/actividad", label: "Actividad por usuario", hint: "Qué hace cada cuenta en la web", icon: Activity },
      { href: "/admin/entry-denials", label: "No dejan entrar", hint: "A quién no dejaron entrar", icon: Ban },
      { href: "/admin/opinion", label: "Opiniones", hint: "Lo que opinan de Noctua", icon: Star },
    ],
  },
  {
    label: "Estadísticas",
    accent: "coral",
    color: "#fb923c",
    items: [
      { href: "/admin/visitas", label: "Visitas", hint: "De dónde llega y qué hace", icon: Footprints, city: true },
      { href: "/admin/retencion", label: "Retención", hint: "¿Vuelve la gente?", icon: TrendingUp, city: true },
      { href: "/admin/afluencia", label: "Cuándo sale la gente", hint: "Días y meses con más gente", icon: Moon, city: true },
      { href: "/admin/encuestas", label: "Encuestas", hint: "«¿Qué preferirías?» de cada día", icon: Vote },
    ],
  },
  {
    label: "Sistema",
    accent: "violet",
    color: "#94a3b8",
    items: [
      { href: "/admin/herramientas", label: "Ajustes y herramientas", hint: "Tareas automáticas e importar", icon: Wrench, city: true },
      { href: "/admin/cambios", label: "Registro de cambios", hint: "Quién cambió cada ficha", icon: History },
    ],
  },
]

type Badges = { messages: number; reports: number; notices: number; owners: number }

// Contadores del menú. Dos consultas que solo cuentan filas (no traen datos), compartidas entre
// todas las pantallas durante un minuto para no repetirlas en cada cambio de sección.
let badgeCache: { at: number; value: Badges } | null = null
const BADGE_TTL_MS = 60_000

async function loadBadges(): Promise<Badges> {
  if (badgeCache && Date.now() - badgeCache.at < BADGE_TTL_MS) return badgeCache.value
  const [msgs, reports, notices, owners] = await Promise.all([
    supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new").or("is_spam.is.null,is_spam.eq.false"),
    supabase.from("club_checkin_reports").select("id", { count: "exact", head: true }).is("reviewed_at", null),
    // Avisos sin leer (supabase/38). Si la tabla aún no existe, cuenta 0.
    supabase.from("admin_notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    // Mensajes de dueños sin leer (supabase/59). Si la tabla aún no existe, cuenta 0.
    supabase.from("owner_messages").select("id", { count: "exact", head: true }).eq("sender", "owner").is("read_at", null),
  ])
  const value = { messages: msgs.count || 0, reports: reports.count || 0, notices: notices.count || 0, owners: owners.count || 0 }
  badgeCache = { at: Date.now(), value }
  return value
}

// Las pantallas pueden llamar a esto cuando cambian algo que afecta a los contadores (p. ej.
// marcar un mensaje como leído), para que el menú no enseñe un número viejo.
export function invalidateAdminBadges() {
  badgeCache = null
}

function NavList({ pathname, badges, onNavigate }: { pathname: string; badges: Badges; onNavigate?: () => void }) {
  return (
    <nav aria-label="Secciones del admin" className="flex flex-col gap-6">
      {ADMIN_NAV.map((group) => {
        return (
          <div key={group.label}>
            <p className="mb-1.5 flex items-center gap-2 px-3 text-[11px] font-bold tracking-wide" style={{ color: group.color }}>
              <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: group.color }} />
              {group.label}
            </p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href
                const Icon = item.icon
                const count = item.badge ? badges[item.badge] : 0
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={`group relative flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                        active ? "ui-nav-on" : "text-zinc-400 hover:bg-white/[0.04] hover:text-ink"
                      }`}
                    >
                      {active && <span aria-hidden="true" className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full" style={{ background: group.color, boxShadow: `0 0 12px ${group.color}` }} />}
                      <Icon size={16} aria-hidden="true" className={`shrink-0 transition ${active ? "" : "opacity-70 group-hover:opacity-100"}`} style={{ color: group.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="block">{item.label}</span>
                        {/* Qué hay dentro, en una línea (29/11/2026). */}
                        <span className="block truncate text-[11px] font-normal leading-snug text-zinc-500">{item.hint}</span>
                      </span>
                      {item.city && (
                        <>
                          <MapPin size={12} aria-hidden="true" className="shrink-0 text-zinc-500" />
                          <span className="sr-only"> (cambia con la ciudad)</span>
                        </>
                      )}
                      {count > 0 && (
                        <span className="min-w-[22px] rounded-full bg-warn px-1.5 py-0.5 text-center text-[11px] font-bold leading-none text-night tabular-nums">
                          {count > 99 ? "99+" : count}
                          <span className="sr-only"> pendientes</span>
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

export default function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  const pathname = usePagePath() || ""
  const [badges, setBadges] = useState<Badges>(badgeCache?.value || { messages: 0, reports: 0, notices: 0, owners: 0 })
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    let alive = true
    loadBadges().then((b) => { if (alive) setBadges(b) }).catch(() => {})
    return () => { alive = false }
  }, [pathname])

  // Con el admin abierto, los contadores (y la campana de avisos) se refrescan solos cada minuto.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      badgeCache = null
      loadBadges().then(setBadges).catch(() => {})
    }, BADGE_TTL_MS)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false) }
    window.addEventListener("keydown", onKey)
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
  }, [menuOpen])

  const pending = badges.messages + badges.reports + badges.owners

  // Sección y icono de la pantalla actual (para el acento y la cabecera). Pantallas que no salen en el
  // menú (p. ej. /admin/analytics) usan el acento del Resumen.
  const current = (() => {
    for (const g of ADMIN_NAV) for (const item of g.items) if (item.href === pathname) return { accent: g.accent, city: !!item.city, group: g.label, color: g.color }
    return { accent: "violet" as Accent, city: false, group: null as string | null, color: "#a08bff" }
  })()

  const brand = (
    <Link href="/admin/dashboard" className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-linear-to-b from-[#8f73ff] to-[#6a46f5] text-base font-black text-white shadow-[0_0_0_1px_rgba(106,70,245,0.95),inset_0_1px_0_rgba(255,255,255,0.34),0_8px_20px_-8px_rgba(124,92,255,0.8)]">N</span>
      <span className="leading-tight">
        <span className="block text-sm font-black tracking-tight text-ink">Noctua</span>
        <span className="block text-xs text-zinc-400">Admin</span>
      </span>
    </Link>
  )

  return (
    <div className="min-h-screen bg-night bg-[radial-gradient(60%_45%_at_28%_-8%,rgba(124,92,255,0.13),transparent_72%)] bg-fixed bg-no-repeat text-ink lg:grid lg:grid-cols-[272px_1fr]">
      {/* Barra lateral (ordenador) */}
      <aside className="hidden lg:block">
        <div className="sticky top-0 flex h-screen flex-col border-r border-white/[0.06] px-3 py-5">
          <div className="px-3">{brand}</div>
          <div className="mt-6 px-1">
            <AdminCitySwitch />
          </div>
          <div className="mt-6 flex-1 overflow-y-auto pb-6">
            <NavList pathname={pathname} badges={badges} />
          </div>
          {/* «Ver la web» (28/11/2026): antes era un enlace gris pequeño al pie; ahora un botón de verdad. */}
          <Link href="/" className="ui-btn ui-btn-secondary mx-1 h-11 justify-center text-sm">
            <ExternalLink size={16} aria-hidden="true" /> Ver la web
          </Link>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Barra superior (móvil y tablet) */}
        <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-night/90 px-4 py-3 backdrop-blur-xl lg:hidden">
          {brand}
          <div className="flex items-center gap-2">
          {/* «Ver la web» a la vista también en el móvil (28/11/2026): antes solo estaba al final del menú. */}
          <Link href="/" aria-label="Ver la web" className="ui-btn ui-btn-secondary h-10 px-3 py-0 text-sm">
            <ExternalLink size={16} aria-hidden="true" />
            <span className="hidden min-[380px]:inline">Web</span>
          </Link>
          <Link
            href="/admin/avisos"
            aria-label={badges.notices > 0 ? `Avisos: ${badges.notices} sin leer` : "Avisos"}
            // overflow-visible (29/11/2026): .ui-btn recorta lo que sobresale y el número de avisos salía cortado.
            className="ui-btn ui-btn-secondary relative h-10 w-10 overflow-visible p-0"
          >
            <Bell size={18} aria-hidden="true" />
            {badges.notices > 0 && (
              <span className="absolute -right-1.5 -top-1.5 min-w-[20px] rounded-full bg-brand px-1 py-0.5 text-center text-[11px] font-bold leading-none text-white">
                {badges.notices > 99 ? "99+" : badges.notices}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            className="ui-btn ui-btn-secondary relative h-10 overflow-visible px-3.5 py-0"
          >
            <Menu size={18} aria-hidden="true" /> Menú
            {pending > 0 && (
              <span className="absolute -right-1.5 -top-1.5 min-w-[20px] rounded-full bg-warn px-1 py-0.5 text-center text-[11px] font-bold leading-none text-night">
                {pending > 99 ? "99+" : pending}
              </span>
            )}
          </button>
          </div>
        </header>

        {menuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú del admin">
            <button type="button" aria-label="Cerrar menú" className="absolute inset-0 bg-night/70 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
            <div className="absolute inset-y-0 left-0 flex w-[min(320px,86vw)] flex-col border-r border-white/10 bg-surface px-3 py-4 shadow-2xl">
              <div className="flex items-center justify-between px-3">
                {brand}
                <button type="button" onClick={() => setMenuOpen(false)} aria-label="Cerrar menú" className="rounded-full p-1.5 text-zinc-400 hover:text-ink">
                  <X size={20} />
                </button>
              </div>
              <div className="mt-5 px-1">
                <AdminCitySwitch />
              </div>
              <div className="mt-5 flex-1 overflow-y-auto pb-4">
                <NavList pathname={pathname} badges={badges} onNavigate={() => setMenuOpen(false)} />
              </div>
              <Link href="/" className="ui-btn ui-btn-secondary mx-1 h-11 justify-center text-sm">
                <ExternalLink size={16} aria-hidden="true" /> Ver la web
              </Link>
            </div>
          </div>
        )}

        <main className="mx-auto max-w-[1200px] px-4 pb-32 pt-6 sm:px-6 lg:px-10 lg:pt-10">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-white/[0.06] pb-6">
            <div className="min-w-0">
              {current.group && (
                <p className="mb-1.5 flex items-center gap-2 text-xs font-bold tracking-wide" style={{ color: current.color }}>
                  <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: current.color }} />
                  {current.group}
                </p>
              )}
              <h1 className="font-display text-2xl tracking-tight md:text-[28px]">{title}</h1>
              {subtitle && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">{subtitle}</p>}
              {current.city && (
                <div className="mt-3">
                  <AdminCityBadge />
                </div>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>

          <AccentContext.Provider value={current.accent}>{children}</AccentContext.Provider>
        </main>
      </div>
    </div>
  )
}
