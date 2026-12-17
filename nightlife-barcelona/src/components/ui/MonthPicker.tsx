"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { CalendarIcon, ChevronDownIcon, CloseIcon } from "./FilterIcons"
import { chipClass } from "./FilterBar"

// «Elegir mes» de Eventos (17/12/2026). Sustituye al desplegable del sistema, que en el móvil sacaba una rueda gris sin
// relación con la web. Es un atajo más de la fila; al tocarlo se abre:
//   · Móvil: una hoja desde abajo.
//   · Ordenador: un panel bajo el botón.
// Dentro, los próximos 12 meses por años, cada uno con cuántos eventos tiene. Los meses sin eventos se ven apagados y no se
// pueden elegir. Tocar el mes elegido otra vez lo quita.

export type MonthOption = { key: string; year: number; month: number; count: number }

type Labels = { button: string; title: string; any: string; one: string; many: string; none: string; close: string; thisMonth: string }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default function MonthPicker({
  months,
  value,
  onChange,
  locale,
  labels,
}: {
  months: MonthOption[]
  value: string | null
  onChange: (key: string | null) => void
  locale: string
  labels: Labels
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const now = new Date()
  const thisKey = `m:${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
  const picked = months.find((m) => m.key === value) || null

  const name = (m: MonthOption, style: "long" | "short") =>
    cap(new Date(m.year, m.month - 1, 15).toLocaleDateString(locale, { month: style }).replace(/\.$/, ""))
  const buttonLabel = picked ? `${name(picked, "long")}${picked.year !== now.getFullYear() ? ` ${picked.year}` : ""}` : labels.button

  const toggle = () => {
    if (open) return setOpen(false)
    const wide = window.matchMedia("(min-width: 640px)").matches
    if (wide && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      setPos({ top: r.bottom + 8, left: Math.max(12, Math.min(r.left, window.innerWidth - 372)) })
    } else {
      setPos(null)
    }
    setOpen(true)
  }

  // Se cierra con Esc, tocando fuera y (el panel del ordenador) al hacer scroll o cambiar el tamaño: se despegaría del botón.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false)
        btnRef.current?.focus()
      }
    }
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (panelRef.current?.contains(t) || btnRef.current?.contains(t)) return
      setOpen(false)
    }
    const onMove = () => {
      if (pos) setOpen(false)
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("pointerdown", onDown)
    window.addEventListener("scroll", onMove, { passive: true })
    window.addEventListener("resize", onMove)
    // Lo primero que se enfoca: el mes elegido o el primero con eventos.
    const first = panelRef.current?.querySelector<HTMLButtonElement>("button[aria-pressed='true'], button[data-month]:not(:disabled)")
    first?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("pointerdown", onDown)
      window.removeEventListener("scroll", onMove)
      window.removeEventListener("resize", onMove)
    }
  }, [open, pos])

  const years = Array.from(new Set(months.map((m) => m.year)))
  const countText = (n: number) => (n === 1 ? labels.one : labels.many).replace("{n}", String(n))

  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p id="month-picker-title" className="font-display text-lg text-ink">
          {labels.title}
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={labels.close}
          className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-ink sm:hidden"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
      {years.map((y) => (
        <div key={y} className="mt-4">
          <p className="mb-2 text-xs font-semibold tabular-nums text-zinc-500">{y}</p>
          <div className="grid grid-cols-3 gap-2">
            {months
              .filter((m) => m.year === y)
              .map((m) => {
                const on = m.key === value
                const empty = m.count === 0 && !on
                return (
                  <button
                    key={m.key}
                    type="button"
                    data-month
                    disabled={empty}
                    aria-pressed={on}
                    onClick={() => {
                      onChange(on ? null : m.key)
                      setOpen(false)
                    }}
                    className={`relative flex h-[66px] flex-col items-start justify-between rounded-2xl border px-3 py-2.5 text-left transition ${
                      on
                        ? "border-white bg-white text-[#0a0910]"
                        : empty
                          ? "cursor-not-allowed border-white/[0.04] text-zinc-600"
                          : "border-white/[0.09] bg-white/[0.04] text-ink hover:border-white/25 hover:bg-white/[0.08]"
                    }`}
                  >
                    <span className="font-display text-[17px] leading-none">{name(m, "short")}</span>
                    <span className={`text-[11px] font-semibold ${on ? "text-[#0a0910]/65" : empty ? "text-zinc-600" : "text-zinc-400"}`}>
                      {m.count > 0 ? countText(m.count) : labels.none}
                    </span>
                    {m.key === thisKey && (
                      <span title={labels.thisMonth} className={`absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full ${on ? "bg-brand" : "bg-brand-soft"}`}>
                        <span className="sr-only">{labels.thisMonth}</span>
                      </span>
                    )}
                  </button>
                )
              })}
          </div>
        </div>
      ))}
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange(null)
            setOpen(false)
          }}
          className="mt-4 h-11 w-full rounded-full border border-white/10 text-sm font-semibold text-zinc-200 transition hover:border-white/25 hover:text-ink"
        >
          {labels.any}
        </button>
      )}
    </>
  )

  return (
    <>
      <button ref={btnRef} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" className={chipClass(!!picked)}>
        <CalendarIcon className="hidden h-4 w-4 sm:block" />
        {buttonLabel}
        <ChevronDownIcon className={`h-3.5 w-3.5 opacity-70 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
      </button>
      {open &&
        createPortal(
          pos ? (
            <div
              ref={panelRef}
              role="dialog"
              aria-labelledby="month-picker-title"
              style={{ top: pos.top, left: pos.left }}
              className="mp-pop fixed z-[1000] w-[360px] rounded-[24px] border border-white/10 bg-[#17141f]/95 p-4 shadow-[0_24px_60px_rgba(0,0,0,0.6)] backdrop-blur-xl"
            >
              {body}
            </div>
          ) : (
            <div className="fixed inset-0 z-[1000]">
              <div aria-hidden="true" className="mp-fade absolute inset-0 bg-black/60" />
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="month-picker-title"
                className="mp-sheet absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-[28px] border-t border-white/10 bg-[#17141f] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3"
              >
                <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
                {body}
              </div>
            </div>
          ),
          document.body,
        )}
    </>
  )
}
