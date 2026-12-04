"use client"

import { useEffect, useMemo, useState } from "react"
import { useLanguage } from "../../context/LanguageContext"
import { allStoriesSeen, fetchStoryGroups, firstUnseenStory, useSeenStories, type StoryGroup } from "../../lib/stories"
import { useSelectedCity } from "../../lib/previewCity"
import StoryRing from "./StoryRing"
import StoryViewer from "./StoryViewer"

// «Ahora en los locales» en la portada (28/11/2026): una fila de círculos, uno por local con historias de las últimas 24 h.
// Si no hay ninguna, no se enseña nada.
// 04/12/2026: los locales que ya has visto enteros pasan al final con el anillo gris; al abrir uno empieza por la primera
// historia que no has visto.

export default function StoriesRow() {
  const { t } = useLanguage()
  const city = useSelectedCity()
  const [groups, setGroups] = useState<StoryGroup[]>([])
  const seen = useSeenStories()
  // Orden fijo mientras el visor está abierto (si no, al marcar una como vista la fila se reordenaría por debajo).
  const [viewer, setViewer] = useState<{ groups: StoryGroup[]; start: number; story: number } | null>(null)
  const ordered = useMemo(() => {
    const fresh = groups.filter((g) => !allStoriesSeen(g.stories, seen))
    const done = groups.filter((g) => allStoriesSeen(g.stories, seen))
    return [...fresh, ...done]
  }, [groups, seen])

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
        {ordered.map((g, i) => {
          const done = allStoriesSeen(g.stories, seen)
          return (
            <li key={g.club.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setViewer({ groups: ordered, start: i, story: firstUnseenStory(g.stories, seen) })}
                className="flex w-[76px] flex-col items-center gap-1.5 text-center"
              >
                <StoryRing image={g.club.image} name={g.club.name} size={68} seen={done} />
                <span className={`line-clamp-1 w-full text-xs font-semibold ${done ? "text-zinc-400" : "text-zinc-200"}`}>{g.club.name}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {viewer && <StoryViewer groups={viewer.groups} startGroup={viewer.start} startStory={viewer.story} onClose={() => setViewer(null)} />}
    </section>
  )
}
