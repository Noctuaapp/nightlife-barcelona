"use client"

import { useState, type ReactNode, type Ref } from "react"
import Icon from "../../ui/Icon"

// Pase de esta noche de la ficha «cine» (11/12/2026, diseño aprobado). Tarjeta de cristal que flota sobre la portada en el móvil y
// es la columna fija de la derecha en el ordenador. De arriba abajo: la noche de hoy y su horario, la noche por horas (si abre hoy:
// las horas que ya han pasado, la de ahora y las que quedan), los datos que haya (entrada, copas, edad, vestimenta) y los botones. Cada dato y cada botón sale solo si el local lo tiene: nada de casillas vacías.

export type PassAction = { key: string; href: string; label: string; icon: string; external: boolean; onClick?: () => void }
export type PassFact = { key: string; label: string; value: ReactNode }
/** La noche por horas (13/12/2026): un bloque por hora entre la apertura y el cierre. `done` bloques ya pasados, `current` el de
 *  ahora y cuánto lleva (0–1); sin `current`, la noche aún no ha empezado. Sustituye a la barra con bolita, que parecía que se
 *  podía arrastrar. */
export type PassMeter = { blocks: number; done: number; current: { index: number; frac: number } | null }

/** La noche por horas: un bloque por hora; las pasadas en ámbar suave y la de ahora en ámbar, rellena hasta donde va. */
export function MeterBlocks({ meter, className = "" }: { meter: PassMeter; className?: string }) {
  return (
    <div aria-hidden="true" className={`flex gap-[3px] ${className}`}>
      {Array.from({ length: meter.blocks }, (_, i) => {
        const cur = meter.current && meter.current.index === i ? meter.current : null
        return (
          <span key={i} className={`relative h-2.5 flex-1 overflow-hidden rounded-[3px] ${i < meter.done ? "bg-[#f5a54a]/40" : "bg-white/[0.09]"}`}>
            {cur && <span className="absolute inset-y-0 left-0 rounded-[3px] bg-[#f5a54a] shadow-[0_0_10px_rgba(245,165,74,0.7)]" style={{ width: `${Math.max(18, Math.round(cur.frac * 100))}%` }} />}
          </span>
        )
      })}
    </div>
  )
}

export default function CinePass({
  passRef,
  dayLabel,
  range,
  statusLine,
  meter,
  facts,
  factsNote,
  primary,
  secondary,
  social,
  ariaLabel,
  week,
  weekLabel,
  weekOpen = false,
}: {
  passRef?: Ref<HTMLDivElement>
  dayLabel: string | null
  range: string | null
  statusLine: string | null
  meter: PassMeter | null
  facts: PassFact[]
  /** Texto entero de la entrada cuando no cabe en su casilla («30€ online / 50€ en puerta (incluye…)»). */
  factsNote?: ReactNode
  primary: PassAction | null
  secondary: PassAction[]
  /** «Seguir» y «Compartir» (17/12/2026): debajo de los botones, en el móvil y en el ordenador. Antes iban sobre la foto de
   *  portada y no se veían. */
  social?: ReactNode
  ariaLabel: string
  /** Horario de la semana, plegado bajo el de hoy (13/12/2026). `weekOpen`: abierto de entrada (p. ej. si hoy cierra). */
  week?: ReactNode
  weekLabel?: string
  weekOpen?: boolean
}) {
  // null = la persona aún no lo ha tocado: manda `weekOpen` (que se decide en el navegador, tras saber qué noche es hoy).
  const [toggled, setToggled] = useState<boolean | null>(null)
  const showWeek = toggled ?? weekOpen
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
  // Un local sin horario, sin datos y sin botones: el pase solo lleva «Seguir» y «Compartir».
  if (!hasTop && !statusLine && !meter && !week && facts.length === 0 && !primary && secondary.length === 0)
    return social ? <div ref={passRef} role="region" aria-label={ariaLabel} className={shell}><div className="grid grid-cols-2 gap-2">{social}</div></div> : <div ref={passRef} />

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

      {meter && <MeterBlocks meter={meter} className={hasTop ? "mt-4" : ""} />}
      {statusLine && <p className={`text-sm font-semibold text-[#ffcf8f] ${meter ? "mt-2.5" : hasTop ? "mt-2" : ""}`}>{statusLine}</p>}

      {week && weekLabel && (
        <div className={hasTop || meter || statusLine ? "mt-3" : ""}>
          <button
            type="button"
            onClick={() => setToggled(!showWeek)}
            aria-expanded={showWeek}
            aria-controls="pase-semana"
            className="flex w-full items-center justify-between gap-3 rounded-[14px] bg-white/[0.04] px-3.5 py-2.5 text-left text-[13px] font-bold text-[#d8d4e2] ring-1 ring-white/[0.07] transition hover:bg-white/[0.07]"
          >
            <span className="flex items-center gap-2">
              <Icon name="clock" className="h-4 w-4 text-[#8f8a9f]" />
              {weekLabel}
            </span>
            <Icon name="chevronDown" className={`h-4 w-4 text-[#8f8a9f] transition-transform motion-reduce:transition-none ${showWeek ? "rotate-180" : ""}`} />
          </button>
          {/* Siempre en la página (también plegado) para que Google lea el horario entero. */}
          <div id="pase-semana" hidden={!showWeek} className="px-1 pt-1">
            {week}
          </div>
        </div>
      )}

      {facts.length > 0 && (
        <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-[18px] bg-white/[0.08] ${hasTop || meter || statusLine || week ? "mt-[18px] lg:mt-5" : ""}`}>
          {facts.map((f, i) => (
            <div key={f.key} className={`min-w-0 bg-[#1a1724] p-3.5 lg:px-4 ${facts.length % 2 === 1 && i === facts.length - 1 ? "col-span-2" : ""}`}>
              <dt className="text-[11px] font-bold text-[#8f8a9f] lg:text-xs">{f.label}</dt>
              <dd className="font-display mt-1 break-words text-lg font-semibold leading-tight tabular-nums text-[#f6f4fa] lg:text-[19px]">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {factsNote && <p className="mt-2.5 px-1 text-[13px] leading-snug text-[#b9b5c6]">{factsNote}</p>}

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

      {social && (
        <div className={`grid grid-cols-2 gap-2 ${primary || secondary.length > 0 ? "mt-2.5" : hasTop || meter || statusLine || week || facts.length > 0 ? "mt-4" : ""}`}>{social}</div>
      )}
    </div>
  )
}
