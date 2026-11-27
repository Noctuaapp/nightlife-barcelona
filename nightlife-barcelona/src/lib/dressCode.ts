// Vestimenta de un club (06/11/2026). En la tabla clubs la columna se llama dress_code, pero la ficha, el resumen
// y el Plan leían "dresscode", que no existe: la vestimenta nunca salía y los formularios del admin y de
// «Mi club» la cargaban vacía (y al guardar la borraban). La tabla club_sessions sí usa "dresscode".
// Aquí se acepta cualquiera de las dos y se devuelve texto limpio ("" si no hay dato).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function dressCodeOf(club: Record<string, any> | null | undefined): string {
  if (!club) return ""
  for (const key of ["dress_code", "dresscode"]) {
    const v = club[key]
    if (typeof v === "string" && v.trim()) return v.trim()
  }
  return ""
}

// Valores únicos de vestimenta (06/11/2026). Antes era texto libre y había 14 variantes ("Elegant", "Smart-casual",
// "Casual arreglado"…), así que el filtro del Plan, que compara el texto exacto, solo ofrecía "Casual". Ahora el
// admin y «Mi club» eligen de esta lista y en la base de datos solo hay estos valores (o vacío).
export const DRESS_CODES = ["Casual", "Smart casual", "Elegante", "Dark casual"] as const

// Nombres que se entienden (26/11/2026). En la base de datos siguen guardados los valores de arriba (no hace falta
// SQL), pero «Dark casual» o «Smart casual» no le decían nada a nadie. Ahora se enseña un nombre claro y, donde
// cabe, una frase de qué ponerse. Textos en public/messages/*.json (dress.*); en español también aquí, para el
// admin y el resumen de la ficha, que solo están en español.
const DRESS_KEY: Record<string, string> = {
  Casual: "dress.casual",
  "Smart casual": "dress.smart",
  Elegante: "dress.elegant",
  "Dark casual": "dress.dark",
}

export const DRESS_ES: Record<string, { label: string; hint: string }> = {
  Casual: { label: "Informal", hint: "Vaqueros y zapatillas, sin problema" },
  "Smart casual": { label: "Arreglado", hint: "Nada de chándal ni chanclas; mejor algo arreglado" },
  Elegante: { label: "Elegante", hint: "Camisa o vestido y zapato; sin deportivas" },
  "Dark casual": { label: "Ropa oscura", hint: "Negro u oscuro, estilo techno" },
}

function tr(t: (key: string) => string, key: string): string {
  const v = t(key)
  return v && v !== key ? v : ""
}

// Texto para mostrar, en el idioma de la página. Un valor antiguo fuera de la lista se enseña tal cual.
export function dressCodeLabel(code: string, t: (key: string) => string): string {
  const key = DRESS_KEY[code]
  return (key && (tr(t, key) || DRESS_ES[code]?.label)) || code
}

// Frase corta de qué ponerse ("" si el valor no es de la lista).
export function dressCodeHint(code: string, t: (key: string) => string): string {
  const key = DRESS_KEY[code]
  return (key && (tr(t, `${key}Hint`) || DRESS_ES[code]?.hint)) || ""
}
