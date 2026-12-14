import { describe, expect, it } from "vitest"
import { hasStreetNumber, metersBetween, searchableAddress } from "../geocodeAddress"

describe("geocodeAddress (partes sin red)", () => {
  it("añade la ciudad si la dirección no la dice", () => {
    expect(searchableAddress("Carrer de València, 140")).toBe("Carrer de València, 140, Barcelona")
    expect(searchableAddress("Calle Mayor 5", "madrid")).toBe("Calle Mayor 5, Madrid")
    expect(searchableAddress("Rambla 3, Sitges")).toBe("Rambla 3, Sitges")
  })
  it("sabe si hay número de portal", () => {
    expect(hasStreetNumber("Carrer de València, 140")).toBe(true)
    expect(hasStreetNumber("Port Olímpic")).toBe(false)
    expect(hasStreetNumber(null)).toBe(false)
  })
  it("mide la distancia en metros", () => {
    expect(metersBetween({ lat: 41.3851, lng: 2.1734 }, { lat: 41.3851, lng: 2.1734 })).toBe(0)
    const d = metersBetween({ lat: 41.3851, lng: 2.1734 }, { lat: 41.3861, lng: 2.1734 })
    expect(d).toBeGreaterThan(105)
    expect(d).toBeLessThan(118)
  })
})

import { directionsUrl } from "../directions"

describe("directionsUrl", () => {
  it("usa la dirección si tiene número", () => {
    expect(directionsUrl({ address: "Carrer de València, 140", latitude: 41.1, longitude: 2.1 })).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=Carrer%20de%20Val%C3%A8ncia%2C%20140%2C%20Barcelona",
    )
  })
  it("sin número usa el punto; sin punto, nombre y dirección", () => {
    expect(directionsUrl({ address: "Port Olímpic", latitude: 41.38, longitude: 2.19 }, { walking: true })).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=41.38,2.19&travelmode=walking",
    )
    expect(directionsUrl({ address: "Port Olímpic", name: "Shôko" })).toContain("Sh%C3%B4ko%2C%20Port%20Ol%C3%ADmpic")
    expect(directionsUrl({})).toBeNull()
  })
})
