import { NextResponse } from "next/server"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { isAuthorizedCronRequest } from "@/lib/cronAuth"

export const dynamic = "force-dynamic"
export const maxDuration = 30

// Borra las filas de analítica de más de 13 meses (minimización de datos: no hace falta guardar
// el detalle de cada visita indefinidamente). La función purge_old_analytics() está en el SQL de
// la tanda de seguridad y solo la puede ejecutar el service role.
export async function GET(req: Request) {
  if (!(await isAuthorizedCronRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data, error } = await supabase.rpc("purge_old_analytics", { p_months: 13 })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const stories = await purgeOldStories(supabase).catch(() => 0)
  return NextResponse.json({ deleted: data ?? 0, stories })
}

// Historias caducadas hace más de un día (14/12/2026). Cada dueño ya borra las suyas al abrir «Mi club», pero las de un local
// cuyo dueño deja de entrar (o las que sube el admin) se quedarían para siempre ocupando el almacenamiento de Supabase.
// Se borran las fotos (con la API de Storage: borrar la fila de storage.objects a mano no libera el archivo) y luego las filas.
// Igual que STORY_BUCKET y storyPath() de lib/stories.ts (que es código del navegador y no se importa aquí).
const STORY_BUCKET = "club-stories"
function storyPath(url: string): string | null {
  const marker = `/${STORY_BUCKET}/`
  const at = url.indexOf(marker)
  return at >= 0 ? decodeURIComponent(url.slice(at + marker.length).split("?")[0]) : null
}

async function purgeOldStories(supabase: SupabaseClient): Promise<number> {
  const cutoff = new Date(Date.now() - 24 * 3600_000).toISOString()
  const { data } = await supabase.from("club_stories").select("id, image_url").lt("expires_at", cutoff).limit(500)
  const rows = (data || []) as { id: number; image_url: string }[]
  if (!rows.length) return 0
  const paths = rows.map((r) => storyPath(r.image_url)).filter((p): p is string => !!p)
  if (paths.length) await supabase.storage.from(STORY_BUCKET).remove(paths)
  await supabase.from("club_stories").delete().in("id", rows.map((r) => r.id))
  return rows.length
}
