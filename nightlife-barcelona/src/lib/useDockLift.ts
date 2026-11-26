"use client"

import { useEffect, useRef } from "react"

// La barra de acciones fija de una ficha (Entradas, Cómo llegar, favorito, compartir) y la barra de navegación flotante
// (Inicio/Clubs/Eventos/Esenciales) se ponían una ENCIMA de la otra en el móvil. Como la de navegación aparece con cualquier
// toque, al ir a pulsar «Entradas» o «Cómo llegar» salía ella y tapaba el botón (26/11/2026).
//
// Ahora la barra de acciones publica su altura en la variable CSS --dock-lift y la de navegación se coloca justo por encima
// (components/layout/BottomNav.tsx). En ordenador la barra de acciones está oculta (lg:hidden), mide 0 y no cambia nada.
// Al salir de la ficha se vuelve a 0.
export function useDockLift<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const root = document.documentElement
    const update = () => root.style.setProperty("--dock-lift", `${el.offsetHeight}px`)
    update()
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null
    ro?.observe(el)
    window.addEventListener("resize", update)
    return () => {
      ro?.disconnect()
      window.removeEventListener("resize", update)
      root.style.removeProperty("--dock-lift")
    }
  }, [])
  return ref
}
