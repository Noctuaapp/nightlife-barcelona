"use client"

import Link from "next/link"

// La pulsera de socio del Club Noctua (30/11/2026, perfil nuevo). Es lo primero que se ve en el perfil: una pulsera de tela del
// color de tu nivel, como las de los clubs y los festivales, con el búho del logo en una chapa, el nivel, «Club Noctua» y tu
// número de socio (profiles.member_no, SQL 153). Cruza la pantalla un poco torcida y, al abrir el perfil, le pasa un brillo una
// sola vez (nada si el móvil tiene las animaciones reducidas). Al tocarla se abre la pestaña Logros.

// Texto oscuro sobre pulseras claras (Bronce, Plata, Oro, Platino, Diamante) y blanco sobre las oscuras (Zafiro, Élite).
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
  const band = (
    <span
      className="relative flex h-[66px] items-center gap-4 overflow-hidden px-16 sm:px-24"
      style={{
        color: ink,
        background: `repeating-linear-gradient(90deg, rgba(0,0,0,0.08) 0 2px, transparent 2px 7px), linear-gradient(180deg, color-mix(in srgb, ${color} 70%, white) 0%, ${color} 45%, color-mix(in srgb, ${color} 78%, black) 100%)`,
        boxShadow: `0 14px 40px color-mix(in srgb, ${color} 28%, transparent), inset 0 2px 0 rgba(255,255,255,0.35), inset 0 -3px 0 rgba(0,0,0,0.22)`,
      }}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-night shadow-[inset_0_0_0_2px_rgba(255,255,255,0.12),0_2px_8px_rgba(0,0,0,0.35)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/noctua_owl_emblem.png" alt="" width={40} height={40} className="h-10 w-10" />
      </span>
      <span className="font-display text-xl font-extrabold tracking-tight">{levelName}</span>
      <span className="text-[13px] font-bold opacity-80">{clubLabel}</span>
      {memberLabel && <span className="ml-auto text-[13px] font-bold opacity-80">{memberLabel}</span>}
      <span aria-hidden="true" className={`${memberLabel ? "" : "ml-auto "}h-10 w-[30px] shrink-0 rounded-lg bg-black/15 shadow-[inset_0_0_0_2px_rgba(0,0,0,0.2)]`} />
      <span aria-hidden="true" className="noc-band-sheen pointer-events-none absolute inset-y-0 left-0 w-[70px]" />
    </span>
  )

  return (
    <div className="-mx-10 mt-8 -rotate-[4deg] sm:mx-0 sm:-rotate-[2.5deg]">
      <style>{`
        .noc-band-sheen{background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.6),rgba(255,255,255,0));transform:translateX(-160px) skewX(-18deg);animation:noc-sheen 1.6s cubic-bezier(.4,0,.2,1) .5s 1 both}
        @keyframes noc-sheen{to{transform:translateX(min(110vw,900px)) skewX(-18deg)}}
        @media (prefers-reduced-motion:reduce){.noc-band-sheen{animation:none;opacity:0}}
      `}</style>
      {href ? (
        <Link href={href} onClick={onClick} aria-label={ariaLabel} className="block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-soft">
          {band}
        </Link>
      ) : (
        <button type="button" onClick={onClick} aria-label={ariaLabel} className="block w-full rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-soft">
          {band}
        </button>
      )}
    </div>
  )
}
