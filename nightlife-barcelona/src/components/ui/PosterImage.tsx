"use client"

import { useState } from "react"
import Image from "./SafeImage"

// Foto que sabe si es un cartel (05/12/2026, «mejorar el diseño visual de eventos»). Los eventos suelen tener carteles en
// vertical, y en una tarjeta apaisada se cortaban por arriba y por abajo (se perdían el nombre y las fechas del cartel).
// Al cargar mira su forma: si es vertical o cuadrada, el cartel se ve entero (contain) sobre la misma imagen ampliada y
// desenfocada de fondo, como hacen las apps de música; si es apaisada, llena el hueco como siempre (cover).
// Las dos capas piden el mismo tamaño de imagen, así que el navegador la descarga una sola vez.
export default function PosterImage({
  src,
  alt,
  sizes,
  priority = false,
  className = "",
}: {
  src: string
  alt: string
  sizes: string
  priority?: boolean
  className?: string
}) {
  const [poster, setPoster] = useState(false)
  return (
    <>
      {poster && (
        <Image src={src} alt="" aria-hidden="true" fill sizes={sizes} className="scale-125 object-cover opacity-60 blur-2xl saturate-150" />
      )}
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        onLoad={(e) => {
          const img = e.currentTarget as HTMLImageElement
          if (img.naturalWidth > 0 && img.naturalHeight >= img.naturalWidth * 0.92) setPoster(true)
        }}
        className={`${poster ? "object-contain drop-shadow-[0_12px_30px_rgba(0,0,0,0.55)]" : "object-cover"} ${className}`}
      />
    </>
  )
}
