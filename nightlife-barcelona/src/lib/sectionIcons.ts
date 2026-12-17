import { Martini, Ticket, Store, type LucideIcon } from "lucide-react"

// Iconos de las tres secciones de Explorar (03/11/2026). Antes la barra inferior usaba una copa, una
// entrada y una mochila, mientras que el mapa y sus selectores usaban un disco, un calendario y un
// pin, y el resto de la web mezclaba ambos. Ahora todo sale de aquí: si algún día se cambia un
// icono, se cambia en un solo sitio.
export type SectionKey = "clubs" | "events" | "essentials"

// 17/12/2026: «Esenciales» pasa a llamarse «Servicios» y la mochila, a una tienda. La gente no entendía qué había detrás de
// la mochila; farmacias, súper y comida de madrugada son tiendas a pie de calle, y la tienda se reconoce también en pequeño.
export const SECTION_ICONS: Record<SectionKey, LucideIcon> = {
  clubs: Martini,
  events: Ticket,
  essentials: Store,
}
