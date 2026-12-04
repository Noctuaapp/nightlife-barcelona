"use client"

import { useEffect, useState } from "react"
import { useLanguage } from "../../context/LanguageContext"
import { allStoriesSeen, fetchClubStories, firstUnseenStory, storyAgo, useSeenStories, type Story } from "../../lib/stories"
import StoryRing from "./StoryRing"
import StoryViewer from "./StoryViewer"

// «Ahora en el local» en la ficha (28/11/2026): si el local ha subido historias en las últimas 24 h, una tarjeta con su
// anillo de color que abre el visor. Se piden en el navegador, así que la caché de la ficha no las deja viejas.

export default function ClubStoriesBar({ clubId, name, image }: { clubId: number; name: string; image: string | null }) {
  const { t } = useLanguage()
  const [stories, setStories] = useState<Story[]>([])
  const [open, setOpen] = useState<number | null>(null)
  const seen = useSeenStories()

  useEffect(() => {
    fetchClubStories(clubId).then(setStories)
  }, [clubId])

  if (stories.length === 0) return null
  const newest = stories[stories.length - 1]

  return (
    <section className="mx-auto mt-4 max-w-6xl px-4 sm:px-6">
      <button
        type="button"
        onClick={() => setOpen(firstUnseenStory(stories, seen))}
        className="flex w-full items-center gap-3 rounded-card bg-surface p-3 text-left ring-1 ring-white/10 transition hover:ring-white/20 sm:p-4"
      >
        <StoryRing image={newest.image_url || image} name={name} size={56} seen={allStoriesSeen(stories, seen)} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-ink">{t("stories.nowAt").replace("{name}", name)}</span>
          <span className="block truncate text-xs text-zinc-400">
            {newest.caption ? `${newest.caption} · ` : ""}
            {storyAgo(newest.created_at, t)}
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-white px-4 py-2 text-xs font-bold text-night">{t("stories.watch")}</span>
      </button>
      {open !== null && (
        <StoryViewer groups={[{ club: { id: clubId, name, slug: null, image }, stories }]} startStory={open} onClose={() => setOpen(null)} showListingLink={false} />
      )}
    </section>
  )
}
