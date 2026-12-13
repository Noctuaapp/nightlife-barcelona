import { isVariableRow, rowIsComplete, type DayRow } from "./clubHoursEditor"

// Horario de la semana dibujado (13/12/2026). Una fila por noche y, en cada una, una barra entre la hora de abrir y la de cerrar,
// todas sobre el mismo eje (de la primera apertura a la última hora de cierre), para ver de un vistazo qué noches abre y hasta
// cuándo. Las horas de madrugada cuentan como del día siguiente: «21:00–06:00» va de 21 a 30 en el eje; una apertura a las
// 00:30 (ya de madrugada) va a las 24:30.

export type WeekBar =
  | { kind: "open"; time: string; left: number; width: number }
  | { kind: "variable" }
  | { kind: "closed" }

export type WeekChart = {
  days: WeekBar[]
  /** Dónde cae la medianoche en el eje (0–100), o null si el eje no la cruza. */
  midnight: number | null
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number)
  return h * 60 + m
}

export function weekChart(rows: DayRow[]): WeekChart {
  const spans = rows.map((r) => {
    if (!rowIsComplete(r)) return null
    let s = toMin(r.start)
    let e = toMin(r.end)
    if (s < 12 * 60) s += 1440 // abre ya de madrugada: es la misma noche, más tarde
    while (e <= s) e += 1440
    return { s, e }
  })
  const real = spans.filter((x): x is { s: number; e: number } => !!x)
  const from = real.length ? Math.floor(Math.min(...real.map((x) => x.s)) / 60) * 60 : 0
  const to = real.length ? Math.ceil(Math.max(...real.map((x) => x.e)) / 60) * 60 : 0
  const span = Math.max(60, to - from)
  const pct = (m: number) => Math.round(((m - from) / span) * 1000) / 10
  const days: WeekBar[] = rows.map((r, i) => {
    const x = spans[i]
    if (x) return { kind: "open", time: `${r.start} – ${r.end}`, left: pct(x.s), width: Math.max(4, pct(x.e) - pct(x.s)) }
    if (isVariableRow(r)) return { kind: "variable" }
    return { kind: "closed" }
  })
  const midnight = real.length && from < 1440 && to > 1440 ? pct(1440) : null
  return { days, midnight }
}
