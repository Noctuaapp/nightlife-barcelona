// Fotos subidas desde el móvil (25/10/2026).
//
// Una foto de la cámara de un móvil pesa 3–12 MB y mide 4000 px o más. Subida tal cual, la ficha
// tarda muchísimo en cargar con datos móviles y la portada se ve a trozos. Además, algunas salen
// giradas (el giro va en los metadatos EXIF, que no todos los sitios respetan).
//
// Antes de subirla, se redimensiona a 2000 px como máximo por el lado largo, se endereza según el
// EXIF y se guarda como JPEG de buena calidad (unos 300–600 KB). Si el navegador no puede leer la
// foto (p. ej. HEIC en Android) se sube la original, como antes: nunca se bloquea una subida.

const MAX_SIDE = 2000
const QUALITY = 0.86

export type PreparedImage = { blob: Blob; ext: string; contentType: string }

export type PrepareOptions = {
  /** Lado largo máximo en px (por defecto 2000). */
  maxSide?: number
  /** Calidad JPEG 0–1 (por defecto 0.86). */
  quality?: number
  /** Por debajo de este peso (y sin tener que reducirla) se sube la original. Por defecto 900 KB. */
  keepUnderBytes?: number
  /** Si es true, solo se sube la original cuando ya es JPEG; WebP/PNG se pasan siempre a JPEG. */
  jpegOnly?: boolean
}

// Portada de un club (26/11/2026). Es la foto que sale al compartir el enlace por WhatsApp,
// Telegram, etc. WhatsApp no muestra la vista previa si la imagen pesa demasiado (la de Sabor
// Cubano, 498 KB, no salía). 1600 px y calidad 0.8 la dejan en unos 150–250 KB y en pantalla
// se ve igual. Cualquier foto de más de 300 KB se recomprime, aunque ya sea pequeña de tamaño.
// Además, siempre en JPEG: WhatsApp no siempre enseña la vista previa si la foto es WebP.
export const COVER_IMAGE: PrepareOptions = { maxSide: 1600, quality: 0.8, keepUnderBytes: 300 * 1024, jpegOnly: true }

// Foto de perfil (04/12/2026): se ve como mucho a 80 px, así que 600 px sobran y pesa unos 60–120 KB.
export const AVATAR_IMAGE: PrepareOptions = { maxSide: 600, quality: 0.85, keepUnderBytes: 250 * 1024 }

export async function prepareImageForUpload(file: File, opts: PrepareOptions = {}): Promise<PreparedImage> {
  const maxSide = opts.maxSide ?? MAX_SIDE
  const quality = opts.quality ?? QUALITY
  const keepUnder = opts.keepUnderBytes ?? 900 * 1024
  const original: PreparedImage = {
    blob: file,
    ext: (file.name.split(".").pop() || "jpg").toLowerCase(),
    contentType: file.type || "image/jpeg",
  }
  // GIF (animaciones) y SVG se suben tal cual.
  if (/gif|svg/i.test(file.type)) return original
  if (typeof window === "undefined" || typeof createImageBitmap !== "function") return original

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    // Pequeña y ligera ya: no se toca (evita perder calidad para nada).
    if (scale === 1 && file.size < keepUnder && (opts.jpegOnly ? /jpe?g/i : /jpe?g|webp|png/i).test(file.type)) {
      bitmap.close?.()
      return original
    }
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext("2d")
    if (!ctx) return original
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close?.()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
    if (!blob || blob.size === 0) return original
    // Si por lo que sea sale más pesada que la original (foto ya muy comprimida), se queda la original.
    if (blob.size >= file.size && scale === 1 && !(opts.jpegOnly && !/jpe?g/i.test(file.type))) return original
    return { blob, ext: "jpg", contentType: "image/jpeg" }
  } catch {
    return original
  }
}

export function uploadFileName(prefix: string, ext: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
}

// Carpeta de cada foto según la ficha a la que pertenece (club/12/..., event/40/...). Supabase
// solo deja subir ahí al admin o al dueño de esa ficha (supabase/30_etiquetas_y_duenos.sql).
const FOLDER: Record<string, string> = {
  clubs: "club",
  events: "event",
  club_events: "club_event",
  club_sessions: "club_session",
}

export function ownerFolder(table: string, id: number | string): string {
  return `${FOLDER[table] || table}/${id}`
}
