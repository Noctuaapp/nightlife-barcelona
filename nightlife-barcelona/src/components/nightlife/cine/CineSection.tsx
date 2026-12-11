import type { ReactNode } from "react"

// Sección de la ficha «cine» (11/12/2026): título grande, una línea opcional debajo y el contenido.
// `auto`: la sección solo sale si alguno de sus bloques lleva data-cine-item (globals.css, .cine-auto). Para lo que se decide en
// el navegador (esta noche, la lista, lo que hay cerca…): así nunca queda un título sin nada debajo.
export default function CineSection({
  id,
  title,
  sub,
  action,
  auto = false,
  className = "",
  children,
}: {
  id: string
  title: ReactNode
  sub?: ReactNode
  action?: ReactNode
  auto?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-24 pt-12 lg:pt-16 ${auto ? "cine-auto" : ""} ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`${id}-title`} className="cine-st">
          {title}
        </h2>
        {action}
      </div>
      {sub && <p className="mt-1.5 text-[13px] text-[#8f8a9f] lg:text-sm">{sub}</p>}
      <div className="mt-4 lg:mt-[18px]">{children}</div>
    </section>
  )
}
