"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { X } from "lucide-react"
import { useLanguage } from "../../context/LanguageContext"
import { STORY_SECONDS, storyAgo, type StoryGroup } from "../../lib/stories"

// Visor de historias a pantalla completa (28/11/2026). Como en Instagram: barras de progreso arriba, pasa sola cada
// 5 segundos, toque a la izquierda para volver y a la derecha para avanzar, mantener pulsado para pausar. Al acabar las
// de un local pasa al siguiente; al acabar todas, se cierra.

export default function StoryViewer({
  groups,
  startGroup = 0,
  startStory = 0,
  onClose,
  showListingLink = true,
}: {
  groups: StoryGroup[]
  startGroup?: number
  startStory?: number
  onClose: () => void
  showListingLink?: boolean
}) {
  const { t } = useLanguage()
  const [gi, setGi] = useState(startGroup)
  const [si, setSi] = useState(startStory)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const last = useRef<number | null>(null)

  const group = groups[gi]
  const story = group?.stories[si]

  const next = useCallback(() => {
    if (!group) return onClose()
    if (si < group.stories.length - 1) setSi(si + 1)
    else if (gi < groups.length - 1) {
      setGi(gi + 1)
      setSi(0)
    } else onClose()
    setProgress(0)
    setLoaded(false)
  }, [group, gi, si, groups.length, onClose])

  const prev = useCallback(() => {
    if (si > 0) setSi(si - 1)
    else if (gi > 0) {
      setGi(gi - 1)
      setSi(Math.max(0, groups[gi - 1].stories.length - 1))
    }
    setProgress(0)
    setLoaded(false)
  }, [gi, si, groups])

  // Avance automático (solo cuando la foto ya ha cargado y no está en pausa).
  useEffect(() => {
    if (paused || !loaded) {
      last.current = null
      return
    }
    let raf = 0
    const tick = (now: number) => {
      if (last.current != null) {
        const dt = (now - last.current) / 1000
        setProgress((p) => Math.min(1, p + dt / STORY_SECONDS))
      }
      last.current = now
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [paused, loaded, gi, si])

  useEffect(() => {
    if (progress >= 1) next()
  }, [progress, next])

  // Teclado y scroll de la página de debajo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "ArrowRight") next()
      if (e.key === "ArrowLeft") prev()
    }
    window.addEventListener("keydown", onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [next, prev, onClose])

  if (!group || !story) return null

  const href = group.club.slug ? `/clubs/${group.club.slug}` : null

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black" role="dialog" aria-modal="true" aria-label={group.club.name}>
      <div className="relative h-full w-full max-w-[480px] select-none overflow-hidden sm:h-[92vh] sm:rounded-[22px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={story.id}
          src={story.image_url}
          alt={story.caption || group.club.name}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/70 to-transparent" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/80 to-transparent" />

        {/* Zonas para tocar: izquierda vuelve, derecha avanza; mantener pulsado pausa. */}
        <div className="absolute inset-0 flex" onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
          <button type="button" aria-label="‹" className="h-full w-[35%] cursor-default" onClick={prev} />
          <button type="button" aria-label="›" className="h-full flex-1 cursor-default" onClick={next} />
        </div>

        {/* Barras de progreso */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex gap-1">
          {group.stories.map((s, i) => (
            <div key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              <div className="h-full rounded-full bg-white" style={{ width: `${i < si ? 100 : i === si ? Math.round(progress * 100) : 0}%` }} />
            </div>
          ))}
        </div>

        {/* Cabecera: local, hace cuánto y cerrar */}
        <div className="absolute inset-x-3 top-7 flex items-center gap-2.5">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full ring-2 ring-white/80">
            {group.club.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={group.club.image} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="h-full w-full bg-brand" />
            )}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-bold text-white">{group.club.name}</p>
            <p className="text-xs text-white/75">{storyAgo(story.created_at, t)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("stories.close")} className="relative z-10 grid h-10 w-10 place-items-center rounded-full bg-black/30 text-white backdrop-blur">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Texto y enlace a la ficha */}
        <div className="pointer-events-none absolute inset-x-4 bottom-5">
          {story.caption && <p className="text-lg font-bold leading-snug text-white drop-shadow">{story.caption}</p>}
          {showListingLink && href && (
            <Link href={href} onClick={onClose} className="pointer-events-auto mt-3 inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-bold text-night">
              {t("stories.seeListing")}
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
