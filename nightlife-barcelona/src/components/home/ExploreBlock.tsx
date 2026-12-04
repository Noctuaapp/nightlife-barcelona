"use client"

import { useLanguage } from "../../context/LanguageContext"
import ExploreDoors from "./ExploreDoors"
import StylesSection from "./StylesSection"

// Explora (04/12/2026, «juntar Explora y Ambientes en un solo bloque»): la portada tenía demasiados bloques. Ahora un solo
// título, «Explora Noctua», con dos partes: «¿Qué te apetece esta noche?» (los ambientes, en fila) y debajo las tres
// puertas (mapa, plan y esenciales).

type Club = Record<string, any>

export default function ExploreBlock({ clubs, openMap, mounted }: { clubs: Club[]; openMap: Record<string, boolean | null>; mounted: boolean }) {
  const { t } = useLanguage()
  return (
    <section className="mx-auto mt-12 max-w-7xl px-4 sm:px-6" aria-labelledby="explore-title">
      <h2 id="explore-title" className="font-display text-3xl sm:text-4xl">
        {t("home.exploreTitle")}
      </h2>
      <p className="mt-2 text-sm text-zinc-300">{t("home.exploreSub")}</p>

      <div className="mt-6">
        <StylesSection clubs={clubs} openMap={openMap} mounted={mounted} embedded />
      </div>

      <div className="mt-8">
        <ExploreDoors embedded />
      </div>
    </section>
  )
}
