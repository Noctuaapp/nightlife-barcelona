import { describe, expect, it } from "vitest"
import { daysUntil, sessionDow } from "../sessionDay"

describe("sessionDow", () => {
  it("reconoce el día en castellano, catalán e inglés, con o sin tilde", () => {
    expect(sessionDow("Viernes")).toBe(5)
    expect(sessionDow("Miércoles")).toBe(3)
    expect(sessionDow("dissabte")).toBe(6)
    expect(sessionDow("Sunday")).toBe(0)
    expect(sessionDow("Sábados")).toBe(6)
  })
  it("con varios días, el primero que aparece", () => {
    expect(sessionDow("Jueves y sábados")).toBe(4)
    expect(sessionDow("Todos los domingos")).toBe(0)
  })
  it("sin día reconocible, null", () => {
    expect(sessionDow("Cada semana")).toBeNull()
    expect(sessionDow("")).toBeNull()
    expect(sessionDow(null)).toBeNull()
    // «Mar» de «Mar Bella» no es un martes si va dentro de otra palabra
    expect(sessionDow("Marbella Night")).toBeNull()
  })
})

describe("daysUntil", () => {
  it("cuenta desde esta noche", () => {
    expect(daysUntil(4, 4)).toBe(0) // jueves, hoy jueves
    expect(daysUntil(5, 4)).toBe(1)
    expect(daysUntil(1, 4)).toBe(4) // lunes, hoy jueves
    expect(daysUntil(0, 6)).toBe(1)
  })
})
