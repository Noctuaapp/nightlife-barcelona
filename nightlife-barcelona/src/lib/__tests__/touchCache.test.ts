import { describe, expect, it, vi } from "vitest"

vi.mock("../supabase", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }))

import { clubPaths, currentPagePaths, withSitemap } from "../touchCache"

// 11/12/2026: las fichas se guardan 7 días en caché; lo que se edita tiene que refrescar todas las versiones.
describe("qué páginas se refrescan al guardar", () => {
  it("la ficha de un local, en cualquier idioma, refresca las cinco versiones", () => {
    for (const p of ["/clubs/razzmatazz", "/en/clubs/razzmatazz", "/it/clubs/razzmatazz/"]) {
      const out = currentPagePaths(p)
      for (const want of ["/clubs/razzmatazz", "/en/clubs/razzmatazz", "/de/clubs/razzmatazz", "/fr/clubs/razzmatazz", "/it/clubs/razzmatazz"]) expect(out).toContain(want)
      expect(out.length).toBeLessThanOrEqual(20) // tope de /api/revalidate
    }
  })

  it("otra página refresca la propia y los listados", () => {
    expect(currentPagePaths("/event/fiesta")).toEqual(["/", "/clubs", "/events", "/map", "/event/fiesta"])
  })

  it("el sitemap se añade una sola vez y no pasa del tope", () => {
    const a = withSitemap(clubPaths("x"))
    expect(a.filter((p) => p === "/sitemap.xml")).toHaveLength(1)
    expect(withSitemap(a)).toEqual(a)
    expect(a.length).toBeLessThanOrEqual(20)
  })
})
