"use client"

import { useId } from "react"

// Rótulos de la calle de noche para la portada de Esenciales (27/11/2026). Igual que «Volver a casa» usa las señales reales
// del metro, el NitBus y el taxi, aquí cada necesidad lleva el rótulo que se busca con la mirada al salir de un club: la
// cruz verde de LED de la farmacia, la pantalla del cajero con el billete asomando, el neón de la hamburguesería y el
// letrero del súper de 24 horas. Son dibujos (SVG en línea, sin descargar nada) y van ocultos al lector de pantalla.

type SignProps = { className?: string; dim?: boolean }

function useIds(prefix: string) {
  const id = `${prefix}${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  return (n: string) => `${id}-${n}`
}

// Cruz de farmacia de LED: 9×9 puntos, los de la cruz encendidos y el resto apagados, con el halo verde de la calle.
const CROSS: [number, number][] = []
for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if ((c >= 3 && c <= 5) || (r >= 3 && r <= 5)) CROSS.push([r, c])

export function PharmacySign({ className = "", dim = false }: SignProps) {
  const g = useIds("ph")
  const on = dim ? "#2f6b4a" : "#45ff9a"
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" className={className} overflow="visible">
      <defs>
        <radialGradient id={g("halo")} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#22e07a" stopOpacity={dim ? 0.12 : 0.55} />
          <stop offset="100%" stopColor="#22e07a" stopOpacity="0" />
        </radialGradient>
        <filter id={g("bloom")} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
      </defs>
      <circle cx="60" cy="60" r="58" fill={`url(#${g("halo")})`} />
      {/* Marco de la caja del rótulo */}
      <rect x="11" y="11" width="98" height="98" rx="16" fill="#07150e" stroke="#1d3a2a" strokeWidth="2" />
      {/* Brillo difuso de la cruz */}
      {!dim && (
        <path
          d="M47 19h26v28h28v26H73v28H47V73H19V47h28Z"
          fill="#2bff8c"
          opacity=".55"
          filter={`url(#${g("bloom")})`}
        />
      )}
      {CROSS.map(([r, c]) => (
        <circle key={`${r}-${c}`} cx={20 + c * 10} cy={20 + r * 10} r="3.5" fill={on} />
      ))}
      {!dim && CROSS.map(([r, c]) => <circle key={`h${r}-${c}`} cx={19.2 + c * 10} cy={19.2 + r * 10} r="1.2" fill="#eafff2" opacity=".85" />)}
    </svg>
  )
}

// Cajero: el frontal de la máquina con la pantalla encendida, el teclado y un billete saliendo por la ranura.
export function AtmSign({ className = "", dim = false }: SignProps) {
  const g = useIds("atm")
  const glow = dim ? 0.15 : 0.6
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" className={className} overflow="visible">
      <defs>
        <linearGradient id={g("body")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2a3446" />
          <stop offset="100%" stopColor="#151b26" />
        </linearGradient>
        <linearGradient id={g("screen")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={dim ? "#20404a" : "#5ee6ff"} />
          <stop offset="100%" stopColor={dim ? "#142a33" : "#1b7fb8"} />
        </linearGradient>
        <radialGradient id={g("halo")} cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity={glow} />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={g("note")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b8f5d0" />
          <stop offset="100%" stopColor="#6fd39b" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="50" r="56" fill={`url(#${g("halo")})`} />
      <rect x="22" y="8" width="76" height="98" rx="12" fill={`url(#${g("body")})`} stroke="#3b475d" strokeWidth="1.5" />
      {/* Pantalla con el euro */}
      <rect x="31" y="18" width="58" height="38" rx="6" fill={`url(#${g("screen")})`} />
      <rect x="31" y="18" width="58" height="38" rx="6" fill="none" stroke="#bff3ff" strokeOpacity=".35" />
      <text x="60" y="45" textAnchor="middle" fontSize="26" fontWeight="800" fill={dim ? "#6b8d99" : "#ffffff"} fontFamily="inherit">
        €
      </text>
      {/* Teclado */}
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={36 + c * 11} y={63 + r * 7} width="8" height="4.5" rx="1.5" fill="#4a5870" />)
      )}
      <rect x="72" y="63" width="13" height="18.5" rx="2" fill="#1d2532" stroke="#4a5870" />
      <rect x="74.5" y="66" width="8" height="2" rx="1" fill={dim ? "#3a4a5e" : "#5ee6ff"} />
      {/* Ranura y billete */}
      <rect x="34" y="88" width="52" height="5" rx="2.5" fill="#0b0f16" />
      <g transform="translate(40 90)">
        <rect width="40" height="22" rx="2.5" fill={`url(#${g("note")})`} opacity={dim ? 0.45 : 1} />
        <rect x="3" y="3" width="34" height="16" rx="1.5" fill="none" stroke="#2f8a5a" strokeOpacity=".6" />
        <circle cx="20" cy="11" r="5" fill="none" stroke="#2f8a5a" strokeOpacity=".7" strokeWidth="1.5" />
      </g>
    </svg>
  )
}

