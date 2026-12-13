import { describe, expect, it } from "vitest"
import { cleanPriceList, parsePriceList, priceLabel } from "../priceList"

describe("precios «desde»", () => {
  it("guarda la marca solo si está puesta", () => {
    expect(cleanPriceList([{ cat: "drinks", name: "Cerveza", price: " 6 ", from: true }])).toEqual([{ cat: "drinks", name: "Cerveza", price: "6", from: true }])
    expect(cleanPriceList([{ cat: "drinks", name: "Copa", price: "10" }])).toEqual([{ cat: "drinks", name: "Copa", price: "10" }])
  })
  it("convierte «desde 8» escrito a mano en el número con la marca", () => {
    expect(parsePriceList([{ cat: "drinks", name: "Copa", price: "desde 8 €" }])).toEqual([{ cat: "drinks", name: "Copa", price: "8 €", from: true }])
    expect(cleanPriceList([{ cat: "drinks", name: "Copa", price: "Desde 8" }])).toEqual([{ cat: "drinks", name: "Copa", price: "8", from: true }])
  })
  it("no toca textos que no son «desde» + número", () => {
    expect(parsePriceList([{ cat: "drinks", name: "Chupito", price: "2x5" }])[0]).toEqual({ cat: "drinks", name: "Chupito", price: "2x5" })
  })
  it("la ficha lo enseña con la plantilla del idioma", () => {
    expect(priceLabel({ price: "8", from: true }, "desde {price}")).toBe("desde 8 €")
    expect(priceLabel({ price: "8,5", from: true }, "from {price}", "en-GB")).toBe("from 8.50 €")
    expect(priceLabel({ price: "10" }, "desde {price}")).toBe("10 €")
  })
})
