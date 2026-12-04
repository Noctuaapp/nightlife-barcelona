"use client"

import Link from "next/link"
import { Building2 } from "lucide-react"

// Acreditación de local (04/12/2026). «Si un usuario tiene vinculado su local no debería tener pulsera ni ganar XP: debería
// tener algo diferente como dueño de club.» La gente que sale lleva la pulsera del Club Noctua; quien lleva un local, la
// acreditación que se cuelga del cuello en los clubs: una tarjeta con la cinta de Noctua, la foto del local como foto de
// carné, su nombre y «Propietario». Toda ella lleva a «Mi club».

export default function OwnerPass({
  clubName,
  clubImage,
  passLabel,
  roleLabel,
  status,
  statusTone = "dim",
  href = "/mi-club",
  ariaLabel,
}: {
  clubName: string
  clubImage: string | null
  passLabel: string
  roleLabel: string
  status?: string | null
  statusTone?: "dim" | "warn"
  href?: string
  ariaLabel: string
}) {
  return (
    <div className="relative mx-auto mt-2 flex max-w-[420px] flex-col items-center px-4">
      {/* La cinta, que baja del borde de arriba hasta el enganche */}
      <span aria-hidden="true" className="relative z-0 flex h-16 w-11 justify-center overflow-hidden rounded-b-md bg-gradient-to-b from-[#5b3fd6] to-[#7c5cff]">
        <span className="mt-1 whitespace-nowrap text-[10px] font-extrabold tracking-[0.3em] text-white/70 [writing-mode:vertical-rl]">noctua noctua</span>
      </span>
      {/* Enganche */}
      <span aria-hidden="true" className="relative z-10 -mt-1 h-4 w-8 rounded-[5px] bg-gradient-to-b from-zinc-200 to-zinc-400 shadow-[0_2px_4px_rgba(0,0,0,0.4)]" />

      <Link
        href={href}
        aria-label={ariaLabel}
        className="owner-pass relative -mt-1 block w-full -rotate-[2deg] overflow-hidden rounded-[22px] p-5 pt-7 text-white transition hover:-rotate-[1deg] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-soft motion-reduce:transition-none"
        style={{
          background: "radial-gradient(120% 90% at 0% 0%, rgba(255,255,255,0.16) 0%, transparent 55%), linear-gradient(150deg, #7c5cff 0%, #4a33b8 55%, #241a5c 100%)",
          boxShadow: "0 24px 60px -18px rgba(124, 92, 255, 0.55), inset 0 1px 0 rgba(255,255,255,0.25)",
        }}
      >
        {/* Ranura de la cinta */}
        <span aria-hidden="true" className="absolute left-1/2 top-2.5 h-2 w-14 -translate-x-1/2 rounded-full bg-black/45 shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)]" />

        <p className="text-xs font-semibold text-white/75">{passLabel}</p>
        <div className="mt-3 flex items-center gap-4">
          <span className="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl bg-black/30 ring-2 ring-white/25">
            {clubImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={clubImage} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="grid h-full w-full place-items-center text-white/80">
                <Building2 size={28} aria-hidden="true" />
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[22px] leading-[1.1] [overflow-wrap:anywhere]">{clubName}</span>
            <span className="mt-1.5 inline-flex rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#3b2a8a]">{roleLabel}</span>
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/15 pt-3">
          <span className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/noctua_owl_emblem.png" alt="" width={22} height={22} className="h-[22px] w-[22px] rounded-full bg-night" />
            <span className="text-xs font-bold text-white/80">noctua</span>
          </span>
          {status && <span className={`truncate text-xs font-semibold ${statusTone === "warn" ? "text-[#fde68a]" : "text-white/75"}`}>{status}</span>}
        </div>
      </Link>
    </div>
  )
}
