import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { isAdminRequest } from "@/lib/adminAuth"
import { geocodeAddress, hasStreetNumber, metersBetween } from "@/lib/geocodeAddress"

export const dynamic = "force-dynamic"
export const maxDuration = 30

// «Revisar ubicaciones» (Herramientas, 14/12/2026): compara el punto guardado de cada local con su dirección en OpenStreetMap,
// de 10 en 10 (Nominatim pide 1 petición por segundo). Solo informa: no cambia nada. Desde la lista, el admin decide qué
// punto mover con «Mover a la dirección» (/api/venue-location), uno a uno.
const BATCH = 10
const FAR_M = 60 // a partir de aquí, el punto ya no está en la puerta

export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  const after = Math.max(0, Number(new URL(req.url).searchParams.get("after")) || 0)

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase
    .from("clubs")
    .select("id, name, slug, address, city, latitude, longitude, hidden")
    .gt("id", after)
    .not("address", "is", null)
    .not("latitude", "is", null)
    .order("id", { ascending: true })
    .limit(BATCH)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const rows = (data || []) as { id: number; name: string; slug: string | null; address: string | null; city: string | null; latitude: number; longitude: number; hidden: boolean | null }[]

  const far: { id: number; name: string; slug: string | null; address: string; hidden: boolean; meters: number; from: { lat: number; lng: number }; to: { lat: number; lng: number } }[] = []
  let skipped = 0
  for (const [i, r] of rows.entries()) {
    const address = String(r.address || "").trim()
    if (!hasStreetNumber(address)) { skipped++; continue }
    if (i > 0) await new Promise((res) => setTimeout(res, 1100))
    let hit = null
    try {
      hit = await geocodeAddress(address, r.city)
    } catch {
      return NextResponse.json({ error: "El buscador de direcciones no responde. Prueba en un rato." }, { status: 502 })
    }
    if (!hit || !hit.precise) { skipped++; continue }
    const from = { lat: Number(r.latitude), lng: Number(r.longitude) }
    const meters = metersBetween(from, hit)
    if (meters > FAR_M) far.push({ id: r.id, name: r.name, slug: r.slug, address, hidden: !!r.hidden, meters, from, to: { lat: hit.lat, lng: hit.lng } })
  }
  return NextResponse.json({
    checked: rows.length,
    skipped,
    far,
    nextAfter: rows.length === BATCH ? rows[rows.length - 1].id : null,
  })
}
