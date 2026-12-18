// Ancho de la palabra más larga de un nombre, en «em» de Unbounded (11/12/2026). La portada de las fichas lo pasa como --nm a
// .cine-name (globals.css), que reparte el ancho de la pantalla entre esas «em»: así la palabra más larga cabe en una línea y no
// se parte a mitad («Razzmata / zz»). Las mayúsculas y las letras anchas ocupan más que las demás.
const WIDE = /[A-ZÀ-ÖØ-ÞMWmw@&%]/
const NARROW = /[iljI1!.,:;'’|·\-]/

export function nameEm(text: string, extra = 0): number {
  const words = String(text || "").split(/\s+/).filter(Boolean)
  const em = (w: string) => Array.from(w).reduce((n, ch) => n + (WIDE.test(ch) ? 0.98 : NARROW.test(ch) ? 0.42 : 0.8), 0)
  const longest = words.length ? Math.max(...words.map(em)) : 4
  return Math.round(Math.max(3.6, longest + extra) * 100) / 100
}

// Variables CSS del nombre: el ancho de su palabra más larga y el tope de tamaño según lo largo que sea entero.
export function nameVars(text: string, extra = 0): Record<string, string | number> {
  const len = String(text || "").trim().length
  return {
    "--nm": nameEm(text, extra),
    // 18/12/2026: dos escalones más para los títulos muy largos («The Halo Effect + Lacuna Coil + Omnium Gatherum – European
    // Tour 2027» ocupaba seis líneas y tapaba media portada).
    "--nmax-m": len > 64 ? "1.75rem" : len > 44 ? "2rem" : len > 32 ? "2.4rem" : len > 20 ? "3rem" : "4rem",
    "--nmax-d": len > 64 ? "3.25rem" : len > 44 ? "3.75rem" : len > 32 ? "4.5rem" : len > 20 ? "5.75rem" : "7.5rem",
  }
}
