"use client"

import Link from "next/link"

// La pulsera de socio del Club Noctua (30/11/2026; rehecha el 05/12/2026, «me gusta la idea pero está mal ejecutada»).
//
// Antes era una tira de color que cruzaba la pantalla torcida, sobre un fondo violeta difuminado. Ahora es una pulsera de
// festival de verdad dentro de una tarjeta: la cinta de tela del color de tu nivel (con el tejido, las costuras y el texto
// impreso que se repite), el cierre de plástico con el búho, y debajo tu nivel en grande y tu número de socio. Al abrir el
// perfil le pasa un brillo una sola vez (nada si el móvil tiene las animaciones reducidas). Al tocarla se abre Logros.

// Texto oscuro sobre cintas claras (Bronce, Plata, Oro, Platino, Diamante) y blanco sobre las oscuras (Zafiro, Élite).
function inkFor(hex: string): string {
  const n = parseInt(hex.replace("#", ""), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return lum > 0.32 ? "#1f1600" : "#ffffff"
}

export default function Wristband({
  color,
  levelName,
  clubLabel,
  memberLabel,
  href,
  ariaLabel,
  onClick,
}: {
  color: string
  levelName: string
  clubLabel: string
  memberLabel: string | null
  href?: string
  ariaLabel: string
  onClick?: () => void
}) {
  const ink = inkFor(color)
  // El nombre del nivel en el color de la pulsera, aclarado para que se lea bien sobre fondo oscuro (Zafiro, Élite).
  const levelInk = `color-mix(in srgb, ${color} 72%, white)`
  const printed = Array.from({ length: 8 }, () => `${clubLabel}  ·  ${levelName}`).join("  ·  ")

  const card = (
    <span className="relative block overflow-hidden rounded-[24px] border border-white/10 bg-surface transition group-hover:border-white/20">
      {/* La cinta */}
      <span
        aria-hidden="true"
        className="relative mt-7 block h-[46px] overflow-hidden"
        style={{
          color: ink,
          background: [
            "repeating-linear-gradient(0deg, rgba(0,0,0,0.10) 0 1px, transparent 1px 3px)",
            "repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 4px)",
            `linear-gradient(180deg, color-mix(in srgb, ${color} 74%, white) 0%, ${color} 42%, color-mix(in srgb, ${color} 76%, black) 100%)`,
          ].join(", "),
          boxShadow: `0 10px 28px -10px color-mix(in srgb, ${color} 55%, transparent)`,
        }}
      >
        {/* Costuras */}
        <span className="absolute inset-x-0 top-[5px] border-t border-dashed" style={{ borderColor: `color-mix(in srgb, ${ink} 30%, transparent)` }} />
        <span className="absolute inset-x-0 bottom-[5px] border-t border-dashed" style={{ borderColor: `color-mix(in srgb, ${ink} 30%, transparent)` }} />
        {/* Texto impreso en la tela */}
        <span className="absolute inset-0 flex items-center whitespace-pre pl-5 text-[12px] font-extrabold tracking-[0.04em] opacity-75">{printed}</span>
        <span className="noc-band-sheen pointer-events-none absolute inset-y-0 left-0 w-[70px]" />
      </span>

      {/* El cierre de plástico, con el búho */}
      <span
        aria-hidden="true"
        className="absolute right-[14%] top-[13px] flex h-[66px] w-[74px] items-center justify-center rounded-[12px] border border-white/15"
        style={{
          background: "repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0 2px, transparent 2px 5px), linear-gradient(180deg, #2a2733, #121019)",
          boxShadow: "0 8px 18px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.12)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/noctua_owl_emblem.png" alt="" width={34} height={34} className="h-[34px] w-[34px] drop-shadow-[0_0_6px_rgba(96,165,250,0.45)]" />
      </span>

      {/* Nivel y número de socio */}
      <span className="flex items-end justify-between gap-4 px-5 pb-5 pt-5">
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-zinc-400">{clubLabel}</span>
          <span className="font-display mt-0.5 block truncate text-[2rem] leading-none" style={{ color: levelInk }}>
            {levelName}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-[13px] font-semibold text-zinc-300">
          {memberLabel && <span className="tabular-nums">{memberLabel}</span>}
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-zinc-300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </span>
      </span>
    </span>
  )

  return (
    <div className="mt-7 px-4">
      <style>{`
        .noc-band-sheen{background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.55),rgba(255,255,255,0));transform:translateX(-160px) skewX(-18deg);animation:noc-sheen 1.6s cubic-bezier(.4,0,.2,1) .5s 1 both}
        @keyframes noc-sheen{to{transform:translateX(min(110vw,900px)) skewX(-18deg)}}
        @media (prefers-reduced-motion:reduce){.noc-band-sheen{animation:none;opacity:0}}
      `}</style>
      {href ? (
        <Link href={href} onClick={onClick} aria-label={ariaLabel} className="group block rounded-[24px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-soft">
          {card}
        </Link>
      ) : (
        <button type="button" onClick={onClick} aria-label={ariaLabel} className="group block w-full rounded-[24px] text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-soft">
          {card}
        </button>
      )}
    </div>
  )
}
