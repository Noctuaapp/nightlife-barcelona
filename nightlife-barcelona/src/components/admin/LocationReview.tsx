"use client"

import { useRef, useState } from "react"
import { MapPin } from "lucide-react"
import { supabase } from "../../lib/supabase"
import { followAddress } from "../../lib/venueLocation"
import { touchCache, clubPaths } from "../../lib/touchCache"
import { createSlug } from "../../lib/slug"
import { toast } from "../ui/Toast"
import { BTN_GHOST, BTN_PRIMARY } from "./ui"

// «Revisar ubicaciones» (14/12/2026): busca locales cuyo punto del mapa no cae en su dirección. Recorre todos los locales de
// 10 en 10 mientras la página está abierta (unos 11 segundos cada tanda) y solo lista los que están a más de 60 m. Nada se mueve
// solo: «Mover a la dirección» lo hace en ese local, y «Ver» abre los dos puntos en Google Maps para comprobarlo antes.
type Far = { id: number; name: string; slug: string | null; address: string; hidden: boolean; meters: number; from: { lat: number; lng: number }; to: { lat: number; lng: number } }

export default function LocationReview() {
  const [running, setRunning] = useState(false)
  const [checked, setChecked] = useState(0)
  const [skipped, setSkipped] = useState(0)
  const [done, setDone] = useState(false)
  const [far, setFar] = useState<Far[]>([])
  const [moving, setMoving] = useState<number | null>(null)
  const stopRef = useRef(false)
  const afterRef = useRef(0)

  const run = async () => {
    setRunning(true)
    stopRef.current = false
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    while (!stopRef.current) {
      const res = await fetch(`/api/admin/check-locations?after=${afterRef.current}`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
      const json = res ? await res.json().catch(() => null) : null
      if (!res?.ok || !json) {
        toast(json?.error || "No se ha podido revisar. Prueba en un rato.", 5000)
        break
      }
      setChecked((n) => n + json.checked)
      setSkipped((n) => n + json.skipped)
      setFar((prev) => [...prev, ...(json.far as Far[])].sort((a, b) => b.meters - a.meters))
      if (json.nextAfter === null) { setDone(true); afterRef.current = 0; break }
      afterRef.current = json.nextAfter
    }
    setRunning(false)
  }

  const move = async (f: Far) => {
    setMoving(f.id)
    const loc = await followAddress("club", f.id)
    setMoving(null)
    if (loc?.moved || (loc && loc.reason === "same")) {
      setFar((prev) => prev.filter((x) => x.id !== f.id))
      touchCache(clubPaths(f.slug || createSlug(f.name)))
      toast(`«${f.name}»: punto movido a su dirección`)
    } else {
      toast(`«${f.name}»: no se ha podido mover. Corrígelo a mano en su ficha.`, 5000)
    }
  }

  return (
    <section className="mb-9">
      <div className="mb-4 border-b border-white/10 pb-2.5">
        <h2 className="text-[15px] font-extrabold tracking-tight text-white">Revisar ubicaciones</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-300/80">
          Compara el punto del mapa de cada local con su dirección (calle y número) y lista los que están a más de 60 m. No cambia nada
          solo. Tarda unos 11 segundos por cada 10 locales: deja la página abierta.
        </p>
      </div>
      <div className="ui-card p-5">
        <div className="flex flex-wrap items-center gap-3">
          {running ? (
            <button type="button" className={BTN_GHOST} onClick={() => { stopRef.current = true }}>Parar</button>
          ) : (
            <button type="button" className={BTN_PRIMARY} onClick={() => void run()}>
              <MapPin size={15} aria-hidden /> {checked > 0 && !done ? "Seguir revisando" : "Revisar ubicaciones"}
            </button>
          )}
          {(checked > 0 || running) && (
            <p className="text-xs text-zinc-300/80">
              {checked} revisados{skipped ? ` · ${skipped} sin número o sin portal en el mapa` : ""} · {far.length} con el punto lejos
              {running ? " · revisando…" : done ? " · terminado" : ""}
            </p>
          )}
        </div>
        {far.length > 0 && (
          <ul className="mt-4 divide-y divide-white/10">
            {far.map((f) => (
              <li key={f.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white">
                    {f.name} {f.hidden && <span className="text-xs font-normal text-zinc-400">(oculto)</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-300/80">{f.address} · a {f.meters >= 1000 ? `${(f.meters / 1000).toFixed(1)} km` : `${f.meters} m`} de su dirección</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <a
                    className={BTN_GHOST}
                    href={`https://www.google.com/maps/dir/?api=1&origin=${f.from.lat},${f.from.lng}&destination=${f.to.lat},${f.to.lng}&travelmode=walking`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Ruta del punto guardado a la dirección"
                  >
                    Ver
                  </a>
                  <button type="button" className={BTN_PRIMARY} disabled={moving === f.id} onClick={() => void move(f)}>
                    {moving === f.id ? "Moviendo…" : "Mover a la dirección"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
