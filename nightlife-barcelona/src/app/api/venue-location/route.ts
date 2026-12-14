import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { ADMIN_EMAIL } from "@/lib/adminAuth"
import { CITIES, cityOfClub } from "@/lib/cities"
import { addressNamesCity, geocodeAddress, hasStreetNumber, metersBetween } from "@/lib/geocodeAddress"

export const dynamic = "force-dynamic"
export const maxDuration = 15

// El punto del mapa sigue a la dirección (14/12/2026). Se llama justo después de guardar una ficha cuya dirección ha cambiado
// (admin y «Mi club»): busca la dirección guardada en OpenStreetMap y, si la encuentra con número de portal, mueve el punto.
// La dirección se lee de la base de datos, no de la petición: nadie puede usar esto para poner un punto cualquiera.
// Pueden llamarlo el admin y el dueño vinculado de ese local o evento.
//
// Respuesta: { moved: true, meters } o { moved: false, reason }, con reason «no_number» (la dirección no tiene número),
// «not_found» (no aparece en el mapa), «imprecise» (solo se encuentra la calle) o «same» (el punto ya estaba ahí).

type Kind = "club" | "event"
const TABLE: Record<Kind, string> = { club: "clubs", event: "events" }

// Nominatim pide como mucho una petición por segundo; y cada cuenta, una llamada cada 3 segundos.
let nextSlot = 0
const lastByUser = new Map<string, number>()

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") || ""
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : ""
  if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const body = (await req.json().catch(() => null)) as { kind?: string; id?: number } | null
  const kind = body?.kind === "event" ? "event" : body?.kind === "club" ? "club" : null
  const id = Number(body?.id)
  if (!kind || !Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "bad_request" }, { status: 400 })

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  const user = userData?.user
  if (userError || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const now = Date.now()
  if (now - (lastByUser.get(user.id) || 0) < 3000) return NextResponse.json({ error: "too_fast" }, { status: 429 })
  lastByUser.set(user.id, now)
  if (lastByUser.size > 5000) lastByUser.clear()

  // Los eventos no guardan ciudad (solo los locales).
  const { data } = await admin
    .from(TABLE[kind])
    .select(kind === "club" ? "id, address, city, latitude, longitude, owner_user_id" : "id, address, latitude, longitude, owner_user_id")
    .eq("id", id)
    .maybeSingle()
  const row = data as { address?: string | null; city?: string | null; latitude?: number | null; longitude?: number | null; owner_user_id?: string | null } | null
  if (!row) return NextResponse.json({ error: "not_found" }, { status: 404 })
  const isAdmin = user.email === ADMIN_EMAIL
  if (!isAdmin && row.owner_user_id !== user.id) return NextResponse.json({ error: "forbidden" }, { status: 403 })

  const address = String(row.address || "").trim()
  if (!hasStreetNumber(address)) return NextResponse.json({ moved: false, reason: "no_number" })

  // Turno para Nominatim (una petición por segundo en toda esta instancia).
  const wait = Math.max(0, nextSlot - Date.now())
  nextSlot = Math.max(Date.now(), nextSlot) + 1100
  if (wait > 8000) return NextResponse.json({ error: "busy" }, { status: 503 })
  if (wait) await new Promise((r) => setTimeout(r, wait))

  // Ciudad: la del local; en un evento, la que diga su dirección o la de su punto actual.
  const city = (row.city || "").trim() || CITIES[cityOfClub(row)].name
  let hit
  try {
    hit = await geocodeAddress(address, city)
  } catch {
    return NextResponse.json({ error: "geocoder_down" }, { status: 502 })
  }
  if (!hit) return NextResponse.json({ moved: false, reason: "not_found" })
  if (!hit.precise) return NextResponse.json({ moved: false, reason: "imprecise" })

  const lat = Number(row.latitude)
  const lng = Number(row.longitude)
  const meters = lat && lng ? metersBetween({ lat, lng }, hit) : null
  if (meters !== null && meters < 25) return NextResponse.json({ moved: false, reason: "same", meters })
  // Un evento cuya dirección no dice la ciudad se ha buscado en la ciudad de su punto: si eso lo llevaría a más de 2 km, lo más
  // probable es que sea otra calle con el mismo nombre en otra ciudad, y no se toca.
  if (kind === "event" && !addressNamesCity(address) && meters !== null && meters > 2000) {
    return NextResponse.json({ moved: false, reason: "not_found" })
  }

  const { error } = await admin.from(TABLE[kind]).update({ latitude: hit.lat, longitude: hit.lng }).eq("id", id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ moved: true, meters, lat: hit.lat, lng: hit.lng })
}
