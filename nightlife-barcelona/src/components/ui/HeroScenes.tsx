// Fondos de las portadas de Clubs, Eventos y Esenciales (27/11/2026). Sustituyen al «bokeh» (círculos de luz
// desenfocados), que parecía el fondo de pantalla de serie de un móvil. Cada sección tiene ahora su escena, dibujada en
// SVG (no se descarga ninguna imagen) y colocada a la derecha, donde no molesta al texto:
//   · Clubs: la pista. Una bola de espejos con sus reflejos, haces de luz que bajan del techo y barren despacio, y el humo
//     de la pista iluminado.
//   · Eventos: el escenario de un festival. El puente de focos, haces que suben desde el escenario en abanico, la línea
//     LED y el confeti. (El público a contraluz se quitó el mismo día: los muñecos no quedaban bien.)
//   · Esenciales: el plano del Eixample (las manzanas con las esquinas cortadas) visto en perspectiva, con la Diagonal, una
//     ruta que se va dibujando y los rótulos de farmacia, cajero y comida encendidos.
// Todo lo aleatorio sale de un generador con semilla fija: el servidor y el navegador dibujan exactamente lo mismo.
// Las animaciones (globals.css, .hs-*) se paran si el móvil pide menos movimiento.

function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const f = (n: number) => n.toFixed(1)

// ---------------------------------------------------------------------------------------------------------------------
// CLUBS · la pista
// ---------------------------------------------------------------------------------------------------------------------
const BALL = { cx: 900, cy: 330, r: 84 }
const FACETS = (() => {
  const rand = rng(91)
  const out: { x: number; y: number; w: number; h: number; o: number }[] = []
  const rows = 11
  for (let r = 0; r < rows; r++) {
    const lat = -Math.PI / 2 + ((r + 0.5) / rows) * Math.PI
    const y = BALL.cy + Math.sin(lat) * BALL.r
    const rowR = Math.cos(lat) * BALL.r
    const cols = Math.max(4, Math.round(rowR / 7))
    const h = (Math.PI * BALL.r) / rows - 1.4
    for (let c = 0; c < cols; c++) {
      const lon = -Math.PI / 2 + ((c + 0.5) / cols) * Math.PI
      const x = BALL.cx + Math.sin(lon) * rowR
      const w = Math.max(1.5, ((Math.PI * rowR) / cols) * Math.cos(lon) - 1.2)
      // Luz desde arriba a la izquierda: más claras las facetas de ese lado, con algún destello suelto.
      const light = 0.25 + 0.5 * Math.max(0, -Math.sin(lon) * 0.6 - Math.sin(lat) * 0.5) + (rand() > 0.9 ? 0.45 : rand() * 0.15)
      out.push({ x: x - w / 2, y: y - h / 2, w, h, o: Math.min(1, light) })
    }
  }
  return out
})()
const SPARKS = (() => {
  const rand = rng(17)
  return Array.from({ length: 34 }, () => ({ x: 380 + rand() * 820, y: 215 + rand() * 260, s: 2 + rand() * 7, o: 0.25 + rand() * 0.6, d: rand() * 4 }))
})()
// Los puntos de luz que la bola proyecta por toda la sala: anillos alrededor de la bola que giran despacio.
const BALL_SPOTS = (() => {
  const rand = rng(53)
  const out: { x: number; y: number; r: number; o: number; c: string }[] = []
  const cols = ["#ffffff", "#f5d0fe", "#c4b5fd", "#a5f3fc"]
  for (let k = 0; k < 90; k++) {
    const ang = rand() * Math.PI * 2
    const dist = 150 + Math.pow(rand(), 0.7) * 620
    out.push({ x: BALL.cx + Math.cos(ang) * dist, y: BALL.cy + Math.sin(ang) * dist * 0.62, r: 1.8 + rand() * 4.2, o: 0.25 + rand() * 0.6, c: cols[Math.floor(rand() * cols.length)] })
  }
  return out
})()
// Láseres en abanico desde un lado del escenario: [ángulo, color]
const LASERS: [number, string][] = [
  [-38, "#4ade80"], [-30, "#22d3ee"], [-22, "#4ade80"], [-14, "#e879f9"], [-6, "#4ade80"], [2, "#22d3ee"], [10, "#4ade80"], [18, "#e879f9"],
]

