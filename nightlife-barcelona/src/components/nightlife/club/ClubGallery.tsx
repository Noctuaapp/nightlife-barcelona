"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Image from "../../ui/SafeImage" // <Image> que nunca deja una foto rota
import PosterImage from "../../ui/PosterImage"
import Icon from "../../ui/Icon"
import { useLanguage } from "../../../context/LanguageContext"
import { useCanEdit } from "../../admin/EditAccess"
import { useClubPlan } from "../../../lib/clubPlan"
import { supabase } from "../../../lib/supabase"
import { toast } from "../../ui/Toast"
import { touchCache, currentPagePaths } from "../../../lib/touchCache"
import { ownerFolder, prepareImageForUpload, uploadFileName } from "../../../lib/compressImage"

// Galería de fotos de la ficha: mosaico en escritorio, carrusel en móvil y visor a pantalla
// completa. Todas las fotos pasan por next/image (tamaño adaptado a la pantalla y formato moderno).
//
// `edit` (opcional): si se pasa y eres admin, añade debajo una tira para subir, quitar y reordenar
// fotos directamente desde la ficha pública (sin ir a /admin). La portada (`heroField`, por
// defecto "image") y la galería (`gallery`) son dos columnas distintas en la base de datos, pero
// aquí se tratan como una sola lista: la primera foto de la tira ES la portada, así que arrastrar
// una foto al principio la convierte de verdad en la portada (la antigua pasa a la galería).
type GalleryEdit = { table: string; id: number; bucket: string; gallery: string[]; heroField?: string }

