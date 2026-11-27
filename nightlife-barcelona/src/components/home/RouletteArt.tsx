"use client"

import { useId } from "react"
import { rouletteSvg } from "../../lib/rouletteArt"

// La ruleta de Noctua dibujada (lib/rouletteArt.ts). `icon` = versión simplificada para dentro de un botón.
// Id único por instancia: con varias ruletas en pantalla, los degradados no se pisan.
export default function RouletteArt({ size, icon = false, className = "" }: { size?: number; icon?: boolean; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "")
  return (
    <svg
      viewBox="0 0 240 240"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      // Todo lo que pinta sale de constantes de rouletteArt.ts; no entra texto de usuarios.
      dangerouslySetInnerHTML={{ __html: rouletteSvg({ id: `rl${uid}`, icon }) }}
    />
  )
}
