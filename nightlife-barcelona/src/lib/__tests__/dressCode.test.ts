import { describe, it, expect } from "vitest"
import { DRESS_CODES, dressCodeHint, dressCodeLabel, dressCodeOf } from "../dressCode"

describe("dressCodeOf", () => {
  it("lee la columna real de clubs (dress_code)", () => {
    expect(dressCodeOf({ dress_code: "Casual elegant" })).toBe("Casual elegant")
  })

  it("acepta también dresscode (club_sessions) y prefiere dress_code", () => {
    expect(dressCodeOf({ dresscode: "Elegant" })).toBe("Elegant")
    expect(dressCodeOf({ dress_code: "Casual", dresscode: "Elegant" })).toBe("Casual")
  })

  it("quita espacios y trata vacío, null y valores raros como sin dato", () => {
    expect(dressCodeOf({ dress_code: "  Smart-casual " })).toBe("Smart-casual")
    expect(dressCodeOf({ dress_code: "", dresscode: "Casual" })).toBe("Casual")
    for (const v of [{ dress_code: null }, { dress_code: "   " }, { dress_code: 3 }, {}, null, undefined]) {
      expect(dressCodeOf(v as never)).toBe("")
    }
  })
})

describe("DRESS_CODES y dressCodeLabel", () => {
  it("la lista única de vestimentas coincide con lo que guarda la base de datos", () => {
    expect([...DRESS_CODES]).toEqual(["Casual", "Smart casual", "Elegante", "Dark casual"])
  })

  it("enseña un nombre claro en el idioma de la página (dress.*), con el español de reserva", () => {
    const en = (key: string) => ({ "dress.elegant": "Dressy", "dress.dark": "Dark clothes", "dress.darkHint": "Black or dark clothes" } as Record<string, string>)[key] ?? key
    expect(dressCodeLabel("Elegante", en)).toBe("Dressy")
    expect(dressCodeLabel("Dark casual", en)).toBe("Dark clothes")
    expect(dressCodeHint("Dark casual", en)).toBe("Black or dark clothes")
    // Sin traducción (t devuelve la clave): el texto en español.
    expect(dressCodeLabel("Smart casual", en)).toBe("Arreglado")
    expect(dressCodeHint("Casual", en)).toBe("Vaqueros y zapatillas, sin problema")
  })

  it("un valor antiguo fuera de la lista se enseña tal cual y sin frase", () => {
    const t = (key: string) => key
    expect(dressCodeLabel("Smart-casual", t)).toBe("Smart-casual")
    expect(dressCodeHint("Smart-casual", t)).toBe("")
  })
})
