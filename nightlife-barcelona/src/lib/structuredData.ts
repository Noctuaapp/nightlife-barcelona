// Ayuda compartida por las páginas de evento (/event/[slug] y /club-event/[id]) para que los
// datos estructurados (schema.org Event) que lee Google Search Console sean válidos de verdad.
//
// Dos problemas reales encontrados en octubre 2026:
// 1) "image" se omitía por completo cuando el evento no tenía foto propia — Google exige al
//    menos una imagen para los resultados enriquecidos de evento, así que cualquier evento sin
//    foto quedaba fuera. EVENT_IMAGE_FALLBACK es una foto real y pública (no un data URI, que
//    Google no admite aquí) para que "image" nunca falte.
// 2) "price" se mandaba tal cual escribe el admin en el campo de texto libre ("15€", "Gratis",
//    "10-15€"...) — Google espera solo un número, sin símbolo de moneda (eso va en
//    "priceCurrency" aparte). Un valor como "15€" se marca como campo inválido. parsePriceEUR()
//    extrae un número limpio, trata "gratis"/"free" como 0, y coge el primer número de un rango
//    ("10-15€" → "10"). Si no hay nada aprovechable devuelve null, y entonces es mejor omitir el
//    bloque "offers" entero que mandar uno inválido.
export const EVENT_IMAGE_FALLBACK = "https://www.noctuaapp.com/hero/skyline_barcelona.jpeg"

export function parsePriceEUR(raw: string | null | undefined): string | null {
  if (!raw) return null
  const text = raw.trim().toLowerCase()
  if (!text) return null
  if (/\b(gratis|free|gratuit)\b/.test(text)) return "0"

  const match = text.match(/\d+(?:[.,]\d+)?/)
  if (!match) return null
  return match[0].replace(",", ".")
}

// «priceRange» de los locales (30/10/2026). Es texto libre ("Gratis", "10-15€", "Entrada 15€ con copa..."),
// y Google pide un valor corto (máximo 100 caracteres). Se limpia y recorta; vacío → se omite.
export function cleanPriceRange(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined
  const text = raw.replace(/\s+/g, " ").trim()
  if (!text) return undefined
  return text.length > 100 ? text.slice(0, 99).trimEnd() + "…" : text
}

// JSON-LD seguro para meter dentro de <script> (26/10/2026, revisión de seguridad). JSON.stringify
// no escapa "<", así que un nombre o una descripción con "</script>" (los dueños ya pueden editar
// su ficha) cerraría la etiqueta y permitiría inyectar código en la página. Con < > & escapados
// como \u003c... el JSON sigue siendo idéntico para Google y ya no se puede salir del <script>.
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026")
}

// Fecha y hora de un evento para Google (05/12/2026, al abrir Eventos). Antes se mandaba solo el día («2026-12-11»):
// Google lo acepta, pero sin hora el resultado sale peor y a veces lo toma como de medianoche en otro huso. Ahora:
// «2026-12-11» + «20:00» → «2026-12-11T20:00:00+01:00», con la hora de Madrid (+01:00 en invierno, +02:00 en verano).
// Sin hora válida, solo el día. Sin fecha, undefined.
function madridOffset(day: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", timeZoneName: "shortOffset" }).formatToParts(new Date(`${day}T12:00:00Z`))
    const tz = parts.find((p) => p.type === "timeZoneName")?.value || ""
    const m = tz.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/)
    if (m) return `${m[1]}${m[2].padStart(2, "0")}:${m[3] || "00"}`
  } catch {}
  return "+01:00"
}

function parseClock(time: string | null | undefined): { h: number; m: number } | null {
  const t = (time || "").trim().match(/^(\d{1,2})(?:[:.hH](\d{2}))?/)
  if (!t) return null
  const h = Number(t[1])
  const m = Number(t[2] || "0")
  if (h > 29 || m > 59) return null
  return { h, m }
}

function addDay(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function madridDateTime(date: string | null | undefined, time?: string | null): string | undefined {
  const day = (date || "").slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined
  const clock = parseClock(time)
  if (!clock) return day
  // «25:00» o «03:00 del día siguiente» se escriben a veces como más de 24 h.
  const realDay = clock.h >= 24 ? addDay(day, 1) : day
  const h = clock.h % 24
  return `${realDay}T${String(h).padStart(2, "0")}:${String(clock.m).padStart(2, "0")}:00${madridOffset(realDay)}`
}

// Cuándo acaba: el último día (date_end) con su hora de cierre, o el mismo día; si cierra antes de la hora a la que
// abre (sale de madrugada), es al día siguiente.
export function eventEndDateTime(ev: { date?: string | null; date_end?: string | null; start_time?: string | null; end_time?: string | null }): string | undefined {
  const lastDay = (ev.date_end || "").slice(0, 10) || (ev.date || "").slice(0, 10)
  if (!lastDay) return undefined
  const start = parseClock(ev.start_time)
  const end = parseClock(ev.end_time)
  if (!end) return ev.date_end && ev.date_end !== ev.date ? lastDay : undefined
  const overnight = start && end.h < 24 && end.h * 60 + end.m <= start.h * 60 + start.m
  return madridDateTime(overnight ? addDay(lastDay, 1) : lastDay, ev.end_time)
}

// «description» y «validFrom» (06/12/2026). Search Console avisó de dos campos que faltaban en los eventos: «description»
// (se omitía si el evento no tenía descripción propia) y «validFrom» dentro de «offers» (desde cuándo se puede conseguir
// la entrada). Ahora:
//   · description: la del evento (recortada a 500 caracteres) o, si no tiene, una frase con el nombre, el sitio y la ciudad.
//   · validFrom: no sabemos cuándo salieron a la venta, así que se pone cuándo se publicó el evento en Noctua (created_at),
//     que siempre es anterior a cuando la gente lo puede ver aquí. Sin created_at se omite (no se inventa).
export function eventDescription(ev: { title?: string | null; description?: string | null; club_name?: string | null }): string {
  const own = (ev.description || "").replace(/\s+/g, " ").trim()
  if (own) return own.length > 500 ? own.slice(0, 499).trimEnd() + "…" : own
  const where = ev.club_name ? ` en ${ev.club_name}` : ""
  return `${ev.title || "Evento"}${where}, Barcelona. Fecha, horario, precio de entrada y cómo llegar, en Noctua.`
}

export function offerValidFrom(ev: { created_at?: string | null }): string | undefined {
  const raw = ev.created_at || ""
  if (!raw) return undefined
  const d = new Date(raw)
  return isNaN(d.getTime()) ? undefined : d.toISOString()
}

// ¿Acabó hace más de `days` días? (para no pedir a Google que indexe eventos ya pasados).
export function eventEndedDaysAgo(ev: { date?: string | null; date_end?: string | null }, days: number): boolean {
  const last = (ev.date_end || ev.date || "").slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(last)) return false
  const madridToday = new Date(Date.now() + 3600000).toISOString().slice(0, 10)
  return last < addDay(madridToday, -days)
}
