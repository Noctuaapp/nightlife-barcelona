"use client"

import type { ReactNode, Ref } from "react"
import Icon from "../../ui/Icon"

// Pase de esta noche de la ficha «cine» (11/12/2026, diseño aprobado). Tarjeta de cristal que flota sobre la portada en el móvil y
// es la columna fija de la derecha en el ordenador. De arriba abajo: la noche de hoy y su horario, la barra de la noche (solo si
// está abierto: dónde estamos entre la hora de abrir y la de cerrar), los datos que haya (entrada, copas, edad, vestimenta) y los
// botones. Cada dato y cada botón sale solo si el local lo tiene: nada de casillas vacías.

export type PassAction = { key: string; href: string; label: string; icon: string; external: boolean; onClick?: () => void }
export type PassFact = { key: string; label: string; value: ReactNode }

export default function CinePass({
  passRef,
  dayLabel,
  range,
  statusLine,
  progress,
  facts,
  primary,
  secondary,
  follow,
  ariaLabel,
}: {
  passRef?: Ref<HTMLDivElement>
  dayLabel: string | null
  range: string | null
  statusLine: string | null
  progress: { pct: number; label: string } | null
  facts: PassFact[]
  primary: PassAction | null
  secondary: PassAction[]
  /** Solo en el ordenador: «Seguir», bajo una raya. */
  follow?: ReactNode
  ariaLabel: string
}) {
  const link = (a: PassAction, className: string, children: ReactNode, aria?: string) => (
    <a
      key={a.key}
      href={a.href}
      onClick={a.onClick}
      aria-label={aria}
      className={className}
      {...(a.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  )
  // El día solo sale junto a su horario: «Hoy, viernes» a secas no dice nada.
  const hasTop = !!range
  const shell =
    "rounded-[28px] border border-white/10 bg-[rgba(23,20,32,0.86)] p-5 shadow-[0_30px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-[24px] lg:p-6 lg:shadow-[0_30px_70px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)]"
  // Un local sin horario, sin datos y sin botones: no hay pase (sería una tarjeta vacía). En el ordenador queda «Seguir».
  if (!hasTop && !statusLine && !progress && facts.length === 0 && !primary && secondary.length === 0)
    return follow ? <div ref={passRef} className={`hidden lg:block ${shell}`}>{follow}</div> : <div ref={passRef} />

  return (
    <div
      ref={passRef}
      role="region"
      aria-label={ariaLabel}
      className={shell}
    >
      {hasTop && (
        <div className="flex items-baseline justify-between gap-3">
          {dayLabel ? <p className="text-[13px] font-bold text-[#b9b5c6] lg:text-sm">{dayLabel}</p> : <span />}
          {range && <p className="font-display text-right text-[15px] font-semibold tabular-nums text-[#f6f4fa] lg:text-base">{range}</p>}
        </div>
      )}

      {progress ? (
        <div className={`relative h-1.5 rounded-full bg-white/10 ${hasTop ? "mt-[30px] lg:mt-[42px]" : "mt-7"}`} aria-hidden="true">
          <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[rgba(245,165,74,0.35)] to-[#f5a54a]" style={{ width: `${progress.pct}%` }} />
          <div
            className="absolute -top-1.5 -ml-[9px] h-[18px] w-[18px] rounded-full bg-white shadow-[0_0_0_5px_rgba(245,165,74,0.3),0_0_18px_rgba(245,165,74,0.8)]"
            style={{ left: `${progress.pct}%` }}
          />
          <span
            className="absolute -top-[30px] whitespace-nowrap rounded-lg bg-[#f6f4fa] px-2 py-[3px] text-[11px] font-extrabold tabular-nums text-[#08070d]"
            style={{ left: `${progress.pct}%`, transform: `translateX(${progress.pct < 12 ? "-15%" : progress.pct > 88 ? "-85%" : "-50%"})` }}
          >
            {progress.label}
          </span>
        </div>
      ) : (
        statusLine && <p className={`text-sm font-semibold text-[#ffcf8f] ${hasTop ? "mt-2" : ""}`}>{statusLine}</p>
      )}

      {facts.length > 0 && (
        <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-[18px] bg-white/[0.08] ${progress ? "mt-[22px] lg:mt-6" : "mt-4"}`}>
          {facts.map((f, i) => (
            <div key={f.key} className={`min-w-0 bg-[#1a1724] p-3.5 lg:px-4 ${facts.length % 2 === 1 && i === facts.length - 1 ? "col-span-2" : ""}`}>
              <dt className="text-[11px] font-bold text-[#8f8a9f] lg:text-xs">{f.label}</dt>
              <dd className="font-display mt-1 break-words text-lg font-semibold leading-tight tabular-nums text-[#f6f4fa] lg:text-[19px]">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {(primary || secondary.length > 0) && (
        <>
          {/* Móvil: la acción principal y, al lado, las demás solo con su icono. */}
          <div className="mt-4 flex gap-2.5 lg:hidden">
            {primary &&
              link(
                primary,
                "cine-raise flex h-[54px] min-w-0 flex-1 items-center justify-center gap-2 px-3 text-base",
                <>
                  <Icon name={primary.icon} className="h-5 w-5 shrink-0" />
                  <span className="truncate">{primary.label}</span>
                </>,
              )}
            {secondary.slice(0, primary ? 2 : 3).map((a) =>
              primary
                ? link(a, "cine-ghost flex h-[54px] w-[54px] shrink-0 items-center justify-center", <Icon name={a.icon} className="h-5 w-5" />, a.label)
                : link(a, "cine-ghost flex h-[54px] min-w-0 flex-1 items-center justify-center gap-2 px-3 text-sm font-extrabold", <><Icon name={a.icon} className="h-5 w-5 shrink-0" /><span className="truncate">{a.label}</span></>),
            )}
          </div>
          {/* Ordenador: la acción principal a todo el ancho y debajo las demás, con su nombre. */}
          <div className="hidden lg:block">
            {primary &&
              link(
                primary,
                "cine-raise mt-[18px] flex h-14 items-center justify-center gap-2 text-base",
                <>
                  <Icon name={primary.icon} className="h-5 w-5" />
                  {primary.label}
                </>,
              )}
            {secondary.length > 0 && (
              <div className={`grid gap-2 ${primary ? "mt-2.5" : "mt-[18px]"} ${secondary.length >= 3 ? "grid-cols-3" : secondary.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
                {secondary.map((a) =>
                  link(
                    a,
                    "cine-ghost flex h-16 min-w-0 flex-col items-center justify-center gap-[5px] px-1 text-xs font-extrabold",
                    <>
                      <Icon name={a.icon} className="h-5 w-5" />
                      <span className="max-w-full truncate">{a.label}</span>
                    </>,
                  ),
                )}
              </div>
            )}
          </div>
        </>
      )}

      {follow && (
        <div className="hidden lg:block">
          <div className="-mx-6 mt-5 border-t border-white/[0.08]" />
          <div className="mt-[18px]">{follow}</div>
        </div>
      )}
    </div>
  )
}
