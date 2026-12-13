import Image from "next/image"
import HeroScene from "./HeroScenes"

// Portada de Clubs, Eventos y Esenciales (03/11/2026). Los tres listados abrían con un título sobre fondo negro liso.
// La primera versión usaba la foto del skyline con un tinte por sección; la segunda, ilustraciones; la tercera, luz
// desenfocada («bokeh»), que parecía el fondo de pantalla de serie de un móvil. Desde el 27/11/2026 cada sección tiene su
// escena dibujada a la derecha (components/ui/HeroScenes.tsx): la pista con la bola de espejos, el escenario del festival y
// el plano del Eixample. Abajo se funde con el negro de la página, para que el buscador y los filtros queden pegados a la
// portada sin corte.
export type HeroSection = "clubs" | "events" | "essentials"

// Fotos de portada (28/11/2026). La de Clubs es una imagen hecha a propósito (pista con la bola de espejos, la Sagrada Família y
// el público), con la mitad izquierda oscura y vacía para que el título se lea. Las secciones sin foto siguen con su escena
// dibujada (HeroScenes) hasta que tengan la suya. En el móvil se ve la parte derecha de la foto, que es donde está todo.
const PHOTO: Partial<Record<HeroSection, string>> = {
  clubs: "/heroes/clubs.webp",
  // Eventos: festival de noche con escenario, noria, fuegos artificiales y la Torre Glòries (sin repetir la Sagrada Família de Clubs).
  events: "/heroes/events.webp",
  // Esenciales (30/11/2026): calle de noche con la cruz de farmacia, la boca de metro y un taxi. Hecha con GPT y retocada para que
  // case con las otras dos: sombras hacia el azul violeta de Noctua y los árboles menos amarillos (la cruz y la M siguen con su color).
  essentials: "/heroes/essentials.webp",
}

export default function SectionHero({
  section,
  title,
  subtitle,
  pill,
  switcher,
  children,
  tall = false,
  mascot,
}: {
  section: HeroSection
  title: string
  subtitle?: string
  // Etiqueta pequeña con punto verde (como la de la portada): «12 locales abiertos ahora», «Esta noche en Barcelona»…
  pill?: string
  // El selector Clubs · Eventos · Esenciales va arriba del todo.
  switcher?: React.ReactNode
  // Lo que va debajo del título (buscador, botón…).
  children?: React.ReactNode
  // Portada de pantalla casi completa (Eventos «Próximamente»).
  tall?: boolean
  // Noc con la pose de la sección (de fiesta en Clubs, de festival en Eventos). Va a la derecha del título.
  mascot?: React.ReactNode
}) {
  return (
    <section className={`relative isolate overflow-hidden bg-[#0a0910] ${tall ? "min-h-[72vh]" : ""}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {PHOTO[section] ? (
          <Image src={PHOTO[section] as string} alt="" fill priority unoptimized sizes="100vw" className="object-cover object-[82%_center] md:object-right" />
        ) : (
          <HeroScene section={section} />
        )}
        {/* Lectura del texto y fundido con la página */}
        <div
          className="absolute inset-0"
          style={{ background: "linear-gradient(180deg, rgba(10,9,16,0.25) 0%, rgba(10,9,16,0) 38%, rgba(10,9,16,0.7) 86%, #0a0910 100%)" }}
        />
        <div
          className="absolute inset-0 hidden md:block"
          style={{ background: "linear-gradient(90deg, #0a0910 0%, rgba(10,9,16,0.85) 22%, rgba(10,9,16,0.25) 48%, rgba(10,9,16,0) 66%)" }}
        />
        {/* En el móvil el texto ocupa todo el ancho: la escena se oscurece más para que se lea. */}
        <div className="absolute inset-0 md:hidden" style={{ background: "linear-gradient(90deg, rgba(10,9,16,0.82) 0%, rgba(10,9,16,0.5) 60%, rgba(10,9,16,0.3) 100%)" }} />
      </div>

      {/* 13/12/2026: más baja en el móvil. La portada ocupaba media pantalla (título en tres líneas, Noc, texto) y los locales
          quedaban muy abajo: ahora el título es más pequeño, Noc y el texto de debajo solo salen desde tableta, y lo que se busca
          (buscador, filtros y resultados) se ve nada más entrar. */}
      <div className={`relative mx-auto flex max-w-7xl flex-col items-start px-4 pb-4 pt-4 sm:px-6 sm:pb-10 sm:pt-10 lg:pb-12 lg:pt-12 ${tall ? "min-h-[72vh] justify-center" : ""}`}>
        {mascot && (
          <div aria-hidden="true" className={`pointer-events-none absolute bottom-5 right-4 sm:bottom-9 sm:right-8 lg:right-14 ${tall ? "" : "max-sm:hidden"}`}>
            {mascot}
          </div>
        )}
        {switcher}
        {pill && (
          <p className="mt-3.5 inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-black/35 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md sm:mt-5 sm:px-3.5 sm:py-1.5 sm:text-sm">
            <span aria-hidden="true" className="live-dot h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
            {pill}
          </p>
        )}
        <h1
          className={`max-w-3xl break-words font-display leading-[1.06] text-white [text-shadow:0_2px_30px_rgba(0,0,0,0.5)] sm:text-5xl lg:text-6xl ${
            tall ? "text-[1.75rem]" : "text-[1.4rem]"
          } ${pill ? "mt-2 sm:mt-3" : "mt-3.5 sm:mt-5"} ${mascot ? (tall ? "max-md:pr-24" : "sm:max-md:pr-24") : ""}`}
        >
          {title}
        </h1>
        {subtitle && <p className={`mt-3 max-w-xl text-sm leading-relaxed text-zinc-200 sm:block sm:text-base ${tall ? "" : "hidden"}`}>{subtitle}</p>}
        {children && <div className="w-full">{children}</div>}
      </div>
    </section>
  )
}
