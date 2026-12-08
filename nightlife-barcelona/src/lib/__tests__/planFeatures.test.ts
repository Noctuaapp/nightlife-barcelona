import { describe, it, expect } from "vitest"
import { PLAN_FEATURES, OPEN_PLAN, parseClubPlan, planAllows, photosRoom, NO_LIMITS, parsePublicLimits, applyPublicLimits, limitPhotos } from "../planFeatures"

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

describe("lo que se ve en la ficha según el plan (08/12/2026)", () => {
  it("sin límites (o sin respuesta) no se quita nada", () => {
    for (const raw of [null, undefined, "x", {}, { hidden: [], max_photos: null }]) expect(parsePublicLimits(raw)).toEqual(NO_LIMITS)
    const club = { id: 1, price_list: [{ name: "Copa" }], owner_faq: [{ q: "a", a: "b" }], flash_promo: "2x1" }
    expect(applyPublicLimits(club, NO_LIMITS)).toBe(club)
    expect(limitPhotos(["a", "b", "c"], null)).toEqual(["a", "b", "c"])
  })

  it("quita lo que el plan no incluye y deja el resto", () => {
    const limits = parsePublicLimits({ hidden: ["price_list", "faq", "flash_promo", "live_status", "inventado"], max_photos: 2 })
    expect(limits.hidden).toEqual(["price_list", "faq", "flash_promo", "live_status"])
    expect(limits.maxPhotos).toBe(2)
    const club = {
      id: 1,
      name: "X",
      price_list: [{ name: "Copa" }],
      owner_faq: [{ q: "a", a: "b" }],
      flash_promo: "2x1",
      flash_promo_night: "2026-12-08",
      live_status: "lleno",
      live_status_updated_at: "2026-12-08T22:00:00Z",
      gallery: ["a", "b", "c"],
    }
    const out = applyPublicLimits(club, limits)
    expect(out).toMatchObject({ id: 1, name: "X", price_list: null, owner_faq: null, flash_promo: null, flash_promo_night: null, live_status: null })
    expect(out.gallery).toEqual(["a", "b", "c"])
    expect(club.price_list).toEqual([{ name: "Copa" }])
    expect(limitPhotos(out.gallery, limits.maxPhotos)).toEqual(["a", "b"])
  })

  it("solo quita lo que toca", () => {
    const out = applyPublicLimits({ price_list: [1], owner_faq: [2] }, parsePublicLimits({ hidden: ["stories"] }))
    expect(out).toEqual({ price_list: [1], owner_faq: [2] })
  })

  it("la ficha pide los límites y SQL 165 crea la función", async () => {
    const fs = await import("node:fs")
    const path = await import("node:path")
    const root = path.resolve(__dirname, "../../..")
    const page = fs.readFileSync(path.join(root, "src/app/clubs/[slug]/page.tsx"), "utf8")
    expect(page).toContain("club_public_limits")
    const sqlFile = path.join(root, "supabase/165_planes_deciden_mi_club.sql")
    if (fs.existsSync(sqlFile)) {
      const sql = fs.readFileSync(sqlFile, "utf8")
      expect(sql).toContain("function public.club_public_limits")
      expect(sql).not.toMatch(/paid_until\s*>=/)
    }
  })
})