// Neón de hamburguesería: tubos ámbar con su halo.
export function FoodSign({ className = "", dim = false }: SignProps) {
  const g = useIds("fd")
  const tube = dim ? "#7a5a36" : "#ffc069"
  const halo = dim ? "#7a5a36" : "#ff9f1c"
  const lines = (
    <>
      {/* Pan de arriba */}
      <path d="M24 56c0-20 16-32 36-32s36 12 36 32Z" />
      {/* Semillas */}
      <path d="M46 38l3-2M60 34v-3M74 38l-3-2" />
      {/* Lechuga */}
      <path d="M22 66c6-5 10 5 16 0s10 5 16 0 10 5 16 0 10 5 16 0 6 3 10 0" />
      {/* Carne */}
      <rect x="24" y="74" width="72" height="11" rx="5.5" />
      {/* Pan de abajo */}
      <path d="M26 93h68c0 7-6 11-12 11H38c-6 0-12-4-12-11Z" />
    </>
  )
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" className={className} overflow="visible">
      <defs>
        <filter id={g("glow")} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <radialGradient id={g("halo")} cx="50%" cy="55%" r="55%">
          <stop offset="0%" stopColor={halo} stopOpacity={dim ? 0.1 : 0.4} />
          <stop offset="100%" stopColor={halo} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="64" r="58" fill={`url(#${g("halo")})`} />
      {!dim && (
        <g fill="none" stroke={halo} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity=".75" filter={`url(#${g("glow")})`}>
          {lines}
        </g>
      )}
      <g fill="none" stroke={tube} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
        {lines}
      </g>
      {!dim && (
        <g fill="none" stroke="#fff4dc" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" opacity=".8">
          {lines}
        </g>
      )}
    </svg>
  )
}

// Súper de 24 horas: el carro en neón coral con la compra asomando y la placa blanca «24h» encendida.
export function MarketSign({ className = "", dim = false }: SignProps) {
  const g = useIds("mk")
  const tube = dim ? "#7a4a44" : "#ff8a70"
  const halo = dim ? "#7a4a44" : "#ff5a3c"
  const cart = (
    <>
      <path d="M10 40h12l10 44h52l9-32H28" />
      <path d="M35 66h54" />
      <circle cx="42" cy="98" r="6" />
      <circle cx="78" cy="98" r="6" />
      {/* La compra asomando: una botella, una caja y una barra de pan */}
      <path d="M42 52V36c0-2 1-3 3-4v-6h4v6c2 1 3 2 3 4v16" />
      <path d="M58 52V40h16v12" />
      <path d="M62 44h8" />
      <path d="M78 52l10-20c1-2 4-1 3 1l-8 19" />
    </>
  )
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" className={className} overflow="visible">
      <defs>
        <filter id={g("glow")} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <radialGradient id={g("halo")} cx="50%" cy="60%" r="55%">
          <stop offset="0%" stopColor={halo} stopOpacity={dim ? 0.1 : 0.38} />
          <stop offset="100%" stopColor={halo} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="56" cy="68" r="56" fill={`url(#${g("halo")})`} />
      {!dim && (
        <g fill="none" stroke={halo} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity=".7" filter={`url(#${g("glow")})`}>
          {cart}
        </g>
      )}
      <g fill="none" stroke={tube} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
        {cart}
      </g>
      {!dim && (
        <g fill="none" stroke="#ffe9e2" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" opacity=".8">
          {cart}
        </g>
      )}
      {/* Placa 24h */}
      <g transform="translate(74 4)">
        <rect width="42" height="24" rx="6" fill={dim ? "#2b2730" : "#fff7ef"} style={dim ? undefined : { filter: "drop-shadow(0 0 8px rgba(255,236,220,.75))" }} />
        <text x="21" y="17.5" textAnchor="middle" fontSize="15" fontWeight="800" fill={dim ? "#6d6577" : "#e8372a"} fontFamily="inherit">
          24h
        </text>
      </g>
    </svg>
  )
}

export const NIGHT_SIGNS = {
  Pharmacy: PharmacySign,
  ATM: AtmSign,
  Food: FoodSign,
  Supermarket: MarketSign,
} as const
