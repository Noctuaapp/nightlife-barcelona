"use client"

import { useRef, useState } from "react"
import { ImageOff } from "lucide-react"
import { supabase } from "../../lib/supabase"
import { cityOfClub } from "../../lib/cities"
import { useAdminCity } from "./AdminCity"
import { toast } from "../ui/Toast"
import { BTN_GHOST, BTN_PRIMARY } from "./ui"

// «Fotos de portada pequeñas» (17/12/2026). Las fotos de portada que miden menos de 800 px por el lado largo se ven pixeladas
// en las tarjetas de la portada y en la ficha, sobre todo en el móvil. Esto las busca entre los locales visibles mirando el
// tamaño real de cada foto en el navegador (de 6 en 6) y las lista, de la más pequeña a la más grande, con un enlace para
// cambiarla. No cambia nada.
const MIN_SIDE = 800
const PARALLEL = 6

type Row = { id: number; name: string; image: string; w: number; h: number }

function measure(url: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const img = new Image()
    const timer = window.setTimeout(() => resolve(null), 15000)
    img.onload = () => { window.clearTimeout(timer); resolve({ w: img.naturalWidth, h: img.naturalHeight }) }
    img.onerror = () => { window.clearTimeout(timer); resolve(null) }
    img.src = url
  })
}

export default function SmallPhotos() {
  const [city] = useAdminCity()
  const [running, setRunning] = useState(false)
  const [checked, setChecked] = useState(0)
  const [total, setTotal] = useState(0)
  const [small, setSmall] = useState<Row[]>([])
  const stopRef = useRef(false)

  const run = async () => {
    setRunning(true)
    setSmall([])
    setChecked(0)
    stopRef.current = false
    const { data, error } = await supabase.from("clubs").select("id, name, image, city, latitude, longitude").eq("hidden", false).not("image", "is", null).order("id").limit(3000)
    if (error) {
      toast("No se han podido leer los locales: " + error.message, 5000)
      setRunning(false)
      return
    }
    type C = { id: number; name: string; image: string | null; city: string | null; latitude: number | null; longitude: number | null }
    const list = ((data || []) as C[]).filter((c) => (c.image || "").startsWith("http") && cityOfClub(c) === city)
    setTotal(list.length)
    let next = 0
    const worker = async () => {
      while (!stopRef.current && next < list.length) {
        const c = list[next++]
        const size = await measure(c.image as string)
        setChecked((n) => n + 1)
        if (size && Math.max(size.w, size.h) < MIN_SIDE) {
          setSmall((prev) => [...prev, { id: c.id, name: c.name, image: c.image as string, ...size }].sort((a, b) => Math.max(a.w, a.h) - Math.max(b.w, b.h)))
        }
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker))
    setRunning(false)
  }

  return (
    <section className="mb-9">
      <div className="mb-4 border-b border-white/10 pb-2.5">
        <h2 className="text-[15px] font-extrabold tracking-tight text-white">Fotos de portada pequeñas</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-300/80">
          Lista los locales visibles cuya foto de portada mide menos de {MIN_SIDE} px: son las que se ven pixeladas en la portada y en
          la ficha. Para que se vean bien, sube una de al menos 1200 px. No cambia nada solo.
        </p>
      </div>
      <div className="ui-card p-5">
        <div className="flex flex-wrap items-center gap-3">
          {running ? (
            <button type="button" className={BTN_GHOST} onClick={() => { stopRef.current = true }}>Parar</button>
          ) : (
            <button type="button" className={BTN_PRIMARY} onClick={() => void run()}>
              <ImageOff size={15} aria-hidden /> Buscar fotos pequeñas
            </button>
          )}
          {total > 0 && (
            <p className="text-xs text-zinc-300/80">
              {checked} de {total} revisadas · {small.length} pequeñas{running ? " · revisando…" : ""}
            </p>
          )}
        </div>
        {small.length > 0 && (
          <ul className="mt-4 divide-y divide-white/10">
            {small.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura del admin: se ve la foto tal cual */}
                <img src={r.image} alt="" className="h-12 w-16 shrink-0 rounded-md object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{r.name}</p>
                  <p className="text-xs text-zinc-300/80">{r.w} × {r.h} px</p>
                </div>
                <a className={BTN_GHOST} href={`/admin?edit=${r.id}`}>Cambiar foto</a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
