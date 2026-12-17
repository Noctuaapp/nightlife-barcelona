// Noches semanales de un local («Viernes», «Jueves y sábados», «Todos los domingos»…), 17/12/2026.
//
// El día de cada sesión es un texto libre que escribe el local o el admin. Para ordenar «Próximas noches» empezando por esta
// noche (antes salían lunes, martes, miércoles y jueves aunque fuera jueves y el local abriera también viernes y sábado) hace
// falta saber qué día es. Se busca el primer día de la semana que aparece en el texto (castellano, catalán o inglés).
// Devuelve el número de getDay() (0 = domingo … 6 = sábado), o null si no se reconoce ninguno.

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

const DAY_WORDS: [RegExp, number][] = [
  [/\b(lunes|dilluns|monday|lun)\b/, 1],
  [/\b(martes|dimarts|tuesday|mar)\b/, 2],
  [/\b(miercoles|dimecres|wednesday|mie|mier)\b/, 3],
  [/\b(jueves|dijous|thursday|jue)\b/, 4],
  [/\b(viernes|divendres|friday|vie)\b/, 5],
  [/\b(sabados?|dissabtes?|saturdays?|sab)\b/, 6],
  [/\b(domingos?|diumenges?|sundays?|dom)\b/, 0],
]

export function sessionDow(text: string | null | undefined): number | null {
  if (!text) return null
  const t = fold(text)
  let best: { at: number; dow: number } | null = null
  for (const [rx, dow] of DAY_WORDS) {
    const m = rx.exec(t)
    if (m && (best === null || m.index < best.at)) best = { at: m.index, dow }
  }
  return best ? best.dow : null
}

/** Días que faltan desde la noche de hoy (`todayDow`) hasta la próxima de esa sesión: 0 = esta noche … 6. */
export function daysUntil(dow: number, todayDow: number): number {
  return (dow - todayDow + 7) % 7
}
