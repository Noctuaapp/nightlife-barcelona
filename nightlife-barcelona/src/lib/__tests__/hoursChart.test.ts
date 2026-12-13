import { describe, expect, it } from "vitest"
import { weekChart } from "../hoursChart"
import type { DayRow } from "../clubHoursEditor"

const off: DayRow = { on: false, start: "", end: "" }
const row = (start: string, end: string): DayRow => ({ on: true, start, end })

describe("weekChart", () => {
  it("pone todas las noches sobre el mismo eje, con la madrugada como día siguiente", () => {
    const c = weekChart([off, off, off, row("21:00", "05:00"), row("21:00", "06:00"), row("21:00", "06:00"), off])
    expect(c.days[0]).toEqual({ kind: "closed" })
    // Eje de 21:00 a 06:00 (9 h): el jueves acaba una hora antes que el viernes.
    expect(c.days[3]).toEqual({ kind: "open", time: "21:00 – 05:00", left: 0, width: 88.9 })
    expect(c.days[4]).toMatchObject({ left: 0, width: 100 })
    expect(c.midnight).toBe(33.3)
  })
  it("una apertura de madrugada (00:30) cae después de medianoche", () => {
    const c = weekChart([off, off, off, off, row("23:00", "05:00"), row("00:30", "06:00"), off])
    const sat = c.days[5]
    expect(sat.kind).toBe("open")
    if (sat.kind === "open") expect(sat.left).toBeGreaterThan(20)
  })
  it("las noches según programación y las cerradas no llevan barra", () => {
    const c = weekChart([{ on: true, start: "", end: "" }, off, off, off, off, off, off])
    expect(c.days[0]).toEqual({ kind: "variable" })
    expect(c.midnight).toBeNull()
  })
})
