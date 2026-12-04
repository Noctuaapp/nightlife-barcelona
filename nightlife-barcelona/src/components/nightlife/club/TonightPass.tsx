"use client"

import type { ReactNode } from "react"
import Icon from "../../ui/Icon"
import { useLanguage } from "../../../context/LanguageContext"
import { phoneHref } from "../../../lib/phone"
import { formatDuration, type Tonight } from "../../../lib/tonightStatus"

// «Pase de esta noche» de la ficha de un club (27/11/2026). Va justo debajo de la portada y responde en un vistazo lo que
// viene a buscar quien llega desde Google: si está abierto o a qué hora abre (con cuenta atrás), cuánto cuesta y la edad,
// y los dos botones que sirven de verdad (llamar y cómo llegar). Tiene forma de entrada de discoteca: la parte grande con
// la noche y el talón de la derecha con el precio, separados por un troquel. El color del borde dice el estado: verde
// abierto, violeta abre esta noche, gris si hoy no abre. Estilos en globals.css (.tonight-pass).
// Sustituye a la línea «Cerrado ahora» de la portada y a la tarjeta de Música / Precio / Edad mínima.

export function TonightPassView({
  tonight,
  price,
  minAge,
  phone,
  directionsUrl,
  ticketUrl,
  onCall,
  onRoute,
  onTicket,
  vibe = null,
  t,
}: {
  tonight: Tonight | null
  // 04/12/2026: cómo está el local ahora (lo marca el dueño en «Mi club» o sale de los check-ins de las últimas horas).
  vibe?: { level: string; label: string; detail: string | null } | null
  price: ReactNode | null
  minAge: ReactNode | null
  phone?: string | null
  directionsUrl?: string | null
  ticketUrl?: string | null
  onCall?: () => void
  onRoute?: () => void
  onTicket?: () => void
  t: (key: string) => string
}) {
  const tel = phoneHref(phone)
  const kind = tonight?.kind ?? "unknown"
  const tone = kind === "open" ? "is-open" : kind === "opens" ? "is-opens" : kind === "unknown" || kind === "variable" ? "is-unknown" : "is-closed"

  let headline: string | null = null
  let detail: string | null = null
  if (tonight && kind === "open") {
    headline = tonight.at ? t("tonightPass.openUntil").replace("{time}", tonight.at) : t("clubPage.openNow")
    detail = tonight.minutesTo !== null ? t("tonightPass.closesIn").replace("{d}", formatDuration(tonight.minutesTo, t)) : null
  } else if (tonight && kind === "opens" && tonight.at) {
    headline = t("tonightPass.opensAt").replace("{time}", tonight.at)
    const until = tonight.range ? tonight.range.split(/[–-]/)[1]?.trim() : null
    const parts = [tonight.minutesTo !== null ? t("tonightPass.opensIn").replace("{d}", formatDuration(tonight.minutesTo, t)) : null, until ? t("tonightPass.until").replace("{time}", until) : null].filter(Boolean)
    detail = parts.join(" · ") || null
  } else if (kind === "closedTonight") {
    headline = t("attendance.closedTonight")
    detail = t("tonightPass.seeWeek")
  } else if (kind === "variable") {
    // Noche sin horario fijo (28/11/2026): abre según sesiones o conciertos.
    headline = t("tonightPass.variable")
    detail = t("tonightPass.variableHint")
  } else if (kind === "tempClosed") {
    headline = t("clubPage.tempClosed")
  } else if (tonight?.range) {
    headline = tonight.range
  } else {
    headline = t("tonightPass.noHours")
  }

  const actions = [
    tel && { key: "call", href: tel, label: t("clubPage.call"), icon: "phone", cls: "tp-act-call", onClick: onCall, external: false },
    directionsUrl && { key: "route", href: directionsUrl, label: t("clubPage.directions"), icon: "map", cls: "tp-act-route", onClick: onRoute, external: true },
    ticketUrl && { key: "tickets", href: ticketUrl, label: t("tonightPass.tickets"), icon: "ticket", cls: "tp-act-tickets", onClick: onTicket, external: true },
  ].filter(Boolean) as { key: string; href: string; label: string; icon: string; cls: string; onClick?: () => void; external: boolean }[]

  const hasStub = !!(price || minAge)
  if (!tonight && !hasStub && actions.length === 0) return null

  // «10€ - 15€ con consumición»: la cantidad grande y el «con consumición» debajo, más pequeño.
  let priceMain: ReactNode = price
  let priceNote: string | null = null
  if (typeof price === "string") {
    const m = price.match(/^(.*?)\s+((?:con|amb|with|mit|avec|incl)\b.*)$/i)
    if (m && m[1].trim()) {
      priceMain = m[1].trim()
      priceNote = m[2].trim()
    }
  }

  return (
    <section className={`tonight-pass ${tone}`} aria-label={t("nav.tonight")}>
      <div className="tp-ticket">
        <div className="tp-main">
          <p className="tp-label">
            <span className="tp-dot" aria-hidden="true" />
            {t("nav.tonight")}
          </p>
          <p className="tp-headline">{headline}</p>
          {detail && <p className="tp-detail">{detail}</p>}
          {vibe && (
            <p className={`tp-vibe tp-vibe-${vibe.level}`}>
              <span className="tp-vibe-dot" aria-hidden="true" />
              <strong>{vibe.label}</strong>
              {vibe.detail && <span>· {vibe.detail}</span>}
            </p>
          )}
        </div>
        {hasStub && (
          <div className="tp-stub">
            {price && (
              <div>
                <p className="tp-stub-label">{t("tonightPass.entry")}</p>
                <div className="tp-price">{priceMain}</div>
                {priceNote && <p className="tp-price-note">{priceNote}</p>}
              </div>
            )}
            {minAge && <div className="tp-age">{minAge}</div>}
          </div>
        )}
      </div>
      {actions.length > 0 && (
        <div className={`tp-actions tp-actions-${actions.length}`}>
          {actions.map((a) => (
            <a key={a.key} href={a.href} onClick={a.onClick} className={`tp-act ${a.cls}`} {...(a.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
              <Icon name={a.icon} className="h-[18px] w-[18px]" />
              {a.label}
            </a>
          ))}
        </div>
      )}
    </section>
  )
}

export default function TonightPass(props: Omit<Parameters<typeof TonightPassView>[0], "t">) {
  const { t } = useLanguage()
  return <TonightPassView {...props} t={t} />
}
