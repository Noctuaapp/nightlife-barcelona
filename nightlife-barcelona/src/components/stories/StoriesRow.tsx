"use client"

import { useEffect, useState } from "react"
import { useLanguage } from "../../context/LanguageContext"
import { fetchStoryGroups, type StoryGroup } from "../../lib/stories"
import { useSelectedCity } from "../../lib/previewCity"
import StoryRing from "./StoryRing"
import StoryViewer from "./StoryViewer"

// «Ahora en los locales» en la portada (28/11/2026): una fila de círculos, uno por local con historias de las últimas 24 h.
// Si no hay ninguna, no se enseña nada.

export default function StoriesRow() {
  const { t } = useLanguage()
  const city = useSelectedCity()
  const [groups, setGroups] = useState<StoryGroup[]>([])
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    fetchStoryGroups(city).then(setGroups)
  }, [city])

  if (groups.length === 0) return null

  return (
    <section className="mx-auto max-w-7xl px-4 pt-2 sm:px-6" aria-labelledby="stories-title">
      <h2 id="stories-title" className="text-base font-bold text-ink">
        {t("stories.rowTitle")}
      </h2>
      <ul className="scroll-x-thin -mx-4 mt-3 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {groups.map((g, i) => (
          <li key={g.club.id} className="shrink-0">
            <button type="button" onClick={() => setOpen(i)} className="flex w-[76px] flex-col items-center gap-1.5 text-center">
              <StoryRing image={g.club.image} name={g.club.name} size={68} />
              <span className="line-clamp-1 w-full text-xs font-semibold text-zinc-200">{g.club.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <StoryViewer groups={groups} startGroup={open} onClose={() => setOpen(null)} />}
    </section>
  )
}
