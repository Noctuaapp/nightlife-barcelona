"use client"

import { useState, type CSSProperties, type ReactNode, type Ref } from "react"
import Icon from "../../ui/Icon"
import { nameVars } from "./nameSize"

// Piezas de las fichas de evento y de noche «cine» (11/12/2026, diseño aprobado): la portada con el cartel, el pase con la fecha
// y las entradas, y la barra fija del móvil. Solo pintan: los datos y lo que se anota al pulsar llegan ya hechos de cada ficha.

export type CineAction = { key: string; href: string; label: string; icon: string; external: boolean; onClick?: () => void }
export type CineTier = { key: string; name: string; detail?: string | null; price?: string | null; href?: string | null; soldOut?: boolean; onClick?: () => void }

export function CineHero({
  backdrop,
  status,
  line,
  title,
  titleText,
  meta,
  actions,
  adminImage,
}: {
  backdrop: ReactNode
  status: { tone: "live" | "soon" | "off"; text: string } | null
  line: ReactNode
  title: ReactNode
  /** El título en texto, para calcular su tamaño (.cine-name: que la palabra más larga quepa en una línea). */
  titleText: string
  meta: ReactNode
  actions: ReactNode
  adminImage?: ReactNode
}) {
  const dot = { live: "bg-[#34d399] shadow-[0_0_0_4px_rgba(52,211,153,0.22),0_0_14px_#34d399]", soon: "bg-[#a08bff] shadow-[0_0_0_4px_rgba(160,139,255,0.25),0_0_14px_#a08bff]", off: "bg-[#8f8a9f]" }
  const border = { live: "!border-[#34d399]/35", soon: "!border-[#a08bff]/45", off: "" }
  return (
    <section className="relative h-[560px] overflow-hidden">
      <div className="absolute inset-0">{backdrop}</div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_40%_at_12%_6%,rgba(160,139,255,0.45)_0%,rgba(160,139,255,0)_70%),radial-gradient(50%_35%_at_95%_40%,rgba(255,95,150,0.22)_0%,rgba(255,95,150,0)_70%)] mix-blend-screen" />
      <svg aria-hidden="true" className="cine-grain absolute inset-0 h-full w-full">
        <filter id="cine-grain-ev">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#cine-grain-ev)" />
      </svg>
      {/* Velo más oscuro donde va el texto (18/12/2026: en carteles con letras, como el de The Halo Effect, el título y la fecha
          no se leían). */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,7,13,0.55)_0%,rgba(8,7,13,0)_16%,rgba(8,7,13,0.25)_30%,rgba(8,7,13,0.78)_50%,rgba(8,7,13,0.93)_70%,#08070d_100%)] lg:bg-[linear-gradient(180deg,rgba(8,7,13,0.35)_0%,rgba(8,7,13,0)_22%,rgba(8,7,13,0.2)_38%,rgba(8,7,13,0.85)_68%,#08070d_100%),linear-gradient(90deg,rgba(8,7,13,0.8)_0%,rgba(8,7,13,0.35)_45%,rgba(8,7,13,0)_70%)]" />
      <div className="pointer-events-none relative mx-auto flex h-full max-w-[1280px] flex-col px-4 lg:px-10">
        <div className="pointer-events-auto flex justify-end gap-2.5 pt-4 lg:pt-6">{actions}</div>
        <div className="mt-auto pb-[76px] lg:max-w-[760px] lg:pb-[72px]">
          {status && (
            <p role="status" className={`cine-glass mb-4 inline-flex items-center gap-2 rounded-full py-2 pl-3 pr-3.5 text-[13px] lg:mb-[18px] lg:text-sm ${border[status.tone]}`}>
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dot[status.tone]}`} />
              <strong className="text-[#f6f4fa]">{status.text}</strong>
            </p>
          )}
          <p className="pointer-events-auto text-[13px] font-bold text-[#d9cfff] [text-shadow:0_1px_2px_rgba(0,0,0,0.9),0_0_18px_rgba(0,0,0,0.85)] lg:text-[15px]">{line}</p>
          <h1
            style={nameVars(titleText) as CSSProperties}
            className="font-display cine-name pointer-events-auto mt-1.5 font-bold leading-[0.95] tracking-[-0.025em] text-[#f6f4fa] [text-shadow:0_2px_4px_rgba(0,0,0,0.6),0_8px_36px_rgba(0,0,0,0.85)] lg:mt-2 lg:leading-[0.92]"
          >
            {title}
          </h1>
          <div className="pointer-events-auto mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13px] text-[#e4e0ec] [text-shadow:0_1px_2px_rgba(0,0,0,0.9)] lg:mt-[18px] lg:text-[15px]">{meta}</div>
        </div>
      </div>
      {adminImage}
    </section>
  )
}

export function CineEventPass({
  passRef,
  ariaLabel,
  stub,
  time,
  detail,
  tiersTitle,
  tiers,
  soldOutLabel,
  primary,
  extras,
  extrasWide,
  social,
  note,
  admin,
  onSelect,
}: {
  passRef?: Ref<HTMLDivElement>
  ariaLabel: string
  stub: { top: string; day: number; month: string; bottom: string | null } | null
  time: string | null
  detail: string | null
  tiersTitle: string
  tiers: CineTier[]
  soldOutLabel: string
  primary: (selected: CineTier | null) => CineAction | null
  /** Botones cuadrados junto a la acción principal en el móvil (calendario, guardar…). */
  extras: ReactNode
  /** Los mismos, como casillas con nombre, en el ordenador. */
  extrasWide: ReactNode
  /** «Guardar» y «Compartir» (17/12/2026), debajo de los botones en el móvil y en el ordenador, como en la ficha del local.
   *  Antes «Compartir» iba sobre la foto de portada y no se veía. */
  social?: ReactNode
  note: string | null
  admin?: ReactNode
  onSelect?: (tier: CineTier) => void
}) {
  const buyable = tiers.filter((x) => x.href && !x.soldOut)
  const [selectedKey, setSelectedKey] = useState<string | null>(buyable[0]?.key ?? null)
  const selected = tiers.find((x) => x.key === selectedKey) ?? null
  const action = primary(selected)
  const selectable = buyable.length > 1
  const link = (a: CineAction, className: string, children: ReactNode) => (
    <a href={a.href} onClick={a.onClick} className={className} {...(a.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {children}
    </a>
  )

  return (
    <div
      ref={passRef}
      role="region"
      aria-label={ariaLabel}
      className="rounded-[28px] border border-white/10 bg-[rgba(23,20,32,0.86)] p-5 shadow-[0_30px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-[24px] lg:p-6"
    >
      {(stub || time || detail) && (
        <div className="flex items-center gap-[18px]">
          {stub && (
            <div className="w-[78px] shrink-0 rounded-[18px] bg-[#f6f4fa] py-2.5 text-center text-[#08070d]">
              <p className="text-[11px] font-extrabold">{stub.top}</p>
              <p className="font-display my-0.5 text-[34px] font-bold leading-none tabular-nums">{stub.day}</p>
              <p className="text-[11px] font-extrabold text-[#6a46f5]">{stub.month}</p>
              {stub.bottom && <p className="mt-0.5 px-1 text-[10px] font-bold leading-tight text-zinc-500">{stub.bottom}</p>}
            </div>
          )}
          <div className="min-w-0 flex-1">
            {time && <p className="font-display text-xl font-semibold tabular-nums text-[#f6f4fa]">{time}</p>}
            {detail && <p className={`text-[13px] leading-snug text-[#b9b5c6] ${time ? "mt-1.5" : ""}`}>{detail}</p>}
          </div>
        </div>
      )}

      {(tiers.length > 0 || admin) && (
        <>
          {(stub || time || detail) && (
            <div aria-hidden="true" className="relative -mx-5 my-[18px] border-t-2 border-dashed border-white/[0.12] lg:-mx-6">
              <span className="absolute -left-[11px] -top-3 h-[22px] w-[22px] rounded-full bg-[#08070d]" />
              <span className="absolute -right-[11px] -top-3 h-[22px] w-[22px] rounded-full bg-[#08070d]" />
            </div>
          )}
          {tiers.length > 0 && (
            <>
              <p className="mb-2.5 text-xs font-extrabold text-[#8f8a9f]">{tiersTitle}</p>
              <div className="flex flex-col gap-2" role={selectable ? "radiogroup" : undefined} aria-label={selectable ? tiersTitle : undefined}>
                {tiers.map((x) => {
                  const on = selectable && x.key === selectedKey
                  const canPick = selectable && !!x.href && !x.soldOut
                  // Un precio de verdad («35€», «Gratis», «20–45 €») va grande a la derecha. Un texto largo («Consultar en
                  // Ticketmaster») va debajo del nombre, en pequeño (17/12/2026: a la derecha se montaba encima de «Entrada»).
                  const longPrice = !!x.price && x.price.trim().length > 14
                  const body = (
                    <>
                      {selectable && (
                        <span aria-hidden="true" className={`h-[18px] w-[18px] shrink-0 rounded-full border-2 ${on ? "border-[6px] border-[#f5a54a]" : "border-white/25"}`} />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className={`block break-words text-[15px] font-bold ${x.soldOut ? "line-through" : ""}`}>{x.name}</span>
                        {x.detail && <span className={`mt-0.5 block text-xs ${on ? "text-[#d9bf9a]" : "text-[#8f8a9f]"}`}>{x.detail}</span>}
                        {longPrice && !x.soldOut && <span className="mt-0.5 block break-words text-[13px] font-semibold text-[#d8d4e2]">{x.price}</span>}
                      </span>
                      {x.soldOut ? (
                        <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-extrabold">{soldOutLabel}</span>
                      ) : (
                        x.price && !longPrice && <span className="font-display max-w-[55%] shrink-0 text-right text-[17px] font-semibold leading-tight tabular-nums">{x.price}</span>
                      )}
                    </>
                  )
                  const cls = `flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-[#f6f4fa] ${
                    on ? "border-[#f5a54a]/60 bg-[rgba(245,165,74,0.12)]" : "border-white/[0.12] bg-[#1a1724]"
                  } ${x.soldOut ? "opacity-55" : ""}`
                  return canPick ? (
                    <button
                      key={x.key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setSelectedKey(x.key)
                        onSelect?.(x)
                      }}
                      className={cls}
                    >
                      {body}
                    </button>
                  ) : (
                    <div key={x.key} className={cls}>
                      {body}
                    </div>
                  )
                })}
              </div>
            </>
          )}
          {admin}
        </>
      )}

      {/* Móvil: la acción principal y, al lado, calendario y guardar. */}
      <div className="mt-4 flex gap-2.5 lg:hidden">
        {action &&
          link(
            action,
            "cine-raise flex h-[54px] min-w-0 flex-1 items-center justify-center gap-2 px-3 text-[15px]",
            <>
              {/* En pantallas estrechas, sin icono: así «Comprar entrada» cabe entero junto a los dos botones. */}
              <Icon name={action.icon} className="hidden h-5 w-5 shrink-0 min-[400px]:block" />
              <span className="truncate">{action.label}</span>
            </>,
          )}
        {extras}
      </div>
      {/* Ordenador: la acción principal a todo el ancho y debajo las demás, con su nombre. */}
      <div className="hidden lg:block">
        {action &&
          link(
            action,
            "cine-raise mt-[18px] flex h-14 items-center justify-center gap-2 text-base",
            <>
              <Icon name={action.icon} className="h-5 w-5" />
              {action.label}
            </>,
          )}
        {/* Tantas columnas como casillas haya (calendario, cómo llegar…): sin huecos vacíos. */}
        <div className="mt-2.5 grid auto-cols-fr grid-flow-col gap-2 empty:hidden">{extrasWide}</div>
      </div>
      {social && <div className="mt-2.5 grid grid-cols-2 gap-2">{social}</div>}
      {note && <p className="mt-3 text-center text-xs text-[#8f8a9f]">{note}</p>}
    </div>
  )
}

