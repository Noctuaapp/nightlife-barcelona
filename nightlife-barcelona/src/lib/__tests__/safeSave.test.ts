import { describe, expect, it } from "vitest"
import { changedKeys, conflictKeys, conflictLabel, pickKeys } from "../safeSave"

describe("safeSave", () => {
  const base = { name: "Sala X", hours: "23:00-06:00", gallery: ["a.jpg"], phone: null }
  it("solo cuenta como cambiado lo que difiere de la ficha al abrirla", () => {
    expect(changedKeys(base, { ...base, hours: "00:00-06:00" })).toEqual(["hours"])
    expect(changedKeys(base, { ...base, gallery: ["a.jpg"] })).toEqual([])
    expect(changedKeys(base, { ...base, phone: undefined })).toEqual([])
    expect(changedKeys(base, { ...base, gallery: ["a.jpg", "b.jpg"], name: "Sala Y" }).sort()).toEqual(["gallery", "name"])
  })
  it("avisa solo si otro ha cambiado uno de tus mismos campos", () => {
    const current = { ...base, name: "Sala X (nuevo)" }
    expect(conflictKeys(base, current, ["hours"])).toEqual([])
    expect(conflictKeys(base, current, ["hours", "name"])).toEqual(["name"])
  })
  it("manda solo los campos cambiados y los nombra en el aviso", () => {
    expect(pickKeys({ ...base, hours: "x" }, ["hours"])).toEqual({ hours: "x" })
    expect(conflictLabel(["latitude", "longitude", "hours"])).toBe("ubicación, horario")
  })
})
