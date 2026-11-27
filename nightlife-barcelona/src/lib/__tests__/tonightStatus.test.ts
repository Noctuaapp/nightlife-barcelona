import { describe, it, expect, vi, afterEach } from "vitest"
import { formatDuration, minutesUntil, tonightStatus } from "../tonightStatus"

const t = (k: string) => k
// madridClock: dow 0 = domingo. Viernes 20:00 = dow 5, 1200 min.
const fri20 = { dow: 5, minutes: 20 * 60 }
const sat02 = { dow: 6, minutes: 2 * 60 }
const club = { hours: "J/V/S 00:00-06:00", open_days: null }

afterEach(() => vi.useRealTimers())

describe("minutesUntil / formatDuration", () => {
  it("cuenta hasta la próxima vez que llega esa hora", () => {
    expect(minutesUntil("00:00", 20 * 60)).toBe(240)
    expect(minutesUntil("06:00", 2 * 60)).toBe(240)
    expect(minutesUntil("23:30", 23 * 60)).toBe(30)
  })
  it("da formatos cortos", () => {
    expect(formatDuration(135, t)).toBe("2 h 15 min")
    expect(formatDuration(40, t)).toBe("40 min")
    expect(formatDuration(180, t)).toBe("3 h")
  })
})

describe("tonightStatus", () => {
  it("cerrado temporalmente manda sobre todo", () => {
    expect(tonightStatus({ ...club, temporarily_closed: true }, { openNow: false, opensTonight: false }, fri20).kind).toBe("tempClosed")
  })
  it("si hoy no abre, lo dice y no da horas", () => {
    const r = tonightStatus(club, { openNow: false, opensTonight: false }, { dow: 1, minutes: 20 * 60 })
    expect(r).toEqual({ kind: "closedTonight", at: null, minutesTo: null, range: null })
  })
  it("abierto: hasta qué hora y cuánto falta (con el reloj de Madrid simulado)", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-11-28T01:00:00Z")) // sábado 02:00 en Madrid
    const r = tonightStatus(club, { openNow: true, opensTonight: true }, sat02)
    expect(r.kind).toBe("open")
    expect(r.at).toBe("06:00")
    expect(r.minutesTo).toBe(240)
  })
  it("abre esta noche: a qué hora y la cuenta atrás", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-11-27T19:00:00Z")) // viernes 20:00 en Madrid
    const r = tonightStatus(club, { openNow: false, opensTonight: true }, fri20)
    expect(r.kind).toBe("opens")
    expect(r.at).toBe("00:00")
    expect(r.minutesTo).toBe(240)
  })
})
