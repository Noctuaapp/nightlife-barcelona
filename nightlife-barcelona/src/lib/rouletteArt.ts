// Dibujo de la ruleta de Noctua (27/11/2026): una ruleta de casino de verdad —aro de madera con filete dorado, pista de la
// bola con sus rombos, 37 casillas en el orden y los colores de una ruleta europea (la verde; las «rojas» en el violeta de la
// marca y las negras en negro noche) sin números ni símbolos («casino limpio», elegido por Jordi el 27/11/2026), separadores
// dorados con sus tachuelas, cono dorado con cuatro radios, el logo de Noctua en el centro y la bola— en un solo SVG.
// Se usa en la tarjeta del «Sorpréndeme» (grande, asomando por el borde) y, simplificada, como icono del botón.
// Todo son constantes de aquí: no entra texto de usuarios (por eso se puede pintar con innerHTML).

const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])
// Logo de Noctua (el búho azul) en el centro de la ruleta grande.
const LOGO = "/noctua_owl_sm.webp"
const C = 120
const f = (n: number) => n.toFixed(2)
const polar = (r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180
  return [C + r * Math.sin(a), C - r * Math.cos(a)]
}
function ring(r0: number, r1: number, a0: number, a1: number): string {
  const [x0, y0] = polar(r1, a0)
  const [x1, y1] = polar(r1, a1)
  const [x2, y2] = polar(r0, a1)
  const [x3, y3] = polar(r0, a0)
  const large = a1 - a0 > 180 ? 1 : 0
  return `M${f(x0)} ${f(y0)}A${r1} ${r1} 0 ${large} 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${r0} ${r0} 0 ${large} 0 ${f(x3)} ${f(y3)}Z`
}

export const VIOLET = "#6d4cf0"
export const BLACK = "#121019"
export const GREEN = "#139a5b"
export const GOLD = "#f4c45a"
export const GOLD_DARK = "#a8741f"

// Degradados de la ruleta (madera, pista, oro, bola, centro y sombra), con ids `${id}-wood`, `${id}-track`, `${id}-cone`,
// `${id}-ball`, `${id}-hub` y `${id}-shade`. También los usa la ruleta animada (SurpriseRoulette).
export function rouletteDefs(id: string): string {
  const g = (n: string) => `${id}-${n}`
  return `<defs>
<radialGradient id="${g("wood")}" cx="50%" cy="45%" r="55%"><stop offset="78%" stop-color="#4a2a17"/><stop offset="92%" stop-color="#2b170c"/><stop offset="100%" stop-color="#160b05"/></radialGradient>
<radialGradient id="${g("track")}" cx="50%" cy="40%" r="60%"><stop offset="70%" stop-color="#2a2633"/><stop offset="100%" stop-color="#121019"/></radialGradient>
<radialGradient id="${g("cone")}" cx="45%" cy="38%" r="62%"><stop offset="0%" stop-color="#fbe2a0"/><stop offset="45%" stop-color="${GOLD}"/><stop offset="100%" stop-color="${GOLD_DARK}"/></radialGradient>
<radialGradient id="${g("ball")}" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#ffffff"/><stop offset="60%" stop-color="#e9e6f2"/><stop offset="100%" stop-color="#9d97ad"/></radialGradient>
<radialGradient id="${g("hub")}" cx="50%" cy="40%" r="60%"><stop offset="0%" stop-color="#1d1a33"/><stop offset="100%" stop-color="#07060d"/></radialGradient>
<radialGradient id="${g("shade")}" cx="50%" cy="50%" r="50%"><stop offset="62%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.45"/></radialGradient>
</defs>`
}

