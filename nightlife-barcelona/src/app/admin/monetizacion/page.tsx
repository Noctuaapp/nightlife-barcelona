"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { BadgeEuro, BarChart3, CalendarHeart, ExternalLink, FileText, QrCode, Sparkles, Store, Trophy, type LucideIcon } from "lucide-react"
import AdminShell from "../../../components/admin/AdminShell"
import { Panel, SectionTitle, StatTile, BTN_GHOST_SM } from "../../../components/admin/ui"
import { supabase } from "../../../lib/supabase"
import { isAdminEmail } from "../../../lib/admin"
import { nightDate } from "../../../lib/picks"

// Monetización en una sola página (29/11/2026, «entre el Top 3, los destacados y los informes de local veo un caos y no me aclaro»).
// No hace nada nuevo: explica cada cosa que se vende o que ayuda a vender, cuándo usarla y lleva a la pantalla donde se gestiona.
// Arriba, cuatro números de cómo está ahora mismo.

type Item = { title: string; what: string; when: string; href: string; cta: string; icon: LucideIcon; external?: boolean }

const SELL: Item[] = [
  {
    title: "Destacado",
    icon: Sparkles,
    what: "El local sale el primero en /clubs y en las páginas de su zona o barrio, con la etiqueta «Destacado».",
    when: "Para un local que quiere más visibilidad unos días concretos: esta noche, el fin de semana, una semana, un mes o cada viernes. Se acaba solo.",
    href: "/admin/destacados",
    cta: "Poner un destacado",
  },
  {
    title: "Muy destacado",
    icon: Sparkles,
    what: "Lo mismo, con borde dorado, y además el primero del carrusel «Esta noche» de la portada. Es lo que más se ve.",
    when: "Para quien paga más. Se pone en la misma pantalla, eligiendo el nivel «Muy destacado».",
    href: "/admin/destacados",
    cta: "Poner un muy destacado",
  },
  {
    title: "Top 3",
    icon: Trophy,
    what: "Tres locales en un bloque propio de la portada, para una noche o toda la semana, con la etiqueta «Patrocinado».",
    when: "Lo más visible de la portada: para quien quiere salir en grande. Solo caben tres a la vez.",
    href: "/admin/recomendados",
    cta: "Poner el Top 3",
  },
  {
    title: "Local del día",
    icon: CalendarHeart,
    what: "Una tarjeta suave que sube sola en la portada, una vez al día por persona, con la foto del local, «Ver local» y la etiqueta «Patrocinado».",
    when: "Para vender días sueltos: uno por día y ciudad. Ideal para llamar a un local con «me queda un hueco este mes». Ves cuántos la vieron y la tocaron.",
    href: "/admin/local-del-dia",
    cta: "Repartir los días",
  },
]

const PLANS: Item = {
  title: "Planes de los locales",
  icon: BadgeEuro,
  what: "Qué plan de Noctua tiene cada club o evento (los planes los defines tú), desde cuándo, cuánto paga y si está al día.",
  when: "Para llevar las cuentas cuando tengas varios locales: ves quién paga qué, cuánto entra al mes y quién está pendiente.",
  href: "/admin/planes",
  cta: "Ver los planes",
}

const HELP_SELL: Item[] = [
  {
    title: "Informe para locales",
    icon: FileText,
    what: "Una hoja con lo que la gente hace con un local en Noctua (visitas a su ficha, clics, de dónde llegan…).",
    when: "Para enseñarla o enviarla a un club cuando le propones ser local fundador o un destacado.",
    href: "/admin/informe",
    cta: "Hacer un informe",
  },
  {
    title: "Datos de negocio",
    icon: BarChart3,
    what: "Cifras de conjunto de la noche: zonas, horas, música, qué busca la gente.",
    when: "Para hablar con managers, grupos de ocio o quien compre datos. Nunca datos de una persona.",
    href: "/admin/datos",
    cta: "Ver los datos",
  },
  {
    title: "Página «Para locales»",
    icon: Store,
    what: "La página pública que explica a un dueño qué puede hacer con su ficha en Noctua.",
    when: "El enlace que le mandas por WhatsApp o email antes de hablar con él: noctuaapp.com/para-locales.",
    href: "/para-locales",
    cta: "Abrir la página",
    external: true,
  },
  {
    title: "Cartel y pegatina QR",
    icon: QrCode,
    what: "Cartel A4 o pegatina con un QR a Noctua. Le pones el nombre del sitio y en Visitas ves cuánta gente entra desde cada uno.",
    when: "Para colgarlo en bares, hostales o tiendas que colaboran. Cada local tiene además su pegatina propia en «Mi club».",
    href: "/cartel",
    cta: "Hacer un cartel",
    external: true,
  },
]

