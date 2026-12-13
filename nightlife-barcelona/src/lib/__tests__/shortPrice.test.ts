import { describe, expect, it } from "vitest"
import { shortPrice } from "../clubDisplay"

describe("shortPrice", () => {
  it("deja los precios cortos como están", () => {
    expect(shortPrice("15€ con copa")).toBe("15€ con copa")
    expect(shortPrice("Gratis")).toBe("Gratis")
  })
  it("corta los textos largos por el paréntesis y luego por el primer tramo", () => {
    expect(shortPrice("30€ online / 50€ en puerta (incluye 2 consumiciones estándar). VIP desde 200€ (botella básica y refrescos)")).toBe("30€ online")
    expect(shortPrice("20€ con copa (antes de la 1:00)")).toBe("20€ con copa")
    expect(shortPrice("30€ online / 50€ en puerta (incluye 2 consumiciones)", 30)).toBe("30€ online / 50€ en puerta")
  })
  it("nunca pasa del máximo", () => {
    const s = shortPrice("Entrada general con consumición incluida para toda la noche", 22)
    expect(s.length).toBeLessThanOrEqual(22)
    expect(s.endsWith("…")).toBe(true)
  })
  it("vacío si no hay precio", () => {
    expect(shortPrice(null)).toBe("")
    expect(shortPrice("   ")).toBe("")
  })
})
