"use client"

import { useEffect, useRef, useState } from "react"

// ¿Se ve el pase en pantalla? Mientras se ve, la barra fija del móvil no sale (repetiría sus botones).
export function usePassOnScreen() {
  const ref = useRef<HTMLDivElement | null>(null)
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver !== "function") return setOnScreen(false)
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { rootMargin: "0px 0px -72px 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return { ref, onScreen }
}