// compact: la galería sube justo bajo los datos prácticos de la ficha (menos margen inferior).
// dense (03/11/2026, ficha de club rediseñada): fotos más pequeñas (tira de miniaturas en el móvil, mosaico
// más bajo en escritorio) y título más discreto, para que la galería no ocupe media pantalla.
export default function ClubGallery({
  images,
  name,
  edit,
  compact = false,
  dense = false,
  coverAbove = false,
  hero = false,
  strip = false,
  posterFit = false,
  backdrop = false,
  manage = false,
  mosaic = false,
  fallback,
}: {
  images: string[]
  name: string
  edit?: GalleryEdit
  compact?: boolean
  dense?: boolean
  // La ficha ya enseña la primera foto (la portada) en grande arriba: el mosaico y el carrusel empiezan en la segunda, para
  // que la portada no salga repetida justo debajo (19/11/2026). La tira de gestión del admin y el visor siguen llevando todas.
  coverAbove?: boolean
  // hero (28/11/2026): la portada de la ficha, grande, con el botón «Ver las N fotos» y, para el admin, la tira de gestión.
  // Sustituye a la portada pequeña con fondo desenfocado («que se vean más grandes las imágenes»).
  hero?: boolean
  // Foto de relleno si el local no tiene ninguna (solo en modo hero).
  fallback?: string
  // strip (28/11/2026): la sección «Fotos» más abajo en la ficha, con las demás fotos en grande.
  strip?: boolean
  // posterFit (05/12/2026, fichas de evento): si la portada es un cartel vertical, se ve entero sobre su propia imagen
  // desenfocada en vez de cortarse (ui/PosterImage).
  posterFit?: boolean
  // Ficha «cine» (11/12/2026):
  //   backdrop: la portada llena el hueco que le da la ficha (position: absolute), detrás del nombre; al tocarla se abre el visor.
  //   manage: solo la tira de gestión de fotos (admin o dueño), que va debajo de la portada.
  //   mosaic: la sección «Fotos» con una grande y las demás alrededor, desde la segunda foto, y «Ver las N».
  backdrop?: boolean
  manage?: boolean
  mosaic?: boolean
}) {
  const { t } = useLanguage()
  const isAdmin = useCanEdit() // admin, o el dueño de esta ficha
  // Tope de fotos del plan del local cuando la mira su dueño (07/12/2026, supabase/165). Fuera de la ficha de un club, sin tope.
  const plan = useClubPlan()
  const router = useRouter()
  const [open, setOpen] = useState<number | null>(null)
  const [uploading, setUploading] = useState(false)
  // La ficha es ISR (tarda en regenerarse): no esperamos a que vuelva a buscar los datos para
  // reflejar lo que se acaba de subir, quitar o reordenar, se enseña ya mismo con lo guardado.
  const [photosOverride, setPhotosOverride] = useState<string[] | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const canManage = !!edit && isAdmin
  const heroField = edit?.heroField || "image"
  // Encima de qué foto está el dedo/ratón mientras se arrastra — antes solo había feedback de
  // la que se estaba moviendo (dragIndex), no de dónde iba a caer.
  const [overIndex, setOverIndex] = useState<number | null>(null)

  // `images` llega como [portada, ...galería]. Si se gestiona aquí, se reconstruye igual a partir
  // de `edit` (que lleva el dato crudo de cada columna) para poder escribir luego en las dos.
  // `Array.from(new Set(...))` quita duplicados (p.ej. si la portada quedó repetida también
  // dentro de la galería), que si no rompían el listado de miniaturas de abajo (claves repetidas).
  const basePhotos = edit ? (Array.from(new Set([images[0], ...edit.gallery].filter(Boolean))) as string[]) : images
  // Quien solo mira ve la lista sin repetidas: las fichas que rellenó Google guardan la portada también como primera foto de
  // la galería (338 locales), y salía dos veces seguidas (19/11/2026).
  const publicPhotos = Array.from(new Set(images.filter(Boolean)))
  const displayImages = canManage ? (photosOverride ?? basePhotos) : publicPhotos
  // Lo que se pinta en el mosaico y el carrusel; el índice de cada foto en el visor es su posición aquí + tileOffset.
  const tileOffset = coverAbove && displayImages.length > 1 ? 1 : 0
  const tiles = displayImages.slice(tileOffset)

  const stripRef = useRef<HTMLDivElement | null>(null)
  const go = (delta: number) => setOpen((i) => (i === null ? null : (i + delta + displayImages.length) % displayImages.length))

  // Visor a pantalla completa: deslizar el dedo a izquierda/derecha cambia de foto (05/11/2026; antes solo
  // se podía con las flechas, y en el móvil el gesto no hacía nada). Cuenta como deslizar si el movimiento
  // es sobre todo horizontal y de más de 45 px; un toque normal o un gesto vertical no hacen nada.
  const swipeStart = useRef<{ x: number; y: number } | null>(null)
  const onSwipeStart = (e: React.TouchEvent) => {
    const p = e.touches[0]
    swipeStart.current = e.touches.length === 1 && p ? { x: p.clientX, y: p.clientY } : null
  }
  const onSwipeEnd = (e: React.TouchEvent) => {
    const s = swipeStart.current
    swipeStart.current = null
    const p = e.changedTouches[0]
    if (!s || !p) return
    const dx = p.clientX - s.x
    const dy = p.clientY - s.y
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.3) return
    go(dx < 0 ? 1 : -1)
  }

  // Teclado en el visor: flechas para cambiar de foto y Esc para cerrar.
  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null)
      else if (e.key === "ArrowRight") go(1)
      else if (e.key === "ArrowLeft") go(-1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, displayImages.length])

  // En modo «hero» se pinta siempre (05/12/2026): con una sola foto (lo normal en un evento) la portada no salía para el
  // público, porque esta salida, pensada para la galería de abajo, iba antes que la portada.
  if (displayImages.length < 2 && !canManage && !hero && !backdrop) return null

  // Guarda la lista completa reordenada: la posición 0 pasa a ser la portada de verdad (columna
  // `heroField`) y el resto, la galería (columna `gallery`).
  const saveOrder = async (next: string[]) => {
    if (!edit) return
    const { error } = await supabase
      .from(edit.table)
      .update({ [heroField]: next[0] || null, gallery: next.length > 1 ? next.slice(1) : null })
      .eq("id", edit.id)
    if (error) {
      toast("Error al guardar: " + error.message)
      return
    }
    setPhotosOverride(next)
    // Sin esto, la ficha pública seguía enseñando las fotos viejas hasta 5 minutos.
    touchCache(currentPagePaths(window.location.pathname))
    router.refresh()
  }

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!edit) return
    // `e.target.files` es una lista EN VIVO ligada al campo: en Chrome, vaciar el campo con
    // `e.target.value = ""` también vacía esa lista, aunque se haya guardado antes en una
    // variable — así que si se hace el `.value = ""` antes de leer los archivos de verdad (o
    // guardando solo la referencia, no una copia), para cuando se comprueba cuántos hay, ya son
    // 0. Por eso antes "no pasaba nada" al elegir foto: el archivo se descartaba a sí mismo, sin
    // ningún error que capturar. Aquí se copian los archivos a una lista propia (`Array.from`)
    // ANTES de tocar `.value`, así sobreviven a que el campo se vacíe justo después.
    const picked = e.target.files ? Array.from(e.target.files) : []
    e.target.value = ""
    if (picked.length === 0) return
    // Si el plan del local tiene tope de fotos, se suben solo las que caben (la portada no cuenta).
    const room = plan.room(Math.max(0, displayImages.length - 1))
    const files = room === Infinity ? picked : picked.slice(0, room)
    if (files.length < picked.length) toast(t("ownerPortal.planPhotosMax").replace("{n}", String(plan.maxPhotos ?? 0)), 5000)
    if (files.length === 0) return
    setUploading(true)
    const urls: string[] = []
    let firstError: string | null = null
    // Antes, si upload() lanzaba una excepción (red caída, CORS, bucket mal configurado...) en
    // vez de devolver un error normal, no había try/catch que lo recogiera: la función se
    // paraba a medias, "uploading" se quedaba en true para siempre y el botón "+ Añadir" quedaba
    // inservible sin ningún aviso — exactamente "como si no reaccionase" en todos los intentos
    // siguientes de esa visita. Además, un fallo normal (p. ej. de permisos) se ignoraba en
    // silencio (continue) sin decir por qué. Ahora cualquier fallo se muestra y el botón
    // siempre se reactiva.
    try {
      for (const file of files) {
        // Redimensionada y enderezada antes de subir (ver lib/compressImage): las fotos del móvil
        // pesaban varios MB y la galería tardaba una eternidad en cargar con datos.
        const prepared = await prepareImageForUpload(file)
        const fileName = `${ownerFolder(edit.table, edit.id)}/${uploadFileName("inline", prepared.ext)}`
        const { error } = await supabase.storage
          .from(edit.bucket)
          .upload(fileName, prepared.blob, { contentType: prepared.contentType, cacheControl: "31536000" })
        if (error) {
          if (!firstError) firstError = error.message
          continue
        }
        const { data } = supabase.storage.from(edit.bucket).getPublicUrl(fileName)
        urls.push(data.publicUrl)
      }
    } catch (err) {
      if (!firstError) firstError = err instanceof Error ? err.message : String(err)
    } finally {
      setUploading(false)
    }
    if (urls.length === 0) {
      toast(firstError ? "No se pudo subir ninguna foto: " + firstError : "No se pudo subir ninguna foto", 6000)
      return
    }
    if (firstError) toast("Alguna foto no se pudo subir: " + firstError, 6000)
    await saveOrder([...displayImages, ...urls])
  }

  const removePhoto = (url: string) => {
    if (displayImages.length <= 1) return // siempre tiene que quedar al menos una foto de portada
    saveOrder(displayImages.filter((u) => u !== url))
  }

  const reorderPhoto = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= displayImages.length || to >= displayImages.length) return
    const next = [...displayImages]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    saveOrder(next)
  }

  // Arrastrar para reordenar con Pointer Events en vez del Drag and Drop nativo de HTML5: ese
  // API no funciona con el dedo en móvil (solo con ratón), así que en el teléfono la tira de
  // fotos no reaccionaba al deslizar. Pointer Events sí funciona igual con ratón y con el dedo.
  const handlePointerDown = (i: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    // El botón ✕ de quitar foto vive dentro de la misma miniatura: si el dedo/clic empieza ahí,
    // no se arranca un arrastre (si no, nunca se podía quitar una foto en el móvil).
    if ((e.target as HTMLElement).closest("button")) return
    setDragIndex(i)
    setOverIndex(i)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragIndex === null) return
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
    const thumb = el?.closest<HTMLElement>("[data-photo-index]")
    if (!thumb) return
    const idx = parseInt(thumb.dataset.photoIndex || "", 10)
    if (!isNaN(idx)) setOverIndex(idx)
  }

  const endDrag = () => {
    if (dragIndex !== null && overIndex !== null) reorderPhoto(dragIndex, overIndex)
    setDragIndex(null)
    setOverIndex(null)
  }

  const adminStrip = canManage && (
        <div className={displayImages.length >= 2 ? "mt-5" : ""}>
          <p className="mb-2 text-xs font-semibold text-zinc-400">Todas las fotos (solo tú lo ves). Arrastra para reordenar; la primera es la portada. ✕ para quitar.</p>
          <div className="flex flex-wrap gap-3">
            {displayImages.map((url, i) => (
              <div
                key={url + i}
                data-photo-index={i}
                onPointerDown={handlePointerDown(i)}
                onPointerMove={handlePointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                style={{ touchAction: "none" }}
                className={`group relative h-20 w-20 shrink-0 cursor-move select-none overflow-hidden rounded-xl border transition ${
                  dragIndex === i ? "border-purple-400 opacity-50" : overIndex === i && dragIndex !== null ? "border-purple-400" : "border-white/10"
                }`}
              >
                <Image src={url} alt="" fill sizes="80px" className="pointer-events-none object-cover" />
                {i === 0 && (
                  <span className="absolute bottom-0 left-0 right-0 bg-black/70 py-0.5 text-center text-[10px] font-bold text-white">Portada</span>
                )}
                {displayImages.length > 1 && (
                  <button
                    onClick={() => removePhoto(url)}
                    className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white transition sm:h-6 sm:w-6 sm:opacity-0 sm:group-hover:opacity-100"
                    aria-label="Quitar foto"
                  >
                    <Icon name="close" className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
            {plan.room(Math.max(0, displayImages.length - 1)) > 0 ? (
              <label className="flex h-20 w-20 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/20 text-center text-xs font-bold text-zinc-400 transition hover:border-purple-400/50 hover:text-white">
                {uploading ? "Subiendo…" : "📷 Añadir"}
                <input type="file" accept="image/*" multiple className="sr-only" disabled={uploading} onChange={addPhotos} />
              </label>
            ) : (
              <p className="flex h-20 w-28 shrink-0 items-center justify-center rounded-xl border border-dashed border-white/15 px-2 text-center text-[11px] font-semibold leading-snug text-zinc-400">
                🔒 {t("ownerPortal.planPhotosMax").replace("{n}", String(plan.maxPhotos ?? 0))}
              </p>
            )}
          </div>
        </div>
      )

  const viewer = open !== null && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(null)}
          onTouchStart={onSwipeStart}
          onTouchEnd={onSwipeEnd}
          style={{ touchAction: "pan-y" }}
          className="fixed inset-0 z-[100] flex select-none items-center justify-center overscroll-contain bg-black/95 p-4"
        >
          <button onClick={() => setOpen(null)} className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white" aria-label={t("clubPage.close")}>
            <Icon name="close" className="h-5 w-5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              go(-1)
            }}
            className="absolute left-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white sm:left-8"
            aria-label={t("clubPage.prev")}
          >
            <Icon name="arrow" className="h-5 w-5 rotate-180" />
          </button>
          <div className="relative h-[80vh] w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <Image src={displayImages[open]} alt={name} fill sizes="100vw" className="object-contain" />
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation()
              go(1)
            }}
            className="absolute right-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white sm:right-8"
            aria-label={t("clubPage.next")}
          >
            <Icon name="arrow" className="h-5 w-5" />
          </button>
        </div>
      )

  if (backdrop) {
    const cover = displayImages[0] || fallback
    if (!cover) return null
    return (
      <>
        <button
          type="button"
          onClick={() => displayImages.length > 0 && setOpen(0)}
          className="absolute inset-0 block h-full w-full overflow-hidden"
          aria-label={`${t("clubPage.openPhoto")} 1`}
          tabIndex={displayImages.length > 0 ? 0 : -1}
        >
          {posterFit ? (
            <PosterImage src={cover} alt={name} priority sizes="100vw" />
          ) : (
            <Image src={cover} alt={name} fill priority sizes="100vw" className="object-cover" />
          )}
        </button>
        {viewer}
      </>
    )
  }

  if (manage) return adminStrip ? <div>{adminStrip}{viewer}</div> : null

  if (mosaic) {
    if (tiles.length === 0 || displayImages.length < 2) return null
    const shownM = tiles.slice(0, 3)
    const shownD = tiles.slice(0, 5)
    // Rejilla del ordenador (4 columnas): la primera, 2×2; las demás rellenan sin dejar huecos según cuántas haya.
    const dClass = (i: number, n: number) =>
      i === 0 ? "lg:col-span-2 lg:row-span-2" : n === 2 ? "lg:col-span-2 lg:row-span-2" : n === 3 ? "lg:col-span-2" : n === 4 && i === 1 ? "lg:col-span-2" : ""
    // Móvil (2 columnas): la primera ocupa dos filas; con solo dos, la segunda también.
    const mClass = (i: number, n: number) => (i === 0 || n === 2 ? "row-span-2" : "")
    return (
      <section aria-labelledby="cine-photos-title">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="cine-photos-title" className="cine-st">{t("clubPage.gallery")}</h2>
          <button type="button" onClick={() => setOpen(tileOffset)} className="shrink-0 text-[13px] font-bold text-[#f5a54a] hover:underline lg:text-sm">
            {t("clubPage.allPhotos").replace("{n}", String(displayImages.length))}
          </button>
        </div>
        {tiles.length === 1 ? (
          <button type="button" onClick={() => setOpen(tileOffset)} className="relative mt-4 block h-56 w-full overflow-hidden rounded-[22px] lg:mt-[18px] lg:h-80" aria-label={`${t("clubPage.openPhoto")} ${1 + tileOffset}`}>
            <Image src={tiles[0]} alt={`${name} ${1 + tileOffset}`} fill sizes="(max-width: 1024px) 100vw, 800px" className="object-cover" />
          </button>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 grid-rows-[110px_110px] gap-1.5 overflow-hidden rounded-[22px] lg:hidden">
              {shownM.map((src, i) => (
                <button key={src + i} type="button" onClick={() => setOpen(i + tileOffset)} className={`relative overflow-hidden ${mClass(i, shownM.length)}`} aria-label={`${t("clubPage.openPhoto")} ${i + 1 + tileOffset}`}>
                  <Image src={src} alt={`${name} ${i + 1 + tileOffset}`} fill sizes="50vw" className="object-cover" />
                </button>
              ))}
            </div>
            <div className="mt-[18px] hidden auto-rows-[150px] grid-cols-4 gap-2 overflow-hidden rounded-[22px] lg:grid">
              {shownD.map((src, i) => (
                <button key={src + i} type="button" onClick={() => setOpen(i + tileOffset)} className={`group relative overflow-hidden ${dClass(i, shownD.length)}`} aria-label={`${t("clubPage.openPhoto")} ${i + 1 + tileOffset}`}>
                  <Image src={src} alt={`${name} ${i + 1 + tileOffset}`} fill sizes={i === 0 ? "420px" : "220px"} className="object-cover transition duration-300 group-hover:scale-[1.03]" />
                </button>
              ))}
            </div>
          </>
        )}
        {viewer}
      </section>
    )
  }

  if (hero) {
    const photos = displayImages.length ? displayImages : fallback ? [fallback] : []
    const real = displayImages.length > 0
    const cover = photos[0]
    return (
      <section aria-label={t("clubPage.gallery")}>
        {/* Una sola foto, la portada, grande y limpia (28/11/2026, segunda versión): el mosaico con todas las fotos pegadas arriba
            «parecía un pegote». En el móvil va a todo el ancho; en tablet y ordenador, dentro del ancho de la ficha y con las
            esquinas redondeadas. Las demás fotos tienen su propia sección más abajo (modo «strip»). */}
        <div className="relative sm:mx-auto sm:max-w-6xl sm:px-6 sm:pt-5 lg:pt-6">
          {cover && (
            <button
              type="button"
              onClick={() => real && setOpen(0)}
              className="group relative block h-[54vh] max-h-[480px] min-h-[320px] w-full overflow-hidden bg-surface sm:h-[420px] sm:max-h-none sm:min-h-0 sm:rounded-[24px] sm:ring-1 sm:ring-white/10 lg:h-[500px]"
              aria-label={`${t("clubPage.openPhoto")} 1`}
            >
              {posterFit ? (
                <PosterImage src={cover} alt={name} priority sizes="(max-width: 640px) 100vw, 1150px" className="transition duration-500 group-hover:scale-[1.015]" />
              ) : (
                <Image src={cover} alt={name} fill priority sizes="(max-width: 640px) 100vw, 1150px" className="object-cover transition duration-500 group-hover:scale-[1.015]" />
              )}
            </button>
          )}
          {real && photos.length > 1 && (
            <button
              type="button"
              onClick={() => setOpen(0)}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-night/80 px-3.5 py-2 text-xs font-bold text-ink ring-1 ring-white/15 backdrop-blur transition hover:bg-night sm:bottom-4 sm:right-10"
            >
              <Icon name="camera" className="h-3.5 w-3.5" />
              {t("clubPage.allPhotos").replace("{n}", String(photos.length))}
            </button>
          )}
        </div>

        {adminStrip && <div className="mx-auto mt-4 max-w-6xl px-4 sm:px-6">{adminStrip}</div>}
        {viewer}
      </section>
    )
  }

  // Sección «Fotos» de la ficha (28/11/2026): una tira de fotos grandes y verticales que se pasan con el dedo (en ordenador, tres a
  // la vez y flechas). Empieza en la segunda foto, porque la primera ya es la portada.
  if (strip) {
    if (tiles.length === 0 || displayImages.length < 2) return null
    const scrollBy = (dir: 1 | -1) => {
      const el = stripRef.current
      if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: "smooth" })
    }
    return (
      <section aria-label={t("clubPage.gallery")}>
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-lg font-bold tracking-tight text-ink sm:text-xl">
            {t("clubPage.gallery")} <span className="font-semibold text-zinc-400">· {displayImages.length}</span>
          </h2>
          {tiles.length > 3 && (
            <div className="hidden gap-2 sm:flex">
              <button type="button" onClick={() => scrollBy(-1)} aria-label={t("clubPage.prev")} className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.07] text-white ring-1 ring-white/10 transition hover:bg-white/[0.12]">
                <Icon name="arrow" className="h-4 w-4 rotate-180" />
              </button>
              <button type="button" onClick={() => scrollBy(1)} aria-label={t("clubPage.next")} className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.07] text-white ring-1 ring-white/10 transition hover:bg-white/[0.12]">
                <Icon name="arrow" className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
        <div ref={stripRef} className="scrollbar-none -mx-4 mt-3 flex snap-x snap-mandatory scroll-pl-4 gap-3 overflow-x-auto px-4 sm:mx-0 sm:scroll-pl-0 sm:px-0">
          {tiles.map((src, i) => (
            <button
              key={src + i}
              type="button"
              onClick={() => setOpen(i + tileOffset)}
              className="group relative aspect-[4/5] w-[62%] shrink-0 snap-start overflow-hidden rounded-2xl bg-surface ring-1 ring-white/10 sm:w-[calc((100%-24px)/3)]"
              aria-label={`${t("clubPage.openPhoto")} ${i + 1 + tileOffset}`}
            >
              <Image src={src} alt={`${name} ${i + 1 + tileOffset}`} fill sizes="(max-width: 640px) 62vw, 380px" className="object-cover transition duration-300 group-hover:scale-[1.03]" />
            </button>
          ))}
        </div>
        {viewer}
      </section>
    )
  }

  return (
    <section className={`mx-auto max-w-6xl px-4 sm:px-6 ${dense ? "mt-5" : compact ? "mt-8" : "mb-16"}`} aria-label={t("clubPage.gallery")}>
      <h2 className={dense ? "mb-2.5 text-base font-semibold text-ink" : "mb-4 text-lg font-semibold text-ink"}>{t("clubPage.gallery")}</h2>

      {displayImages.length >= 2 && (
        <>
          <div className={`hidden grid-cols-4 grid-rows-2 gap-3 sm:grid ${dense ? "h-[300px]" : "h-[420px]"}`}>
            {tiles.slice(0, 5).map((src, i) => {
              // Con una sola foto ocupa todo el ancho; con dos, mitad y mitad; con más, la primera grande y el resto pequeñas.
              const span = tiles.length === 1 ? "col-span-4 row-span-2" : tiles.length === 2 || i === 0 ? "col-span-2 row-span-2" : ""
              return (
                <button
                  key={src + i}
                  onClick={() => setOpen(i + tileOffset)}
                  className={`group relative overflow-hidden rounded-card ${span}`}
                  aria-label={`${t("clubPage.openPhoto")} ${i + 1 + tileOffset}`}
                >
                  <Image src={src} alt={`${name} ${i + 1 + tileOffset}`} fill sizes={tiles.length === 1 ? "100vw" : span ? "50vw" : "25vw"} className="object-cover" />
                  {i === 4 && tiles.length > 5 && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-lg font-semibold text-white">
                      +{tiles.length - 5}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className={`scrollbar-none -mx-4 flex snap-x snap-mandatory overflow-x-auto px-4 sm:hidden ${dense ? "scroll-pl-4 gap-2" : "gap-3"}`}>
            {tiles.map((src, i) => (
              <button
                key={src + i}
                onClick={() => setOpen(i + tileOffset)}
                className={`relative shrink-0 overflow-hidden ${dense ? "h-[34vw] w-[48vw] snap-start rounded-ctl" : "h-[56vw] w-[78vw] snap-center rounded-card"}`}
                aria-label={`${t("clubPage.openPhoto")} ${i + 1 + tileOffset}`}
              >
                <Image src={src} alt={`${name} ${i + 1 + tileOffset}`} fill sizes={dense ? "48vw" : "78vw"} className="object-cover" />
              </button>
            ))}
          </div>
        </>
      )}

      {adminStrip}
      {viewer}
    </section>
  )
}
