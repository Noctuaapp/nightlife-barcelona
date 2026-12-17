import { Fragment, type ReactNode } from "react"

// Un texto traducido con huecos {nombre} que llevan un enlace o una negrita dentro (17/12/2026). Así la frase entera vive en
// los idiomas, con su orden natural en cada uno, en vez de trocearla en castellano dentro del código.
//   withSlots("Acepto los {terms} y la {privacy}", { terms: <a …>…</a>, privacy: <a …>…</a> })
export function withSlots(text: string, slots: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{[a-zA-Z]+\})/).map((part, i) => {
    const m = part.match(/^\{([a-zA-Z]+)\}$/)
    if (m && m[1] in slots) return <Fragment key={i}>{slots[m[1]]}</Fragment>
    return <Fragment key={i}>{part}</Fragment>
  })
}
