// Imagen para compartir en stories (04/12/2026): «Mi diciembre de noche en Barcelona» con tu pulsera del Club Noctua
// cruzando la imagen, tus noches, tus locales y dónde más has ido. 1080 × 1920 (lo que piden las stories de Instagram,
// WhatsApp y TikTok). Se dibuja en el navegador con un <canvas>: no se sube a ningún sitio.

export type StoryLine = { big?: string; text: string; strong?: string }

export type StoryImageInput = {
  title: string
  username: string
  levelName: string
  levelColor: string
  clubLabel: string
  memberLabel: string | null
  lines: StoryLine[]
  footer: string
  site: string
  emblemSrc?: string
}

const W = 1080
const H = 1920

function inkFor(hex: string): string {
  const n = parseInt(hex.replace("#", ""), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? "#1f1600" : "#ffffff"
}

function mix(hex: string, other: [number, number, number], amount: number): string {
  const n = parseInt(hex.replace("#", ""), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * (1 - amount) + other[i] * amount))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.replace("#", ""), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

// Las fuentes de la web (next/font les pone un nombre propio): se leen de las variables CSS de la página.
function fontFamilies(): { display: string; body: string } {
  const css = getComputedStyle(document.body)
  const display = css.getPropertyValue("--font-display").trim() || "system-ui"
  const body = css.getPropertyValue("--font-sans").trim() || "system-ui"
  return { display: `${display}, system-ui, sans-serif`, body: `${body}, system-ui, sans-serif` }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

// Escribe un texto y, si no cabe en `max`, baja el tamaño hasta que quepa.
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, max: number, min = 40): number {
  let s = size
  ctx.font = `${weight} ${s}px ${family}`
  while (ctx.measureText(text).width > max && s > min) {
    s -= 4
    ctx.font = `${weight} ${s}px ${family}`
  }
  return s
}

export async function drawStoryImage(input: StoryImageInput): Promise<Blob | null> {
  const { display, body } = fontFamilies()
  try {
    await Promise.all([document.fonts.load(`800 100px ${display}`), document.fonts.load(`600 40px ${body}`), document.fonts.load(`800 40px ${body}`)])
  } catch {}
  const emblem = await loadImage(input.emblemSrc || "/noctua_owl_emblem.png")

  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")
  if (!ctx) return null

  // Fondo: noche violeta, más clara arriba, con la luz del color de tu nivel donde cruza la pulsera.
  ctx.fillStyle = "#0a0910"
  ctx.fillRect(0, 0, W, H)
  let g = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * 0.75)
  g.addColorStop(0, "#2a1f55")
  g.addColorStop(1, "rgba(10, 9, 16, 0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  g = ctx.createRadialGradient(W / 2, 870, 0, W / 2, 870, 700)
  g.addColorStop(0, rgba(input.levelColor, 0.28))
  g.addColorStop(1, rgba(input.levelColor, 0))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  const left = 84
  ctx.textBaseline = "alphabetic"

  // Marca
  ctx.fillStyle = "#f4f3f7"
  ctx.font = `800 52px ${display}`
  ctx.fillText("noctua", left, 168)

  // Título y usuario
  ctx.fillStyle = "#c4b5ff"
  fitFont(ctx, input.title, 600, 46, body, W - left * 2, 30)
  ctx.fillText(input.title, left, 330)
  ctx.fillStyle = "#f4f3f7"
  const userSize = fitFont(ctx, input.username, 800, 104, display, W - left * 2, 48)
  ctx.fillText(input.username, left, 330 + 30 + userSize)

  // La pulsera, cruzando la imagen
  const bandH = 234
  ctx.save()
  ctx.translate(W / 2, 880)
  ctx.rotate((-8 * Math.PI) / 180)
  ctx.shadowColor = rgba(input.levelColor, 0.35)
  ctx.shadowBlur = 90
  ctx.shadowOffsetY = 40
  g = ctx.createLinearGradient(0, -bandH / 2, 0, bandH / 2)
  g.addColorStop(0, mix(input.levelColor, [255, 255, 255], 0.3))
  g.addColorStop(0.45, input.levelColor)
  g.addColorStop(1, mix(input.levelColor, [0, 0, 0], 0.18))
  ctx.fillStyle = g
  ctx.fillRect(-W, -bandH / 2, W * 2, bandH)
  ctx.shadowColor = "transparent"
  // Hilo tejido
  ctx.fillStyle = "rgba(0, 0, 0, 0.07)"
  for (let x = -W; x < W; x += 21) ctx.fillRect(x, -bandH / 2, 6, bandH)
  // Brillo arriba y sombra abajo
  ctx.fillStyle = "rgba(255, 255, 255, 0.35)"
  ctx.fillRect(-W, -bandH / 2, W * 2, 6)
  ctx.fillStyle = "rgba(0, 0, 0, 0.22)"
  ctx.fillRect(-W, bandH / 2 - 9, W * 2, 9)

  const ink = inkFor(input.levelColor)
  // Chapa con el búho
  const ex = -400
  ctx.fillStyle = "#0a0910"
  ctx.beginPath()
  ctx.arc(ex, 0, 87, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)"
  ctx.lineWidth = 6
  ctx.stroke()
  if (emblem) ctx.drawImage(emblem, ex - 72, -72, 144, 144)

  ctx.fillStyle = ink
  ctx.textBaseline = "middle"
  const levelX = ex + 87 + 42
  fitFont(ctx, input.levelName, 800, 84, display, 330, 48)
  ctx.fillText(input.levelName, levelX, 6)
  const levelW = ctx.measureText(input.levelName).width
  ctx.globalAlpha = 0.82
  ctx.font = `800 40px ${body}`
  const right = 470
  const memberW = input.memberLabel ? ctx.measureText(input.memberLabel).width : 0
  if (input.memberLabel) {
    ctx.textAlign = "right"
    ctx.fillText(input.memberLabel, right, 6)
    ctx.textAlign = "left"
  }
  // «Club Noctua» entre el nivel y el número de socio, solo si cabe.
  const clubX = levelX + levelW + 36
  if (clubX + ctx.measureText(input.clubLabel).width + 30 <= right - memberW) ctx.fillText(input.clubLabel, clubX, 6)
  ctx.globalAlpha = 1
  ctx.restore()

  // Tus cifras
  ctx.textBaseline = "alphabetic"
  let y = 1240
  for (const line of input.lines) {
    let x = left
    if (line.big) {
      ctx.fillStyle = "#f4f3f7"
      ctx.font = `800 84px ${display}`
      ctx.fillText(line.big, x, y)
      x += ctx.measureText(line.big).width + 22
    }
    ctx.fillStyle = "#dcdae4"
    ctx.font = `600 52px ${body}`
    ctx.fillText(line.text, x, y)
    if (line.strong) {
      x += ctx.measureText(line.text).width + 14
      ctx.fillStyle = "#f4f3f7"
      fitFont(ctx, line.strong, 800, 52, body, W - left - x, 34)
      ctx.fillText(line.strong, x, y)
    }
    y += line.big ? 132 : 112
  }

  // Pie
  ctx.font = `600 40px ${body}`
  ctx.fillStyle = "#a19fad"
  ctx.fillText(input.footer, left, H - 96)
  const fw = ctx.measureText(input.footer + " ").width
  ctx.fillStyle = "#f4f3f7"
  ctx.font = `800 40px ${body}`
  if (left + fw + ctx.measureText(input.site).width <= W - left) ctx.fillText(input.site, left + fw, H - 96)
  else ctx.fillText(input.site, left, H - 40)

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"))
}

// Comparte la imagen (en el móvil abre el menú de compartir: Instagram, WhatsApp…). Si el navegador no sabe compartir
// archivos, la descarga. Devuelve qué ha hecho.
export async function shareStoryImage(blob: Blob, fileName: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], fileName, { type: "image/png" })
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] })
      return "shared"
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled"
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return "downloaded"
}
