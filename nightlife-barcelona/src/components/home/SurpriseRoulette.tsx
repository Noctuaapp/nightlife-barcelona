"use client"

import { useEffect, useId, useRef, useState } from "react"
import { frameAt, planSpin, POCKETS, PITCH, type SpinPlan } from "../../lib/roulette"
import { BLACK, GOLD as ART_GOLD, GOLD_DARK, GREEN, rouletteDefs, VIOLET } from "../../lib/rouletteArt"

// La ruleta del «Sorpréndeme» (10/11/2026; rediseño 27/11/2026, igual que la de la tarjeta, lib/rouletteArt.ts): una rueda
// de casino de verdad —aro de madera, pista con rombos dorados, casillas violeta y negro con una verde, sin números ni símbolos
// («casino limpio») y el logo de Noctua en el centro— con una bola que da vueltas al revés, baja a una casilla y se queda quieta. Debajo van pasando los nombres de los locales posibles y el último es el elegido. La
// matemática está en lib/roulette.ts. Se anima con requestAnimationFrame tocando el dibujo directamente
// (sin volver a pintar React en cada fotograma) y se para sola al terminar o al cerrarse.

const C = 120
const R_OUT = 90
const R_IN = 64
const GOLD = "#fbbf24"

const polar = (r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180
  return [C + r * Math.sin(a), C - r * Math.cos(a)]
}
const f = (n: number) => n.toFixed(2)

function wedge(i: number): string {
  const a0 = i * PITCH
  const a1 = (i + 1) * PITCH
  const [x0, y0] = polar(R_OUT, a0)
  const [x1, y1] = polar(R_OUT, a1)
  const [x2, y2] = polar(R_IN, a1)
  const [x3, y3] = polar(R_IN, a0)
  return `M${f(x0)} ${f(y0)} A${R_OUT} ${R_OUT} 0 0 1 ${f(x1)} ${f(y1)} L${f(x2)} ${f(y2)} A${R_IN} ${R_IN} 0 0 0 ${f(x3)} ${f(y3)} Z`
}
const WEDGES = Array.from({ length: POCKETS }, (_, i) => wedge(i))
const FRETS = Array.from({ length: POCKETS }, (_, i) => {
  const [x0, y0] = polar(R_IN, i * PITCH)
  const [x1, y1] = polar(R_OUT, i * PITCH)
  return `M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)}`
}).join(" ")
// Casillas: la primera verde y el resto alternando violeta y negro, como una ruleta; la que gana se pone dorada.
const pocketFill = (i: number) => (i === 0 ? GREEN : i % 2 ? VIOLET : BLACK)
// Tachuelas doradas en la punta de cada separador y cuatro radios en el cono (como en la ruleta de la tarjeta).
const STUDS_SVG = Array.from({ length: POCKETS }, (_, i) => {
  const [x, y] = polar(R_OUT, i * PITCH)
  return `<circle cx="${f(x)}" cy="${f(y)}" r="1.5" fill="${ART_GOLD}"/>`
}).join("")
const SPOKES = [0, 90, 180, 270]
  .map((a) => {
    const [x0, y0] = polar(47, a)
    const [x1, y1] = polar(61, a)
    return `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`
  })
  .join("")
// Rombos dorados de la pista (8), quietos.
const DIAMONDS_SVG = Array.from({ length: 8 }, (_, k) => {
  const a = k * 45 + 22.5
  const [x, y] = polar(111, a)
  return `<path d="M0 -4L2.3 0L0 4L-2.3 0Z" fill="${ART_GOLD}" transform="translate(${f(x)} ${f(y)}) rotate(${a})"/>`
}).join("")

