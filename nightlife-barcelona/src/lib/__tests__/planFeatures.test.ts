import { describe, it, expect } from "vitest"
import { PLAN_FEATURES, OPEN_PLAN, parseClubPlan, planAllows, photosRoom } from "../planFeatures"

describe("planes de los locales en «Mi club» (07/12/2026)", () => {
  it("sin plan configurado (o sin respuesta) no se limita nada", () => {
    for (const raw of [null, undefined, "x", {}, { limited: false }]) {
      const p = parseClubPlan(raw)
      expect(p).toEqual(OPEN_PLAN)
      expect(planAllows(p, "stories")).toBe(true)
      expect(photosRoom(p, 40)).toBe(Infinity)
    }
  })

  it("con plan, solo lo que incluye; el resto dice qué plan lo desbloquea", () => {
    const p = parseClubPlan({
      limited: true,
      plan: "Gratis",
      features: ["stories", "promo_code", "inventado"],
      max_photos: 4,
      unlocks: { nights: "Pro", flash_promo: "Pro", otra: "X" },
      photos_unlock: "Pro",
    })
    expect(p.plan).toBe("Gratis")
    expect(p.features).toEqual(["stories", "promo_code"])
    expect(planAllows(p, "stories")).toBe(true)
    expect(planAllows(p, "nights")).toBe(false)
    expect(p.unlocks).toEqual({ nights: "Pro", flash_promo: "Pro" })
    expect(photosRoom(p, 1)).toBe(3)
    expect(photosRoom(p, 9)).toBe(0)
    expect(p.photosUnlock).toBe("Pro")
  })

  it("cada casilla se hace cumplir en la base de datos (supabase/165)", async () => {
    const fs = await import("node:fs")
    const path = await import("node:path")
    const sql = fs.readFileSync(path.join(process.cwd(), "supabase", "165_planes_deciden_mi_club.sql"), "utf8")
    for (const f of PLAN_FEATURES) expect(sql, f.key).toContain(`'${f.key}'`)
  })

  it("los textos del candado están en los 8 idiomas", async () => {
    const fs = await import("node:fs")
    const path = await import("node:path")
    for (const l of ["es", "ca", "en", "de", "fr", "it", "nl", "pt"]) {
      const j = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public/messages", `${l}.json`), "utf8"))
      for (const k of ["planLockedIn", "planLockedNone", "planAsk", "planPhotosMax", "planPhotosMore", "planCurrent"]) {
        expect(typeof j.ownerPortal?.[k], `${l}.ownerPortal.${k}`).toBe("string")
      }
      expect(j.ownerPortal.planLockedIn).toContain("{plan}")
      expect(j.ownerPortal.planPhotosMax).toContain("{n}")
    }
  })
})