// Barra fija del móvil, igual que en la ficha de local: sale cuando el pase ya no se ve.
export function CineBar({
  barRef,
  hidden,
  title,
  sub,
  action,
}: {
  barRef?: Ref<HTMLDivElement>
  hidden: boolean
  title: string
  sub: string | null
  action: CineAction | null
}) {
  if (!action) return null
  return (
    <div ref={barRef} className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:hidden ${hidden ? "hidden" : ""}`}>
      <div className="pointer-events-auto mx-auto flex max-w-md items-center gap-3 rounded-3xl border border-white/[0.12] bg-[rgba(23,20,32,0.86)] py-2.5 pl-[18px] pr-2.5 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] backdrop-blur-[20px]">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-extrabold tabular-nums text-[#f6f4fa]">{title}</span>
          {sub && <span className="mt-0.5 block truncate text-xs text-[#8f8a9f]">{sub}</span>}
        </span>
        <a
          href={action.href}
          onClick={action.onClick}
          {...(action.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="cine-raise flex h-[52px] shrink-0 items-center gap-2 px-5 text-[15px]"
        >
          <Icon name={action.icon} className="h-5 w-5" />
          {action.label}
        </a>
      </div>
    </div>
  )
}

// Hook pequeño: el pase está en pantalla (para esconder la barra fija mientras se ve).
export { usePassOnScreen } from "./usePassOnScreen"
