"use client"

import Icon from "../../ui/Icon"
import { InlineEditText } from "../../admin/InlineEdit"
import { useCanEdit } from "../../admin/EditAccess"
import { useLanguage } from "../../../context/LanguageContext"
import { formatPhone, phoneHref } from "../../../lib/phone"

// Redes del local o evento (25/10/2026): botones «Síguelos» de Instagram y TikTok (y la web, en
// los eventos). El admin y el dueño vinculado ven además, en la misma ficha, los campos para
// añadirlas o cambiarlas: vale escribir "@usuario" o pegar el enlace entero.
// Columnas: instagram, tiktok y website en clubs y events (supabase/40_redes_sociales.sql).

export function socialUrl(kind: "instagram" | "tiktok" | "website", raw?: string | null): string | null {
  const v = (raw || "").trim()
  if (!v) return null
  if (/^https?:\/\//i.test(v)) return v
  if (kind === "website") return `https://${v.replace(/^\/+/, "")}`
  const handle = v
    .replace(/^@/, "")
    .replace(/^(www\.)?(instagram\.com|tiktok\.com)\/@?/i, "")
    .replace(/[/?#].*$/, "")
  if (!handle) return null
  return kind === "instagram" ? `https://instagram.com/${handle}` : `https://www.tiktok.com/@${handle}`
}

export default function SocialLinks({
  table,
  id,
  instagram,
  tiktok,
  website,
  phone,
  name,
  showWebsite = false,
  editExtras = [],
  onClick,
  className = "",
}: {
  table: "clubs" | "events"
  id: number
  instagram?: string | null
  tiktok?: string | null
  website?: string | null
  /** Teléfono del local (columna clubs.phone, SQL 131): botón «Llamar». */
  phone?: string | null
  /** Nombre del local, para el texto accesible del botón «Llamar». */
  name?: string
  showWebsite?: boolean
  /** Campos extra que solo ve y edita el admin o el dueño (p. ej. el enlace de compra de entradas de un club). */
  editExtras?: { field: string; label: string; value: string | null | undefined; placeholder: string }[]
  onClick?: (kind: "instagram_click" | "website_click" | "tiktok_click" | "phone_click") => void
  className?: string
}) {
  const { t } = useLanguage()
  const canEdit = useCanEdit()
  const ig = socialUrl("instagram", instagram)
  const tt = socialUrl("tiktok", tiktok)
  const web = showWebsite ? socialUrl("website", website) : null
  const tel = phoneHref(phone)

  // Cada red con su color (04/11/2026, ver .act en globals.css): Instagram rosa, TikTok turquesa, web verde azulado.
  const btn = "act flex flex-1 items-center justify-center gap-2 rounded-ctl px-4 py-3 text-sm font-semibold"

  if (!ig && !tt && !web && !tel && !canEdit) return null

  return (
    <div className={className}>
      {tel && (
        // Tarjeta para llamar (26/11/2026): el número a la vista y un botón claro. En el móvil abre la app de llamadas con el número
        // ya puesto (no llama sola). Estilos: .call-card en globals.css.
        <a
          href={tel}
          // Se anota como «phone_click» (sin categoría «taxi»): sale en Admin › Datos, columna «Llamar», y en Clics.
          onClick={() => onClick?.("phone_click")}
          aria-label={name ? t("clubPage.callAria").replace("{name}", name) : t("clubPage.call")}
          className="call-card mb-4"
        >
          <span className="call-card-ico" aria-hidden="true">
            <Icon name="phone" className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-zinc-400">{t("clubPage.phone")}</span>
            <span className="block truncate text-[17px] font-bold tabular-nums tracking-tight text-ink">{formatPhone(phone)}</span>
          </span>
          <span className="call-card-cta" aria-hidden="true">{t("clubPage.call")}</span>
        </a>
      )}
      {(ig || tt || web) && (
        <>
          {/* Degradado de Instagram para su icono (lo usa .act-ig en globals.css). */}
          <svg width="0" height="0" className="absolute" aria-hidden="true">
            <defs>
              <linearGradient id="noctua-ig-grad" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0" stopColor="#fdc468" />
                <stop offset="0.35" stopColor="#fa7e1e" />
                <stop offset="0.6" stopColor="#d62976" />
                <stop offset="0.85" stopColor="#962fbf" />
                <stop offset="1" stopColor="#4f5bd5" />
              </linearGradient>
            </defs>
          </svg>
          <p className="mb-2 text-xs font-semibold text-zinc-400">{t("clubPage.followThem")}</p>
          <div className="flex flex-wrap gap-2">
            {ig && (
              <a href={ig} target="_blank" rel="noopener noreferrer" onClick={() => onClick?.("instagram_click")} className={`${btn} act-ig`}>
                <Icon name="instagram" className="h-4 w-4" /> Instagram
              </a>
            )}
            {tt && (
              <a href={tt} target="_blank" rel="noopener noreferrer" onClick={() => onClick?.("tiktok_click")} className={`${btn} act-tt`}>
                <Icon name="tiktok" className="h-4 w-4" /> TikTok
              </a>
            )}
            {web && (
              <a href={web} target="_blank" rel="noopener noreferrer" onClick={() => onClick?.("website_click")} className={`${btn} act-web`}>
                <Icon name="globe" className="h-4 w-4" /> {t("clubPage.website")}
              </a>
            )}
          </div>
        </>
      )}

      {canEdit && (
        <dl className="mt-3 space-y-1.5 rounded-ctl border border-dashed border-purple-400/30 bg-purple-400/[0.04] p-3 text-xs">
          <p className="font-semibold text-purple-200">Redes{editExtras.length > 0 ? " y entradas" : ""} (solo lo ves tú)</p>
          {(
            [
              ["instagram", "Instagram", instagram, "@usuario o enlace"],
              ["tiktok", "TikTok", tiktok, "@usuario o enlace"],
              ["website", "Web", website, "https://..."],
              ...editExtras.map((e) => [e.field, e.label, e.value, e.placeholder] as const),
            ] as (readonly [string, string, string | null | undefined, string])[]
          ).map(([field, label, value, ph]) => (
            <div key={field} className="flex items-baseline gap-2">
              <dt className="w-[4.5rem] shrink-0 text-zinc-400">{label}</dt>
              <dd className="min-w-0 flex-1 break-all text-zinc-200">
                <InlineEditText table={table} id={id} field={field} value={value ?? undefined} placeholder={ph} emptyLabel={`añadir ${label}`} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
