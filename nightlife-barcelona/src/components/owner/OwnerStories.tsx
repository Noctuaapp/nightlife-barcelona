"use client"

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react"
import { Camera, Eye, Heart, Trash2 } from "lucide-react"
import { supabase } from "../../lib/supabase"
import { useLanguage } from "../../context/LanguageContext"
import { toast } from "../ui/Toast"
import { prepareImageForUpload } from "../../lib/compressImage"
import { STORY_BUCKET, STORY_MAX_ACTIVE, cleanupExpiredStories, fetchClubStories, fetchStoryLikeCounts, fetchStoryViewCounts, storyAgo, storyPath, type Story } from "../../lib/stories"
import StoryViewer from "../stories/StoryViewer"

// Historias de 24 horas en /mi-club (28/11/2026, supabase/142). El local hace o elige una foto, le pone una frase si
// quiere y se publica al momento: sale en su ficha, en la portada y con un anillo en el mapa durante 24 horas.
// La foto se comprime en el móvil antes de subirla (menos de 400 KB) para no llenar el almacenamiento.

const STORY_IMAGE = { maxSide: 1440, quality: 0.8, keepUnderBytes: 400 * 1024 }

export default function OwnerStories({ clubId, name, image }: { clubId: number; name: string; image: string | null }) {
  const { t } = useLanguage()
  const [stories, setStories] = useState<Story[]>([])
  const [caption, setCaption] = useState("")
  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState<number | null>(null)
  const input = useRef<HTMLInputElement>(null)

  // 04/12/2026: cuántos «me gusta» lleva cada historia (SQL 154). Solo lo ve el dueño (y el admin).
  const [likes, setLikes] = useState<Map<number, number>>(new Map())
  // 13/12/2026: cuántas personas distintas ha visto cada historia (SQL 171). null = aún no se sabe (o falta el SQL): no se pinta.
  const [views, setViews] = useState<Map<number, number> | null>(null)
  const load = useCallback(
    () =>
      fetchClubStories(clubId).then((list) => {
        setStories(list)
        fetchStoryLikeCounts(list.map((s) => s.id)).then(setLikes)
        fetchStoryViewCounts(clubId).then(setViews)
      }),
    [clubId],
  )
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    cleanupExpiredStories(clubId).catch(() => {})
  }, [clubId])

  const full = stories.length >= STORY_MAX_ACTIVE

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setBusy(true)
    try {
      const prepared = await prepareImageForUpload(file, STORY_IMAGE)
      // El almacenamiento solo acepta JPG, WebP o PNG de hasta 1 MB (p. ej. una foto HEIC que el navegador no sabe leer, no).
      if (!/^image\/(jpeg|webp|png)$/.test(prepared.contentType) || prepared.blob.size > 1024 * 1024) {
        toast(t("ownerPortal.storyBadFile"), 6000)
        return
      }
      const path = `${clubId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${prepared.ext}`
      const { error: upErr } = await supabase.storage.from(STORY_BUCKET).upload(path, prepared.blob, { contentType: prepared.contentType })
      if (upErr) throw upErr
      const { data } = supabase.storage.from(STORY_BUCKET).getPublicUrl(path)
      const { error } = await supabase.from("club_stories").insert({ club_id: clubId, image_url: data.publicUrl, caption: caption.trim() || null })
      if (error) {
        await supabase.storage.from(STORY_BUCKET).remove([path])
        throw error
      }
      setCaption("")
      toast(t("ownerPortal.storyPublished"), 3000)
      load()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message || err)
      toast(msg.includes("too_many") ? t("ownerPortal.storyMax") : `${t("ownerPortal.storyError")}: ${msg}`, 5000)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (s: Story) => {
    if (!window.confirm(t("ownerPortal.storyDeleteConfirm"))) return
    const { error } = await supabase.from("club_stories").delete().eq("id", s.id)
    if (error) return toast(`${t("ownerPortal.storyError")}: ${error.message}`, 5000)
    const path = storyPath(s.image_url)
    if (path) await supabase.storage.from(STORY_BUCKET).remove([path])
    load()
  }

  return (
    <div className="rounded-[22px] border border-white/10 bg-surface p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-bold text-ink">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-[conic-gradient(from_210deg,#ff4fa3,#ff9a3c,#ffd24a,#7c5cff,#ff4fa3)] text-white">
          <Camera size={16} aria-hidden="true" />
        </span>
        {t("ownerPortal.storiesTitle")}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-zinc-300">{t("ownerPortal.storiesDesc")}</p>

      {stories.length > 0 && (
        <ul className="scroll-x-thin -mx-1 mt-4 flex gap-2.5 overflow-x-auto px-1 pb-1">
          {stories.map((s, i) => (
            <li key={s.id} className="relative w-24 shrink-0">
              <button type="button" onClick={() => setViewing(i)} className="block aspect-[9/16] w-24 overflow-hidden rounded-xl ring-1 ring-white/15">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.image_url} alt={s.caption || ""} className="h-full w-full object-cover" />
              </button>
              <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-zinc-400">
                <span>{storyAgo(s.created_at, t)}</span>
                {views && (
                  <span className="inline-flex items-center gap-0.5 text-zinc-300" aria-label={t("ownerPortal.storyViews").replace("{n}", String(views.get(s.id) || 0))}>
                    <Eye size={11} aria-hidden="true" />
                    {views.get(s.id) || 0}
                  </span>
                )}
                {(likes.get(s.id) || 0) > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-zinc-300" aria-label={t("ownerPortal.storyLikes").replace("{n}", String(likes.get(s.id)))}>
                    <Heart size={11} className="fill-[#ff4f7a] text-[#ff4f7a]" aria-hidden="true" />
                    {likes.get(s.id)}
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={() => remove(s)}
                aria-label={t("ownerPortal.storyDelete")}
                className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white backdrop-blur"
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {full ? (
        <p className="mt-4 text-sm text-zinc-400">{t("ownerPortal.storyMax")}</p>
      ) : (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value.slice(0, 90))}
            placeholder={t("ownerPortal.storyCaptionPh")}
            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-base text-ink outline-none transition placeholder:text-zinc-500 focus:border-brand focus:bg-white/[0.06]"
          />
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-strong disabled:opacity-50"
          >
            <Camera size={16} aria-hidden="true" /> {busy ? t("ownerPortal.storyUploading") : t("ownerPortal.storyUpload")}
          </button>
          <input ref={input} type="file" accept="image/*" className="hidden" onChange={onFile} />
        </div>
      )}

      {viewing !== null && stories.length > 0 && (
        <StoryViewer
          groups={[{ club: { id: clubId, name, slug: null, image }, stories }]}
          startStory={Math.min(viewing, stories.length - 1)}
          onClose={() => setViewing(null)}
          showListingLink={false}
        />
      )}
    </div>
  )
}
