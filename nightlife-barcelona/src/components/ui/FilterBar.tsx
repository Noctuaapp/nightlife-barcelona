"use client"

import type { ReactNode } from "react"
import ScrollRow from "./ScrollRow"
import { SearchIcon, CloseIcon, SlidersIcon } from "./FilterIcons"

// Barra de búsqueda y filtros de Clubs y Eventos (17/12/2026, «los filtros al lado del buscador son un caos»).
//
// Las dos páginas tenían su propia barra: buscadores de distinta forma y tamaño, botones de distinto alto y una sola fila
// larguísima donde se mezclaban fechas, «Cerca», precios, barrios y estilos. Ahora las dos usan estas mismas piezas:
//   · Móvil: arriba el buscador y «Filtros»; debajo, solo los 4-5 atajos más usados.
//   · Ordenador: todo en una línea: buscador, atajos y «Filtros» a la derecha.
//   · El resto (barrios, estilos, precio…) va dentro de «Filtros».

/** Clases de un atajo: blanco relleno si está activo; el «Abierto ahora» de Clubs, en verde. */
export function chipClass(active: boolean, tone: "brand" | "open" = "brand"): string {
  const on = tone === "open" ? "border-open/45 bg-open/15 text-open" : "border-white bg-white text-[#0a0910]"
  const off = "border-white/[0.09] bg-[#1b1825] text-zinc-100 hover:border-white/20 hover:bg-[#24202f]"
  return `flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition active:scale-[0.97] motion-reduce:active:scale-100 disabled:opacity-60 ${active ? on : off}`
}

export function FilterChip({
  active,
  onClick,
  children,
  tone = "brand",
  disabled,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
  tone?: "brand" | "open"
  disabled?: boolean
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} disabled={disabled} className={chipClass(active, tone)}>
      {children}
    </button>
  )
}

/** Separador fino entre grupos de atajos (p. ej. fechas | «Cerca»). */
export function ChipDivider() {
  return <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 self-center bg-white/10" />
}

/** Un apartado del panel «Filtros»: título y sus botones. */
export function FilterGroup({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2.5 text-[13px] font-semibold text-zinc-300">{title}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
      {hint && <p className="mt-2 text-xs text-zinc-500">{hint}</p>}
    </div>
  )
}

export function SearchField({
  value,
  onChange,
  placeholder,
  clearLabel,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  clearLabel: string
}) {
  return (
    <div className="group flex h-12 min-w-0 items-center gap-2.5 rounded-full border border-white/10 bg-[#15131d] pl-4 pr-2 transition focus-within:border-brand-soft/70 focus-within:bg-[#1a1724]">
      <SearchIcon className="h-[18px] w-[18px] shrink-0 text-zinc-400 transition group-focus-within:text-brand-soft" />
      <input
        type="search"
        enterKeyHint="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-full w-full min-w-0 bg-transparent text-base text-ink outline-none placeholder:text-zinc-500 focus-visible:outline-none lg:text-[15px] [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={clearLabel}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-ink"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

export function FiltersButton({ open, count, onClick, label }: { open: boolean; count: number; onClick: () => void; label: string }) {
  const on = open || count > 0
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={`flex h-12 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition active:scale-[0.97] motion-reduce:active:scale-100 ${
        on ? "border-brand-soft/60 bg-brand/20 text-ink" : "border-white/10 bg-[#15131d] text-zinc-100 hover:border-white/25"
      }`}
    >
      <SlidersIcon className="h-4 w-4" />
      {label}
      {count > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-bold tabular-nums text-white">{count}</span>}
    </button>
  )
}

/** Colocación: en el móvil, buscador + «Filtros» arriba y los atajos debajo; en el ordenador, todo en una línea. */
export function FilterBarLayout({
  search,
  filtersButton,
  quick,
  quickLabel,
}: {
  search: ReactNode
  filtersButton: ReactNode
  quick: ReactNode
  quickLabel: string
}) {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 lg:flex-row lg:items-center lg:gap-3">
      <div className="flex items-center gap-2 lg:contents">
        <div className="min-w-0 flex-1 lg:order-1 lg:w-80 lg:flex-none">{search}</div>
        <div className="shrink-0 lg:order-3">{filtersButton}</div>
      </div>
      <ScrollRow role="group" aria-label={quickLabel} className="-mx-4 lg:order-2 lg:mx-0 lg:min-w-0 lg:flex-1" innerClassName="gap-2 px-4 lg:px-0">
        {quick}
      </ScrollRow>
    </div>
  )
}
