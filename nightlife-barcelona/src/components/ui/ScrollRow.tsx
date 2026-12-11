"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

// Fila de botones que se desliza de lado (11/12/2026, «los filtros salen cortados»).
//
// Antes las filas de filtros (eventos, esenciales) simplemente se cortaban en el borde: el último botón quedaba a medias
// y no se notaba que había más. Ahora:
//   · El borde por donde hay más contenido se desvanece (máscara, vale para cualquier fondo).
//   · En el ordenador (ratón), una flecha a cada lado que sobra contenido mueve la fila; en el móvil se desliza con el dedo.
//   · Si todo cabe, no hay ni desvanecido ni flechas.

type Props = {
  children: ReactNode
  /** Clases del contenedor de fuera (ancho, márgenes, orden en la rejilla…). */
  className?: string
  /** Clases de la fila que se desliza (separación entre botones, relleno…). */
  innerClassName?: string
  role?: string
  "aria-label"?: string
}

const FADE = 28

export default function ScrollRow({ children, className = "", innerClassName = "", role, "aria-label": ariaLabel }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const left = el.scrollLeft > 2
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
    setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    measure()
    el.addEventListener("scroll", measure, { passive: true })
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null
    ro?.observe(el)
    Array.from(el.children).forEach((c) => ro?.observe(c))
    window.addEventListener("resize", measure)
    return () => {
      el.removeEventListener("scroll", measure)
      ro?.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [measure, children])

  const scrollBy = (dir: -1 | 1) => {
    const el = ref.current
    if (!el) return
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    el.scrollBy({ left: dir * Math.max(160, el.clientWidth * 0.7), behavior: reduce ? "auto" : "smooth" })
  }

  const mask =
    edges.left || edges.right
      ? `linear-gradient(to right, ${edges.left ? "transparent" : "#000"} 0, #000 ${edges.left ? FADE : 0}px, #000 calc(100% - ${edges.right ? FADE : 0}px), ${edges.right ? "transparent" : "#000"} 100%)`
      : undefined

  const arrow =
    "absolute top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-night/95 text-ink shadow-lg transition hover:border-white/40 pointer-fine:flex"

  return (
    <div className={`relative ${className}`}>
      <div
        ref={ref}
        role={role}
        aria-label={ariaLabel}
        className={`scrollbar-none flex overflow-x-auto ${innerClassName}`}
        style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      >
        {children}
      </div>
      {edges.left && (
        <button type="button" onClick={() => scrollBy(-1)} className={`${arrow} left-0`} aria-hidden="true" tabIndex={-1}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
      )}
      {edges.right && (
        <button type="button" onClick={() => scrollBy(1)} className={`${arrow} right-0`} aria-hidden="true" tabIndex={-1}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      )}
    </div>
  )
}
