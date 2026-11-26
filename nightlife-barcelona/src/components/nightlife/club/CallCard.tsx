"use client"

import Icon from "../../ui/Icon"
import { useLanguage } from "../../../context/LanguageContext"
import { formatPhone, phoneHref } from "../../../lib/phone"

// Tarjeta «Llamar» de la ficha de un club (26/11/2026): va en el recuadro de Favoritos / Asistiré / Check-in. El número a la vista
// y un botón claro; en el móvil abre la app de llamadas con el número ya puesto (no llama sola). Estilos: .call-card en globals.css.
// Sin teléfono (columna clubs.phone, SQL 131) no se pinta nada.
export default function CallCard({
  phone,
  name,
  onClick,
  className = "",
}: {
  phone?: string | null
  name?: string
  onClick?: () => void
  className?: string
}) {
  const { t } = useLanguage()
  const tel = phoneHref(phone)
  if (!tel) return null
  return (
    <a
      href={tel}
      onClick={onClick}
      aria-label={name ? t("clubPage.callAria").replace("{name}", name) : t("clubPage.call")}
      className={`call-card ${className}`}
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
  )
}
