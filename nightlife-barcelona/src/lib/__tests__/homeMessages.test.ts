import { describe, it, expect } from "vitest"
import { ANNOUNCEMENTS, TIPS, activeMessages, isInWindow, madridWeekday, shuffled, type HomeMessage } from "../homeMessages"

const NOON = new Date("2026-12-10T12:00:00Z")
const promo = (o: Partial<HomeMessage> = {}): HomeMessage => ({ id: "p", kind: "promo", text: { literal: "x" }, sponsor: "Marca", ...o })

describe("isInWindow", () => {
  it("sin fechas, siempre", () => expect(isInWindow({}, NOON)).toBe(true))
  it("respeta inicio y fin (ambos días incluidos)", () => {
    expect(isInWindow({ startsAt: "2026-12-10" }, NOON)).toBe(true)
    expect(isInWindow({ startsAt: "2026-12-11" }, NOON)).toBe(false)
    expect(isInWindow({ endsAt: "2026-12-10" }, NOON)).toBe(true)
    expect(isInWindow({ endsAt: "2026-12-09" }, NOON)).toBe(false)
  })
  it("usa el día de Madrid, no el de UTC", () => {
    // 23:30 UTC del 10/12 ya es 11/12 en Madrid (invierno, UTC+1)
    expect(isInWindow({ startsAt: "2026-12-11" }, new Date("2026-12-10T23:30:00Z"))).toBe(true)
  })
})

describe("activeMessages", () => {
  it("los anuncios van antes que los consejos", () => {
    const list = activeMessages(NOON, { clubNoctua: true, announcements: [promo({ id: "a" })] })
    expect(list[0].id).toBe("a")
    expect(list.slice(1).every((m) => m.kind === "tip")).toBe(true)
  })
  it("un anuncio fuera de fechas no sale", () => {
    const list = activeMessages(NOON, { clubNoctua: true, announcements: [promo({ endsAt: "2026-12-01" })] })
    expect(list.some((m) => m.kind === "promo")).toBe(false)
  })
  it("los consejos de niveles y XP no salen si Club Noctua está apagado", () => {
    const off = activeMessages(NOON, { clubNoctua: false })
    const on = activeMessages(NOON, { clubNoctua: true })
    expect(on.length).toBeGreaterThan(off.length)
    expect(off.some((m) => m.needsClubNoctua)).toBe(false)
  })
  it("con la lista real no sale ningún anuncio (está vacía a propósito)", () => {
    expect(ANNOUNCEMENTS).toHaveLength(0)
    expect(activeMessages(NOON, { clubNoctua: true }).every((m) => m.kind === "tip")).toBe(true)
  })
  it("los ids no se repiten y cada consejo apunta a una clave de traducción", () => {
    const ids = TIPS.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(TIPS.every((m) => "key" in m.text && m.text.key.startsWith("homeTicker.msg"))).toBe(true)
  })
  it("los enlaces de los consejos son rutas internas", () => {
    for (const m of TIPS) if (m.cta) expect(m.cta.href.startsWith("/")).toBe(true)
  })
})

describe("días de la semana (hora de Madrid)", () => {
  // 2026-12-10 es jueves; 11 viernes; 12 sábado; 13 domingo; 14 lunes.
  const at = (day: string) => new Date(`2026-12-${day}T12:00:00Z`)
  const ids = (day: string) => activeMessages(at(day), { clubNoctua: true }).map((m) => m.id)

  it("madridWeekday cuenta 0 = domingo … 6 = sábado y usa la hora de Madrid", () => {
    expect(madridWeekday(at("13"))).toBe(0)
    expect(madridWeekday(at("14"))).toBe(1)
    expect(madridWeekday(at("12"))).toBe(6)
    // 23:30 UTC del jueves ya es viernes en Madrid (invierno, UTC+1)
    expect(madridWeekday(new Date("2026-12-10T23:30:00Z"))).toBe(5)
  })

  it("«entre semana también apetece tomar algo» sale de lunes a jueves y no el resto", () => {
    for (const d of ["14", "15", "16", "17"]) expect(ids(d)).toContain("tip-29")
    for (const d of ["11", "12", "13"]) expect(ids(d)).not.toContain("tip-29")
  })

  it("el viernes de madrugada (jueves noche en UTC) ya no sale", () => {
    const list = activeMessages(new Date("2026-12-10T23:30:00Z"), { clubNoctua: true })
    expect(list.some((m) => m.id === "tip-29")).toBe(false)
  })

  it("los consejos sin días salen todos los días", () => {
    for (const d of ["11", "12", "13", "14"]) expect(ids(d)).toContain("tip-13")
  })

  it("el consejo nuevo lleva a /clubs y tiene texto en las 8 lenguas", async () => {
    const m = TIPS.find((x) => x.id === "tip-29")!
    expect(m.cta?.href).toBe("/clubs")
    expect("key" in m.text && m.text.key).toBe("homeTicker.msg29")
    const fs = await import("node:fs")
    for (const l of ["es", "en", "ca", "fr", "de", "it", "nl", "pt"]) {
      const j = JSON.parse(fs.readFileSync(`public/messages/${l}.json`, "utf8"))
      expect(typeof j.homeTicker.msg29, l).toBe("string")
      expect(j.homeTicker.msg29.length, l).toBeGreaterThan(10)
    }
  })
})