// Lo que cualquier local con la ficha vinculada ya tiene gratis en «Mi club»: es lo que le das a cambio de entrar.
const FREE_FOR_VENUES = [
  "Editar su ficha (horario, precios, fotos, música)",
  "Historias de 24 h",
  "Promo flash de la noche",
  "Código Noctua (su promo solo para gente de Noctua)",
  "Lista Noctua y lista de puerta",
  "Responder opiniones",
  "Preguntas frecuentes del local",
  "Su pegatina QR",
  "Buzón para hablar contigo",
]

function Card({ item }: { item: Item }) {
  const Icon = item.icon
  return (
    <Panel pad="p-5" className="flex flex-col">
      <h3 className="flex items-center gap-2.5 text-[15px] font-bold text-ink">
        <span className="ui-icon">
          <Icon size={15} aria-hidden="true" />
        </span>
        {item.title}
      </h3>
      <p className="mt-3 text-sm leading-relaxed text-zinc-200">{item.what}</p>
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.when}</p>
      <div className="mt-auto pt-4">
        {item.external ? (
          <a href={item.href} target="_blank" rel="noopener noreferrer" className={BTN_GHOST_SM}>
            {item.cta} <ExternalLink size={14} aria-hidden="true" />
          </a>
        ) : (
          <Link href={item.href} className={BTN_GHOST_SM}>
            {item.cta}
          </Link>
        )}
      </div>
    </Panel>
  )
}

const addDays = (day: string, n: number) => new Date(new Date(`${day}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10)
const dowOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay()

export default function AdminMonetizationPage() {
  const [checking, setChecking] = useState(true)
  const [stats, setStats] = useState<{ tonight: number | null; upcoming: number | null; owners: number | null; picks: number | null }>({
    tonight: null,
    upcoming: null,
    owners: null,
    picks: null,
  })

  useEffect(() => {
    const init = async () => {
      const { data } = await supabase.auth.getSession()
      if (!isAdminEmail(data.session?.user.email)) {
        window.location.href = "/"
        return
      }
      setChecking(false)
      const today = nightDate()
      const [features, owners, picks] = await Promise.all([
        supabase.from("club_features").select("starts_on, ends_on, weekdays").or(`ends_on.is.null,ends_on.gte.${today}`),
        supabase.from("clubs").select("id", { count: "exact", head: true }).not("owner_user_id", "is", null).eq("hidden", false),
        supabase.from("noctua_picks").select("id", { count: "exact", head: true }).lte("starts_on", today).gte("ends_on", today),
      ])
      const rows = (features.data || []) as { starts_on: string; ends_on: string | null; weekdays: number[] | null }[]
      const tonight = rows.filter((r) => r.starts_on <= today && (!r.weekdays || r.weekdays.includes(dowOf(today)))).length
      // Próximos: los que aún no han empezado, o los semanales que no tocan esta noche pero sí otro día.
      const upcoming = rows.length - tonight
      setStats({
        tonight: features.error ? null : tonight,
        upcoming: features.error ? null : upcoming,
        owners: owners.error ? null : owners.count ?? 0,
        picks: picks.error ? null : picks.count ?? 0,
      })
    }
    init()
  }, [])

  if (checking) {
    return (
      <AdminShell title="Monetización">
        <p className="text-sm text-zinc-400">Comprobando acceso…</p>
      </AdminShell>
    )
  }

  const n = (v: number | null) => (v === null ? "—" : v)

  return (
    <AdminShell
      title="Monetización"
      subtitle="Todo lo que Noctua puede vender a los locales, en un solo sitio: qué es cada cosa, cuándo usarla y dónde se gestiona."
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Destacados esta noche" value={n(stats.tonight)} icon={Sparkles} />
        <StatTile label="Destacados programados" value={n(stats.upcoming)} note="Otros días o noches" icon={Sparkles} />
        <StatTile label="Top 3 vendido" value={stats.picks === null ? "—" : stats.picks > 0 ? "Sí" : "No"} note="Esta noche o esta semana" icon={Trophy} />
        <StatTile label="Locales con dueño" value={n(stats.owners)} note="Con la ficha vinculada" icon={Store} />
      </div>

      <SectionTitle className="mb-4 mt-10">Lo que vendes</SectionTitle>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {SELL.map((item) => (
          <Card key={item.title} item={item} />
        ))}
      </div>

      <SectionTitle className="mb-4 mt-10">Quién paga qué</SectionTitle>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Card item={PLANS} />
      </div>

      <SectionTitle className="mb-4 mt-10">Lo que te ayuda a vender</SectionTitle>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {HELP_SELL.map((item) => (
          <Card key={item.title} item={item} />
        ))}
      </div>

      <SectionTitle className="mb-4 mt-10">Lo que el local ya tiene gratis en «Mi club»</SectionTitle>
      <Panel pad="p-5">
        <p className="text-sm text-zinc-400">Es lo que le ofreces a cambio de vincular su ficha. No lo gestionas tú: lo usa el dueño desde «Mi club».</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {FREE_FOR_VENUES.map((f) => (
            <li key={f} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-200">
              {f}
            </li>
          ))}
        </ul>
      </Panel>
    </AdminShell>
  )
}
