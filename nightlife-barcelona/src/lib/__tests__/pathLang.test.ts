import { describe, it, expect } from "vitest"
import { langFromPath } from "../pathLang"

describe("langFromPath (07/12/2026)", () => {
  it("las páginas internacionales llevan su idioma", () => {
    expect(langFromPath("/en")).toBe("en")
    expect(langFromPath("/de/clubs")).toBe("de")
    expect(langFromPath("/fr/guides/x")).toBe("fr")
    expect(langFromPath("/it/")).toBe("it")
  })

  it("el resto sigue el idioma elegido", () => {
    expect(langFromPath("/")).toBeNull()
    expect(langFromPath("/clubs")).toBeNull()
    expect(langFromPath("/events")).toBeNull()
    expect(langFromPath("/english")).toBeNull()
    expect(langFromPath(null)).toBeNull()
  })
})