export default function SurpriseRoulette({ names, durationMs, label }: { names: string[]; durationMs: number; label: string }) {
  const [plan] = useState<SpinPlan>(() => planSpin())
  const gid = `sr${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const wheelRef = useRef<SVGGElement | null>(null)
  const ballRef = useRef<SVGGElement | null>(null)
  const [shown, setShown] = useState(0)
  const [landed, setLanded] = useState(false)

  useEffect(() => {
    const paint = (u: number) => {
      const fr = frameAt(u, plan)
      wheelRef.current?.setAttribute("transform", `rotate(${f(fr.wheel)} ${C} ${C})`)
      const [bx, by] = polar(fr.radius, fr.ball)
      ballRef.current?.setAttribute("transform", `translate(${f(bx)} ${f(by)})`)
      return fr
    }
    paint(0)
    const start = performance.now()
    let raf = 0
    let last = -1
    const step = (now: number) => {
      const u = Math.min(1, (now - start) / durationMs)
      paint(u)
      // Los nombres pasan rápido y frenan con la rueda; el último es el elegido.
      const idx = Math.min(names.length - 1, Math.floor((1 - Math.pow(1 - u, 3)) * names.length))
      if (idx !== last) {
        last = idx
        setShown(idx)
      }
      if (u < 1) raf = requestAnimationFrame(step)
      else {
        setShown(names.length - 1)
        setLanded(true)
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // La tirada es una sola por montaje (el padre cambia la `key` para tirar de nuevo).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex flex-col items-center gap-4" aria-hidden="true">
      <svg viewBox="0 0 240 240" className="w-full max-w-[15rem]" style={{ overflow: "visible" }}>
        <defs dangerouslySetInnerHTML={{ __html: rouletteDefs(gid).replace(/^<defs>|<\/defs>$/g, "") }} />
        {/* Sombra: asienta la rueda sobre el tapete */}
        <circle cx={C} cy={C + 7} r="119" fill="#000" opacity=".35" />
        {/* Aro de madera con filete dorado, y la pista de la bola con sus rombos */}
        <circle cx={C} cy={C} r="119" fill={`url(#${gid}-wood)`} />
        <circle cx={C} cy={C} r="116" fill="none" stroke={ART_GOLD} strokeWidth="1.6" />
        <circle cx={C} cy={C} r="114" fill={`url(#${gid}-track)`} />
        <g dangerouslySetInnerHTML={{ __html: DIAMONDS_SVG }} />
        <circle cx={C} cy={C} r="92" fill="none" stroke={ART_GOLD} strokeWidth="1.4" />

        {/* La rueda */}
        <g ref={wheelRef}>
          {WEDGES.map((d, i) => (
            <path key={i} d={d} fill={landed && i === plan.pocket ? GOLD : pocketFill(i)} />
          ))}
          <circle cx={C} cy={C} r={R_OUT} fill={`url(#${gid}-shade)`} />
          <path d={FRETS} stroke={ART_GOLD} strokeWidth="1.2" fill="none" />
          <circle cx={C} cy={C} r={R_OUT} fill="none" stroke={ART_GOLD} strokeWidth="2" />
          <g dangerouslySetInnerHTML={{ __html: STUDS_SVG }} />
          <circle cx={C} cy={C} r={R_IN} fill={`url(#${gid}-cone)`} stroke={GOLD_DARK} strokeWidth="1.5" />
          <path d={SPOKES} stroke={GOLD_DARK} strokeWidth="1.3" strokeLinecap="round" fill="none" />
        </g>

        {/* Centro (quieto aunque la rueda gire): el búho de Noctua sobre un disco oscuro con filete dorado.
            La imagen es un webp pequeño con fondo transparente (public/noctua_owl_sm.webp). */}
        <circle cx={C} cy={C} r="44" fill={`url(#${gid}-hub)`} stroke={GOLD_DARK} strokeWidth="2" />
        <circle cx={C} cy={C} r="40" fill="none" stroke="#fbe2a0" strokeOpacity=".35" strokeWidth="1" />
        <image href="/noctua_owl_sm.webp" x={C - 30} y={C - 21.6} width="60" height="43.2" preserveAspectRatio="xMidYMid meet" />

        {/* La bola */}
        <g ref={ballRef}>
          <circle cx="1.3" cy="2" r="4.6" fill="#000" opacity=".45" />
          <circle r="4.6" fill={`url(#${gid}-ball)`} stroke="#cfcbe0" strokeWidth="0.6" />
        </g>
      </svg>

      <div className="flex h-12 w-full max-w-[19rem] flex-col items-center justify-center rounded-full border bg-black/35" style={{ borderColor: `${GOLD}66` }}>
        <span className="max-w-full truncate px-5 font-display text-lg text-white">{names[shown] ?? ""}</span>
      </div>
      {/* En el verde del tapete, para que los dibujos no pasen por detrás de las letras */}
      <p className="-mt-2 rounded-full bg-[#0c3a2b] px-3 py-0.5 text-center text-sm font-semibold text-[#f5e6b3]">{label}</p>
    </div>
  )
}
