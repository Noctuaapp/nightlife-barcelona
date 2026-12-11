// Después de guardar algo en Supabase desde el admin o "mi club", avisa a Next para que las
// páginas públicas afectadas dejen de servir la versión en caché. Ver src/app/api/revalidate.
// Desde la auditoría del 2/11/2026 el endpoint exige sesión: se manda el token de quien guarda
// (admin o dueño). Sin sesión no hay nada que refrescar, así que ni se llama.
import { supabase } from "./supabase"
import { INTL_LANGS } from "./intl/lang"

export async function touchCache(paths: string[]): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    await fetch("/api/revalidate", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ paths }),
    })
  } catch {
    // Si falla, la página se refrescará sola cuando caduque el caché normal: no bloquea el guardado.
  }
}

// Las fichas en inglés, alemán, francés e italiano (/en, /de, /fr, /it) se refrescan a la vez que la española.
export const clubPaths = (slug?: string | null): string[] =>
  ["/", "/clubs", "/mapa", "/map", ...(slug ? [`/clubs/${slug}`, ...INTL_LANGS.map((l) => `/${l}/clubs/${slug}`)] : [])]

export const eventPaths = (slug?: string | null): string[] =>
  ["/", "/events", "/mapa", "/map", ...(slug ? [`/event/${slug}`] : [])]

export const clubEventPaths = (id?: number | string | null): string[] =>
  ["/", "/mapa", "/map", ...(id !== null && id !== undefined ? [`/club-event/${id}`] : [])]

export const essentialPaths = (): string[] => ["/esenciales", "/mapa", "/map"]

// Desde el admin (11/12/2026): al crear, ocultar, borrar o renombrar un local o un evento, también el sitemap. Antes se
// quedaba hasta 24 h con fichas que ya daban 404 (Search Console las marcaba como «No se ha encontrado»).
export const withSitemap = (paths: string[]): string[] => (paths.includes("/sitemap.xml") ? paths : [...paths, "/sitemap.xml"])

// Lo que se edita desde la propia página (edición rápida del admin, casillas de la ficha), 11/12/2026: si es la ficha de un
// local, también la misma ficha en los otros idiomas, que ahora enseñan lo mismo y se guardan 7 días.
export const currentPagePaths = (pathname: string): string[] => {
  const m = pathname.match(/^\/(?:(?:en|de|fr|it)\/)?clubs\/([^/?#]+)\/?$/)
  return m ? [...clubPaths(decodeURIComponent(m[1])), "/events"] : ["/", "/clubs", "/events", "/map", pathname]
}