// Haces: [x del foco en el techo, ángulo de reposo, color, anchura, duración del barrido]
const CLUB_BEAMS: [number, number, string, number, number][] = [
  [560, 18, "#c084fc", 70, 9],
  [740, -8, "#f472b6", 60, 11],
  [1060, 14, "#818cf8", 76, 10],
  [1180, -22, "#e879f9", 64, 12],
]

function ClubsScene() {
  return (
    <svg viewBox="0 0 1200 600" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="hsc-bg" cx="78%" cy="18%" r="75%">
          <stop offset="0%" stopColor="#3b1a78" />
          <stop offset="45%" stopColor="#1a0f3a" />
          <stop offset="100%" stopColor="#0a0910" />
        </radialGradient>
        <radialGradient id="hsc-floor" cx="70%" cy="100%" r="60%">
          <stop offset="0%" stopColor="#be185d" stopOpacity=".55" />
          <stop offset="100%" stopColor="#be185d" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hsc-ball" cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#f5f3ff" />
          <stop offset="55%" stopColor="#8b80b8" />
          <stop offset="100%" stopColor="#2a2340" />
        </radialGradient>
        <radialGradient id="hsc-ballglow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e9d5ff" stopOpacity=".55" />
          <stop offset="100%" stopColor="#e9d5ff" stopOpacity="0" />
        </radialGradient>
        {CLUB_BEAMS.map(([, , c], i) => (
          <linearGradient key={i} id={`hsc-beam${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c} stopOpacity=".9" />
            <stop offset="70%" stopColor={c} stopOpacity=".12" />
            <stop offset="100%" stopColor={c} stopOpacity="0" />
          </linearGradient>
        ))}
        <clipPath id="hsc-ballclip">
          <circle cx={BALL.cx} cy={BALL.cy} r={BALL.r} />
        </clipPath>
        <filter id="hsc-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id="hsc-haze" x="-50%" y="-100%" width="200%" height="300%">
          <feGaussianBlur stdDeviation="40" />
        </filter>
      </defs>
      <rect width="1200" height="600" fill="url(#hsc-bg)" />
      <rect width="1200" height="600" fill="url(#hsc-floor)" />
      {/* Haces del techo, barriendo despacio */}
      <g style={{ mixBlendMode: "screen" }} filter="url(#hsc-soft)">
        {CLUB_BEAMS.map(([x, a, , w, dur], i) => (
          <g key={i} className="hs-sweep" style={{ transformOrigin: `${x}px -10px`, ["--a" as string]: `${a}deg`, animationDuration: `${dur}s`, animationDelay: `${-i * 2.3}s` }}>
            <path d={`M${x - 6} -10L${x + 6} -10L${x + w * 2.6} 640L${x - w * 2.6} 640Z`} fill={`url(#hsc-beam${i})`} opacity=".55" />
          </g>
        ))}
      </g>
      {/* Puntos de luz de la bola por toda la sala, girando */}
      <g className="hs-spin" style={{ transformOrigin: `${BALL.cx}px ${BALL.cy}px` }}>
        {BALL_SPOTS.map((p, i) => (
          <circle key={i} cx={f(p.x)} cy={f(p.y)} r={f(p.r)} fill={p.c} opacity={f(p.o)} />
        ))}
      </g>
      {/* Láseres en abanico */}
      <g className="hs-laser" style={{ transformOrigin: "1230px 470px", mixBlendMode: "screen" }}>
        {LASERS.map(([a, c], i) => {
          const rad = ((180 + a) * Math.PI) / 180
          const x2 = 1230 + Math.cos(rad) * 1300
          const y2 = 470 + Math.sin(rad) * 1300
          return (
            <g key={i}>
              <line x1="1230" y1="470" x2={f(x2)} y2={f(y2)} stroke={c} strokeWidth="6" opacity=".25" filter="url(#hsc-soft)" />
              <line x1="1230" y1="470" x2={f(x2)} y2={f(y2)} stroke={c} strokeWidth="1.4" opacity=".9" />
            </g>
          )
        })}
        <circle cx="1230" cy="470" r="10" fill="#eafff2" filter="url(#hsc-soft)" />
      </g>
      {/* Destellos sueltos */}
      {SPARKS.map((sp, i) => (
        <path
          key={i}
          className="hs-twinkle"
          d={`M${f(sp.x)} ${f(sp.y - sp.s)}L${f(sp.x + sp.s * 0.22)} ${f(sp.y - sp.s * 0.22)}L${f(sp.x + sp.s)} ${f(sp.y)}L${f(sp.x + sp.s * 0.22)} ${f(sp.y + sp.s * 0.22)}L${f(sp.x)} ${f(sp.y + sp.s)}L${f(sp.x - sp.s * 0.22)} ${f(sp.y + sp.s * 0.22)}L${f(sp.x - sp.s)} ${f(sp.y)}L${f(sp.x - sp.s * 0.22)} ${f(sp.y - sp.s * 0.22)}Z`}
          fill="#fdf4ff"
          opacity={sp.o}
          style={{ animationDelay: `${sp.d}s` }}
        />
      ))}
      {/* La bola de espejos */}

      <line x1={BALL.cx} y1="-10" x2={BALL.cx} y2={BALL.cy - BALL.r} stroke="#4c4466" strokeWidth="2" />
      <circle cx={BALL.cx} cy={BALL.cy} r={BALL.r * 2.2} fill="url(#hsc-ballglow)" />
      <circle cx={BALL.cx} cy={BALL.cy} r={BALL.r} fill="url(#hsc-ball)" />
      <g clipPath="url(#hsc-ballclip)">
        {FACETS.map((q, i) => (
          <rect key={i} className={i % 7 === 0 ? "hs-twinkle" : undefined} style={i % 7 === 0 ? { animationDelay: `${(i % 11) * 0.37}s` } : undefined} x={f(q.x)} y={f(q.y)} width={f(q.w)} height={f(q.h)} rx=".8" fill="#fff" opacity={f(q.o * 0.6)} />
        ))}
        <circle cx={BALL.cx - 22} cy={BALL.cy - 24} r="16" fill="#fff" opacity=".35" filter="url(#hsc-soft)" />
      </g>
      {/* Humo de la pista, iluminado por los haces */}
      <ellipse cx="900" cy="600" rx="520" ry="120" fill="#c026d3" opacity=".22" filter="url(#hsc-haze)" />
      <ellipse cx="700" cy="560" rx="360" ry="70" fill="#7c3aed" opacity=".18" filter="url(#hsc-haze)" />
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// EVENTOS · el escenario
// ---------------------------------------------------------------------------------------------------------------------
const STAGE_BEAMS: [number, number, string][] = [
  [620, -34, "#fbbf24"],
  [760, -14, "#fb7185"],
  [880, 6, "#fde68a"],
  [1000, 22, "#f472b6"],
  [1130, 38, "#fb923c"],
]
const CONFETTI = (() => {
  const rand = rng(29)
  const cols = ["#fbbf24", "#fb7185", "#c084fc", "#fde68a", "#fb923c"]
  return Array.from({ length: 46 }, () => ({ x: 420 + rand() * 800, y: 215 + rand() * 230, w: 4 + rand() * 6, h: 8 + rand() * 8, r: rand() * 180, c: cols[Math.floor(rand() * cols.length)], o: 0.35 + rand() * 0.55, d: rand() * 6 }))
})()

// Fuegos artificiales: [x, y, radio, color, retraso]
const FIREWORKS: [number, number, number, string, number][] = [
  [740, 340, 62, "#fbbf24", 0],
  [985, 315, 84, "#fb7185", 1.2],
  [1150, 385, 56, "#c084fc", 2.3],
  [860, 410, 42, "#fde68a", 3.1],
]
function burst(cx: number, cy: number, r: number): string {
  let d = ""
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2
    d += `M${f(cx + Math.cos(a) * r * 0.35)} ${f(cy + Math.sin(a) * r * 0.35)}L${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`
  }
  return d
}

function EventsScene() {
  return (
    <svg viewBox="0 0 1200 600" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="hse-bg" cx="72%" cy="92%" r="80%">
          <stop offset="0%" stopColor="#7c2d12" />
          <stop offset="40%" stopColor="#3b1030" />
          <stop offset="100%" stopColor="#0a0910" />
        </radialGradient>
        <linearGradient id="hse-led" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fb7185" stopOpacity="0" />
          <stop offset="30%" stopColor="#fb7185" />
          <stop offset="65%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity=".2" />
        </linearGradient>
        {STAGE_BEAMS.map(([, , c], i) => (
          <linearGradient key={i} id={`hse-beam${i}`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={c} stopOpacity=".95" />
            <stop offset="75%" stopColor={c} stopOpacity=".1" />
            <stop offset="100%" stopColor={c} stopOpacity="0" />
          </linearGradient>
        ))}
        <filter id="hse-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <radialGradient id="hse-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="45%" stopColor="#fb923c" />
          <stop offset="80%" stopColor="#e11d48" stopOpacity=".55" />
          <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
        </radialGradient>
        <filter id="hse-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="22" />
        </filter>
        <filter id="hse-haze" x="-50%" y="-100%" width="200%" height="300%">
          <feGaussianBlur stdDeviation="40" />
        </filter>
        <filter id="hse-glow" x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>
      <rect width="1200" height="600" fill="url(#hse-bg)" />
      {/* El sol del festival, detrás del escenario */}
      <circle cx="900" cy="470" r="260" fill="url(#hse-sun)" opacity=".5" filter="url(#hse-blur)" />
      {/* Fuegos artificiales */}
      {FIREWORKS.map(([x, y, r, c, d], i) => (
        <g key={i} className="hs-burst" style={{ animationDelay: `${d}s` }}>
          <path d={burst(x, y, r)} stroke={c} strokeWidth="5" strokeLinecap="round" opacity=".35" filter="url(#hse-soft)" />
          <path d={burst(x, y, r)} stroke={c} strokeWidth="2" strokeLinecap="round" />
          <circle cx={x} cy={y} r="4" fill="#fff7e6" />
        </g>
      ))}
      {/* Estructura del escenario: dos torres y el puente de focos, en celosía */}
      <g stroke="#6b4256" strokeWidth="2" fill="none" opacity=".8">
        <path d="M570 236H1240M570 262H1240" />
        <path d={Array.from({ length: 26 }, (_, k) => `M${570 + k * 26} 262L${596 + k * 26} 236`).join("")} />
      </g>
      {/* Focos colgados del puente */}
      {[660, 760, 860, 960, 1060, 1160].map((x) => (
        <g key={x}>
          <rect x={x - 9} y="264" width="18" height="16" rx="3" fill="#2a1a24" />
          <circle cx={x} cy="282" r="5" fill="#ffe7b3" opacity=".9" />
        </g>
      ))}
      {/* Haces en abanico desde el escenario */}
      <g style={{ mixBlendMode: "screen" }} filter="url(#hse-soft)">
        {STAGE_BEAMS.map(([x, a], i) => (
          <g key={i} className="hs-sweep" style={{ transformOrigin: `${x}px 470px`, ["--a" as string]: `${a}deg`, animationDuration: `${8 + i * 1.3}s`, animationDelay: `${-i * 1.7}s` }}>
            <path d={`M${x - 5} 470L${x + 5} 470L${x + 120} -40L${x - 120} -40Z`} fill={`url(#hse-beam${i})`} opacity=".5" />
          </g>
        ))}
      </g>
      {/* Focos del escenario */}
      {STAGE_BEAMS.map(([x], i) => (
        <circle key={i} cx={x} cy="470" r="7" fill="#fff7e6" />
      ))}
      <rect x="520" y="472" width="760" height="10" fill="url(#hse-led)" filter="url(#hse-glow)" />
      <rect x="520" y="474" width="760" height="4" fill="url(#hse-led)" />
      {/* Confeti */}
      {CONFETTI.map((c, i) => (
        <rect key={i} className="hs-fall" x={f(c.x)} y={f(c.y)} width={f(c.w)} height={f(c.h)} rx="1.2" fill={c.c} opacity={f(c.o)} transform={`rotate(${f(c.r)} ${f(c.x)} ${f(c.y)})`} style={{ animationDelay: `${-c.d}s` }} />
      ))}
      {/* Humo del escenario */}
      <ellipse cx="900" cy="560" rx="520" ry="90" fill="#fb923c" opacity=".2" filter="url(#hse-haze)" />
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// ESENCIALES · el plano del Eixample
// ---------------------------------------------------------------------------------------------------------------------
// Manzanas de 10×7 con las esquinas cortadas (el «xamfrà»), en una rejilla girada 45°, como el Eixample de verdad.
const BLOCK = 84
const STREET = 15
const CHAMFER = 13
function blockPath(x: number, y: number): string {
  const s = BLOCK
  const c = CHAMFER
  return `M${x + c} ${y}H${x + s - c}L${x + s} ${y + c}V${y + s - c}L${x + s - c} ${y + s}H${x + c}L${x} ${y + s - c}V${y + c}Z`
}
const BLOCKS = (() => {
  let d = ""
  for (let r = -6; r < 12; r++) for (let c = -6; c < 14; c++) d += blockPath(c * (BLOCK + STREET), r * (BLOCK + STREET))
  return d
})()
// Sitios encendidos en el plano: [columna, fila, color, tipo]
const MAP_PINS: [number, number, string, "cross" | "euro" | "food"][] = [
  [7, 5, "#22e07a", "cross"],
  [8, 7, "#38bdf8", "euro"],
  [6, 7, "#ff9f1c", "food"],
]
const pinAt = (c: number, r: number): [number, number] => [c * (BLOCK + STREET) - STREET / 2, r * (BLOCK + STREET) - STREET / 2]

function PinGlyph({ kind }: { kind: "cross" | "euro" | "food" }) {
  if (kind === "cross") return <path d="M-4 -11h8v7h7v8h-7v7h-8v-7h-7v-8h7Z" fill="#fff" />
  if (kind === "euro")
    return (
      <text x="0" y="6" textAnchor="middle" fontSize="18" fontWeight="800" fill="#fff" fontFamily="inherit">
        €
      </text>
    )
  return <path d="M-6 -10v8a3 3 0 0 0 6 0v-8M-3 -10v20M5 -10c-3 2-3 9 0 11v9" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
}

function EssentialsScene() {
  const [ax, ay] = pinAt(6, 7)
  const [bx, by] = pinAt(7, 5)
  // Ruta por las calles: de la comida a la farmacia, en escalera.
  const route = `M${ax} ${ay}H${ax + BLOCK + STREET}V${ay - 2 * (BLOCK + STREET)}H${bx}V${by}`
  return (
    // El plano se funde por los bordes (máscara), para que nunca se vea dónde acaba en pantallas anchas.
    <div className="hs-map-fade absolute inset-0 overflow-hidden">
      <div className="hs-map absolute" style={{ right: "-14%", top: "-45%", width: "96%", height: "190%" }}>
        <svg viewBox="0 0 1100 900" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden="true" focusable="false">
          <defs>
            <radialGradient id="hsm-glow" cx="62%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#0e7490" stopOpacity=".55" />
              <stop offset="100%" stopColor="#0e7490" stopOpacity="0" />
            </radialGradient>
            <filter id="hsm-soft" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="8" />
            </filter>
          </defs>
          <rect x="-200" y="-200" width="1500" height="1300" fill="#071016" />
          <rect x="-200" y="-200" width="1500" height="1300" fill="url(#hsm-glow)" />
          <g transform="rotate(-45 550 450)">
            {/* Calles: el fondo entre manzanas brilla un poco */}
            <path d={BLOCKS} fill="#0f1c24" stroke="#2dd4bf" strokeOpacity=".22" strokeWidth="1.2" />
            {/* La Diagonal */}
            <path d="M-300 1100L1500 -200" stroke="#5eead4" strokeOpacity=".22" strokeWidth="26" />
            <path d="M-300 1100L1500 -200" stroke="#99f6e4" strokeOpacity=".5" strokeWidth="2" />
            {/* Ruta */}
            <path d={route} fill="none" stroke="#5eead4" strokeWidth="9" strokeOpacity=".35" filter="url(#hsm-soft)" />
            <path className="hs-route" d={route} fill="none" stroke="#a5f3fc" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 12" />
            {MAP_PINS.map(([c, r, col, kind], i) => {
              const [x, y] = pinAt(c, r)
              return (
                <g key={i} transform={`translate(${x} ${y}) rotate(45)`}>
                  <circle r="30" fill={col} opacity=".35" filter="url(#hsm-soft)" />
                  <circle className="hs-ping" r="22" fill="none" stroke={col} strokeWidth="2" style={{ animationDelay: `${i * 0.8}s` }} />
                  <circle r="19" fill={col} />
                  <PinGlyph kind={kind} />
                </g>
              )
            })}
          </g>
        </svg>
      </div>
    </div>
  )
}

export default function HeroScene({ section }: { section: "clubs" | "events" | "essentials" }) {
  if (section === "clubs") return <ClubsScene />
  if (section === "events") return <EventsScene />
  return <EssentialsScene />
}