describe("consejos por ciudad", () => {
  const ids = (city?: "barcelona" | "madrid") => activeMessages(new Date("2026-12-11T12:00:00Z"), { clubNoctua: true, city }).map((m) => m.id)
  const BARCELONA_SOLO = ["tip-12", "tip-14", "tip-17", "tip-24", "tip-26", "tip-27", "tip-28"]

  it("sin ciudad es Barcelona: salen los de siempre y no el de Madrid", () => {
    const list = ids()
    for (const id of BARCELONA_SOLO) expect(list, id).toContain(id)
    expect(list).not.toContain("tip-30")
    expect(ids("barcelona")).toEqual(list)
  })

  it("en Madrid no sale ningún consejo de NitBus, metro de TMB, esenciales o derechos de Cataluña", () => {
    const list = ids("madrid")
    for (const id of BARCELONA_SOLO) expect(list, id).not.toContain(id)
    expect(list).toContain("tip-30")
  })

  it("los consejos generales salen en las dos ciudades", () => {
    for (const id of ["tip-3", "tip-9", "tip-13", "tip-16"]) {
      expect(ids("barcelona"), id).toContain(id)
      expect(ids("madrid"), id).toContain(id)
    }
  })

  it("las ciudades de un consejo son claves de ciudad conocidas", () => {
    for (const m of TIPS) for (const c of m.cities ?? []) expect(["barcelona", "madrid"]).toContain(c)
  })
})

describe("shuffled", () => {
  it("no pierde ni repite elementos y no toca el original", () => {
    const src = [1, 2, 3, 4, 5, 6]
    const out = shuffled(src, () => 0.3)
    expect([...out].sort()).toEqual(src)
    expect(src).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe("consejos revisados el 07/12/2026", () => {
  it("los nuevos tienen texto en las 8 lenguas y los de eventos solo salen en Barcelona", async () => {
    const fs = await import("node:fs")
    const path = await import("node:path")
    // El 34 («Tu mes en Noctua») salió el 11/12/2026: dependía del check-in. Ver el test de abajo.
    for (const n of [5, 6, 31, 32, 33]) {
      expect(TIPS.some((m) => m.id === `tip-${n}`)).toBe(true)
      for (const l of ["es", "ca", "en", "de", "fr", "it", "nl", "pt"]) {
        const j = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public/messages", `${l}.json`), "utf8"))
        expect(typeof j.homeTicker[`msg${n}`], `${l} msg${n}`).toBe("string")
        expect(j.homeTicker[`msg${n}`].length, `${l} msg${n}`).toBeGreaterThan(10)
      }
    }
    for (const id of ["tip-6", "tip-31"]) expect(TIPS.find((m) => m.id === id)?.cities).toEqual(["barcelona"])
  })
})

describe("consejos revisados el 11/12/2026", () => {
  it("no queda ningún consejo que dependa del check-in (2: notas al hacer check-in, 34: «Tu mes en Noctua»)", () => {
    expect(TIPS.some((m) => m.id === "tip-2")).toBe(false)
    expect(TIPS.some((m) => m.id === "tip-34")).toBe(false)
  })
})
