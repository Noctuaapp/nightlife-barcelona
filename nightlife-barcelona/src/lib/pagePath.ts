import { usePathname } from "next/navigation"

// La dirección de la página para los componentes (07/12/2026). Úsalo en lugar de usePathname() de Next.
//
// Por qué: cuando Vercel regenera la portada en segundo plano (ISR, cada 6 h, ver src/app/page.tsx), la pinta como si la
// dirección fuera «/index» y no «/». En el navegador la dirección es «/», así que todo lo que depende de ella salía distinto
// en el HTML del servidor y en el navegador: la cabecera ponía «Volver» en vez de la ciudad, la barra de abajo no marcaba
// «Inicio»… React lo detectaba (error #418, «Hydration failed») y volvía a dibujar la portada entera al abrirla.
// Aquí «/index» (y «/loquesea/index») se lee como la página de verdad, igual en el servidor y en el navegador.
//
// src/lib/__tests__/pagePath.test.ts comprueba que ningún componente vuelva a usar usePathname() directamente.

export function cleanPagePath(path: string | null | undefined): string {
  if (!path) return ""
  if (path === "/index") return "/"
  return path.endsWith("/index") ? path.slice(0, -"/index".length) || "/" : path
}

export function usePagePath(): string {
  return cleanPagePath(usePathname())
}