export function rouletteSvg({ id = "rl", icon = false }: { id?: string; icon?: boolean } = {}): string {
  const g = (n: string) => `${id}-${n}`
  const defs = rouletteDefs(id)

  if (icon) {
    // Icono: aro dorado, 12 casillas, cono y bola. Sin números (a 24 px no se leerían).
    const n = 12
    let wedges = ""
    for (let i = 0; i < n; i++) wedges += `<path d="${ring(52, 92, i * 30, (i + 1) * 30)}" fill="${i === 0 ? GREEN : i % 2 ? VIOLET : BLACK}"/>`
    const [bx, by] = polar(72, 15 + 30 * 4)
    return `${defs}<circle cx="120" cy="120" r="116" fill="${GOLD_DARK}"/><circle cx="120" cy="120" r="108" fill="url(#${g("cone")})"/><circle cx="120" cy="120" r="96" fill="${BLACK}"/>${wedges}<circle cx="120" cy="120" r="92" fill="url(#${g("shade")})"/><circle cx="120" cy="120" r="50" fill="url(#${g("cone")})"/><circle cx="120" cy="120" r="14" fill="${GOLD_DARK}"/><circle cx="${f(bx)}" cy="${f(by)}" r="15" fill="url(#${g("ball")})"/>`
  }

  const N = ORDER.length
  const P = 360 / N
  let pockets = ""
  let frets = ""
  let studs = ""
  ORDER.forEach((num, i) => {
    const a0 = i * P - P / 2
    const fill = num === 0 ? GREEN : RED.has(num) ? VIOLET : BLACK
    pockets += `<path d="${ring(70, 96, a0, a0 + P)}" fill="${fill}"/>`
    // Fondo de la casilla, algo más oscuro (donde cae la bola).
    pockets += `<path d="${ring(58, 70, a0, a0 + P)}" fill="${fill}" opacity="0.7"/>`
    const [x0, y0] = polar(58, a0)
    const [x1, y1] = polar(96, a0)
    frets += `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`
    // Tachuela dorada en la punta de cada separador, como en las ruletas de verdad.
    studs += `<circle cx="${f(x1)}" cy="${f(y1)}" r="1.4" fill="${GOLD}"/>`
  })
  // Rombos dorados de la pista (8).
  let diamonds = ""
  for (let k = 0; k < 8; k++) {
    const a = k * 45 + 22.5
    const [x, y] = polar(104, a)
    diamonds += `<path d="M0 -4.5L2.6 0L0 4.5L-2.6 0Z" fill="${GOLD}" transform="translate(${f(x)} ${f(y)}) rotate(${a})"/>`
  }
  // Cuatro radios en el cono dorado (la cruceta de una ruleta real, asomando alrededor del centro).
  let spokes = ""
  for (const a of [0, 90, 180, 270]) {
    const [x0, y0] = polar(47, a)
    const [x1, y1] = polar(56, a)
    spokes += `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`
  }
  // La bola, en la casilla del 32 (la de al lado del 0).
  const [bx, by] = polar(64, P)
  return `${defs}
<circle cx="120" cy="120" r="119" fill="url(#${g("wood")})"/>
<circle cx="120" cy="120" r="112" fill="none" stroke="${GOLD}" stroke-width="2"/>
<circle cx="120" cy="120" r="110" fill="url(#${g("track")})"/>
${diamonds}
<circle cx="120" cy="120" r="97" fill="none" stroke="${GOLD}" stroke-width="1.5"/>
<g>${pockets}</g>
<path d="${frets}" stroke="${GOLD}" stroke-width="1.2"/>
<circle cx="120" cy="120" r="70" fill="none" stroke="${GOLD}" stroke-width="1"/>
<circle cx="120" cy="120" r="96" fill="url(#${g("shade")})"/>
<g>${studs}</g>
<circle cx="120" cy="120" r="57" fill="url(#${g("cone")})" stroke="${GOLD_DARK}" stroke-width="1.5"/>
<path d="${spokes}" stroke="${GOLD_DARK}" stroke-width="1.2" stroke-linecap="round"/>
<circle cx="120" cy="120" r="46" fill="url(#${g("hub")})" stroke="${GOLD_DARK}" stroke-width="2"/>
<circle cx="120" cy="120" r="42" fill="none" stroke="#fbe2a0" stroke-opacity="0.35" stroke-width="1"/>
<image href="${LOGO}" x="88" y="97" width="64" height="46" preserveAspectRatio="xMidYMid meet"/>
<circle cx="${f(bx)}" cy="${f(by)}" r="5.5" fill="url(#${g("ball")})"/>`
}
