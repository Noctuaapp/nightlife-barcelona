import { clubHoursStatus, madridClock } from "./clubHours"
import { groupRows, isVariableRow, rowsFromClub } from "./clubHoursEditor"

// Qué pasa esta noche en un club, para el «pase de esta noche» de la ficha (27/11/2026): si está abierto y hasta cuándo, si
// abre esta noche y a qué hora (con cuenta atrás), o si hoy no abre. Usa las mismas piezas que el resto de la web
// (clubHoursStatus, rowsFromClub) para que nunca diga algo distinto que el horario de abajo. Solo se calcula en el navegador:
// depende de la hora.

export type TonightKind = "open" | "opens" | "closedTonight" | "tempClosed" | "variable" | "unknown"
export type Tonight = {
  kind: TonightKind
  /** Hora de cierre (abierto) o de apertura (abre esta noche), «HH:MM». */
  at: string | null
  /** Minutos que faltan para `at`. */
  minutesTo: number | null
  /** Franja de esta noche tal como sale en el horario, «00:00–06:00». */
  range: string | null
}

const toMin = (hm: string) => {
  const m = hm.match(/^(\d{1,2}):(\d{2})$/)
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null
}

/** Minutos desde `now` hasta la próxima vez que el reloj marque `at` (la misma noche: si ya pasó, es mañana). */
export function minutesUntil(at: string, nowMinutes: number): number | null {
  const t = toMin(at)
  if (t === null) return null
  return (t - nowMinutes + 1440) % 1440
}

export function tonightStatus(
  club: { hours?: string | null; open_days?: string[] | null; temporarily_closed?: boolean | null },
  opts: { openNow: boolean | null; opensTonight: boolean },
  clock: { dow: number; minutes: number } = madridClock(),
): Tonight {
  const base: Tonight = { kind: "unknown", at: null, minutesTo: null, range: null }
  if (club.temporarily_closed === true) return { ...base, kind: "tempClosed" }

  // La franja de esta noche (hasta las 06:00 todavía es la de ayer), igual que ClubHoursWeek.
  let range: string | null = null
  // Esta noche es de las que abre «según programación» (28/11/2026): no hay hora fija que dar.
  let variableTonight = false
  try {
    const { rows, legacy } = rowsFromClub(club.hours ?? null, club.open_days ?? null)
    const groups = groupRows(rows)
    const night = ((clock.dow + (clock.minutes < 6 * 60 ? 5 : 6)) % 7 + 7) % 7
    if (!legacy && groups.length > 0 && rows[night]?.on) range = groups.find((g) => g.days.includes(night))?.time ?? null
    if (!legacy && rows[night] && isVariableRow(rows[night])) variableTonight = true
  } catch {
    range = null
  }

  const st = clubHoursStatus(club.hours ?? null, club.open_days ?? null)
  if (opts.openNow === true) {
    const at = st && st.open ? st.at : null
    return { kind: "open", at, minutesTo: at ? minutesUntil(at, clock.minutes) : null, range }
  }
  if (variableTonight) return { ...base, kind: "variable" }
  if (!opts.opensTonight) return { ...base, kind: "closedTonight", range: null }
  if (st && !st.open) return { kind: "opens", at: st.at, minutesTo: minutesUntil(st.at, clock.minutes), range }
  // Las franjas que empiezan a medianoche o de madrugada («00:00–06:00») clubHoursStatus las cuenta como de mañana; la hora
  // de apertura sale entonces de la franja de esta noche.
  const start = range ? range.split(/[–-]/)[0]?.trim() : null
  if (start && toMin(start) !== null) return { kind: "opens", at: start, minutesTo: minutesUntil(start, clock.minutes), range }
  return { ...base, range }
}

/** «2 h 15 min», «40 min», «3 h». */
export function formatDuration(min: number, t: (k: string) => string): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  const tpl = (k: string, fb: string) => {
    const v = t(k)
    return v && v !== k ? v : fb
  }
  if (h === 0) return tpl("tonightPass.durM", "{m} min").replace("{m}", String(Math.max(1, m)))
  if (m === 0) return tpl("tonightPass.durH", "{h} h").replace("{h}", String(h))
  return tpl("tonightPass.durHM", "{h} h {m} min").replace("{h}", String(h)).replace("{m}", String(m))
}
