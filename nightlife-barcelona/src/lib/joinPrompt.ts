// En qué páginas sale el aviso de registro de fuera de las fichas (JoinNoctuaPrompt).
//
// Desde el 28/11/2026 sale en TODAS las páginas a quien entra sin cuenta («que le salga a cualquier usuario que entre en
// cualquier página»), también en Esenciales, el mapa y Planifica tu noche (antes se dejaban fuera para no tapar botones; el
// aviso se cierra con la cruz y no vuelve en días). Siguen las mismas reglas de siempre (JoinNoctuaCard): espera unos segundos,
// sale una sola vez por visita y, si se cierra, descansa 1–3 días.
//
// Solo se deja fuera:
//   · las fichas de club y de evento, porque ya llevan su propio aviso (con el nombre del local, para medir el embudo);
//   · donde no tiene sentido o molesta: entrar, crear cuenta, recuperar contraseña, la comprobación de edad, la página de
//     bloqueo, el admin y los paneles de dueños y organizadores (ahí siempre hay sesión).

const NEVER = ["/login", "/signup", "/recuperar", "/confirm-age", "/blocked", "/admin", "/mi-club", "/mi-festival", "/profile", "/pegatina", "/lista", "/cartel"]
// Fichas con aviso propio: /clubs/<local>, /event/<evento>, /club-event/<noche>. La lista /clubs sí lleva el de página.
const OWN_PROMPT = [/^\/clubs\/[^/]+\/?$/, /^\/event\/.+/, /^\/club-event\/.+/]

export function joinPromptApplies(pathname: string): boolean {
  if (!pathname) return false
  if (NEVER.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return false
  if (OWN_PROMPT.some((re) => re.test(pathname))) return false
  return true
}
