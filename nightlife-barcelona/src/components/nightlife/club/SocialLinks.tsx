"use client"

import Icon from "../../ui/Icon"
import { InlineEditText } from "../../admin/InlineEdit"
import { useCanEdit } from "../../admin/EditAccess"
import { useLanguage } from "../../../context/LanguageContext"
import { emailHref } from "../../../lib/contactEmail"

// Redes del local o evento (25/10/2026): botones «Síguelos» de Instagram y TikTok (y la web, en
// los eventos). El admin y el dueño vinculado ven además, en la misma ficha, los campos para
// añadirlas o cambiarlas: vale escribir "@usuario" o pegar el enlace entero.
// Columnas: instagram, tiktok y website en clubs y events (supabase/40_redes_sociales.sql), y twitter (X) solo en clubs
// (supabase/145_red_social_x.sql, 28/11/2026). Correo de contacto, solo en clubs (supabase/166_correo_del_local.sql,
// 11/12/2026): botón «Correo» que abre el programa de correo de quien lo pulsa.

export function socialUrl(kind: "instagram" | "tiktok" | "website" | "x", raw?: string | null): string | null {
  const v = (raw || "").trim()
  if (!v) return null
  if (/^https?:\/\//i.test(v)) return v
  if (kind === "website") return `https://${v.replace(/^\/+/, "")}`
  const handle = v
    .replace(/^@/, "")
    .replace(/^(www\.)?(instagram\.com|tiktok\.com|twitter\.com|x\.com)\/@?/i, "")
    .replace(/[/?#].*$/, "")
  if (!handle) return null
  if (kind === "x") return `https://x.com/${handle}`
  return kind === "instagram" ? `https://instagram.com/${handle}` : `https://www.tiktok.com/@${handle}`
}

export default function SocialLinks({
  table,
  id,
  instagram,
  tiktok,
  twitter,
  xEnabled = false,
  website,
  showWebsite = false,
  email,
  emailEnabled = false,
  editExtras = [],
  onClick,
  className = "",
  variant = "default",
}: {
  table: "clubs" | "events"
  id: number
  instagram?: string | null
  tiktok?: string | null
  /** X (antes Twitter). Solo en clubs, y solo cuando la columna existe (xEnabled). */
  twitter?: string | null
  xEnabled?: boolean
  website?: string | null
  showWebsite?: boolean
  /** Correo de contacto. Solo en clubs, y solo cuando la columna existe (emailEnabled). */
  email?: string | null
  emailEnabled?: boolean
  /** Campos extra que solo ve y edita el admin o el dueño (p. ej. el enlace de compra de entradas de un club). */
  editExtras?: { field: string; label: string; value: string | null | undefined; placeholder: string }[]
  onClick?: (kind: "instagram_click" | "website_click" | "tiktok_click" | "x_click" | "email_click") => void
  className?: string
  // «tiles» (ficha «cine», 11/12/2026): casillas con el icono encima del nombre, bajo el título «Síguelos» de la sección.
  variant?: "default" | "tiles"
}) {
  const { t } = useLanguage()
  const canEdit = useCanEdit()
  const ig = socialUrl("instagram", instagram)
  const tt = socialUrl("tiktok", tiktok)
  const xx = xEnabled ? socialUrl("x", twitter) : null
  const web = showWebsite ? socialUrl("website", website) : null
  const mail = emailEnabled ? emailHref(email) : null

  // Cada red con su color (04/11/2026, ver .act en globals.css): Instagram rosa, TikTok turquesa, web verde azulado.
  const btn = "act flex flex-1 items-center justify-center gap-2 rounded-ctl px-4 py-3 text-sm font-semibold"

  if (!ig && !tt && !xx && !web && !mail && !canEdit) return null

  return (
    <div className={className}>
      {(ig || tt || xx || web || mail) && (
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
          {variant === "tiles" ? (
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  ig && { k: "instagram_click", href: ig, icon: "instagram", label: "Instagram", ext: true },
                  tt && { k: "tiktok_click", href: tt, icon: "tiktok", label: "TikTok", ext: true },
                  xx && { k: "x_click", href: xx, icon: "x", label: "X", ext: true },
                  web && { k: "website_click", href: web, icon: "globe", label: t("cine.web"), ext: true },
                  mail && { k: "email_click", href: mail, icon: "mail", label: t("clubPage.email"), ext: false },
                ].filter(Boolean) as { k: "instagram_click" | "tiktok_click" | "x_click" | "website_click" | "email_click"; href: string; icon: string; label: string; ext: boolean }[]
              ).map((a) => (
                <a
                  key={a.k}
                  href={a.href}
                  {...(a.ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  onClick={() => onClick?.(a.k)}
                  className="cine-ghost flex h-16 min-w-0 flex-col items-center justify-center gap-1.5 px-1 text-[11px] font-extrabold"
                >
                  <Icon name={a.icon} className="h-5 w-5" />
                  <span className="max-w-full truncate">{a.label}</span>
                </a>
              ))}
            </div>
          ) : (
          <>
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
            {xx && (
              <a href={xx} target="_blank" rel="noopener noreferrer" onClick={() => onClick?.("x_click")} className={btn}>
                <Icon name="x" className="h-4 w-4" /> X
              </a>
            )}
            {web && (
              <a href={web} target="_blank" rel="noopener noreferrer" onClick={() => onClick?.("website_click")} className={`${btn} act-web`}>
                <Icon name="globe" className="h-4 w-4" /> {t("clubPage.website")}
              </a>
            )}
            {mail && (
              <a href={mail} onClick={() => onClick?.("email_click")} className={btn}>
                <Icon name="mail" className="h-4 w-4" /> {t("clubPage.email")}
              </a>
            )}
          </div>
          </>
          )}
        </>
      )}

      {canEdit && (
        <dl className="mt-3 space-y-1.5 rounded-ctl border border-dashed border-purple-400/30 bg-purple-400/[0.04] p-3 text-xs">
          <p className="font-semibold text-purple-200">Redes{editExtras.length > 0 ? " y entradas" : ""} (solo lo ves tú)</p>
          {(
            [
              ["instagram", "Instagram", instagram, "@usuario o enlace"],
              ["tiktok", "TikTok", tiktok, "@usuario o enlace"],
              ...(xEnabled ? [["twitter", "X", twitter, "@usuario o enlace"] as const] : []),
              ["website", "Web", website, "https://..."],
              ...(emailEnabled ? [["email", "Correo", email, "reservas@tulocal.com"] as const] : []),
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
