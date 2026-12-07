import { describe, it, expect } from "vitest"
import { cleanPagePath } from "../pagePath"

describe("cleanPagePath (07/12/2026)", () => {
  it("la portada regenerada por Vercel («/index») es la portada", () => {
    expect(cleanPagePath("/index")).toBe("/")
    expect(cleanPagePath("/madrid/index")).toBe("/madrid")
  })

  it("las demás direcciones no cambian", () => {
    expect(cleanPagePath("/")).toBe("/")
    expect(cleanPagePath("/clubs")).toBe("/clubs")
    expect(cleanPagePath("/clubs/apolo")).toBe("/clubs/apolo")
    expect(cleanPagePath("/clubs/indexa")).toBe("/clubs/indexa")
    expect(cleanPagePath(null)).toBe("")
  })

  it("ningún componente usa usePathname() de Next directamente (ver lib/pagePath.ts)", async () => {
    const fs = await import("node:fs")
    const path = await import("node:path")
    const root = path.join(process.cwd(), "src")
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name)
        if (e.isDirectory()) {
          if (e.name !== "__tests__" && e.name !== "node_modules") walk(full)
        } else if (/\.(ts|tsx)$/.test(e.name)) {
          const rel = path.relative(root, full).split(path.sep).join("/")
          if (rel === "lib/pagePath.ts") continue
          const code = fs.readFileSync(full, "utf8").replace(/\/\/.*$/gm, "")
          if (/\busePathname\b/.test(code)) offenders.push(rel)
        }
      }
    }
    walk(root)
    expect(offenders).toEqual([])
  })
})
