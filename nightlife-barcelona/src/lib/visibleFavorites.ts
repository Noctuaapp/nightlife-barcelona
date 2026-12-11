import { supabase } from "./supabase"

// Favoritos que siguen en la web (11/12/2026): «si sigo un evento o un local y este desaparece de la web por el motivo
// que sea no debería seguir apareciéndome en seguidos». Un local oculto o borrado, un evento oculto o borrado y las
// noches de un local oculto ya no salen en Siguiendo, ni en el perfil, ni cuentan, ni mandan recordatorios.
// No se borra nada: si el local o el evento vuelve a la web, vuelve a salir.

/** Ids de locales visibles (hidden = false) de esta lista. */
export async function visibleClubIds(ids: number[]): Promise<Set<number>> {
  const unique = [...new Set(ids.filter((id) => Number.isFinite(id)))]
  if (unique.length === 0) return new Set()
  const { data } = await supabase.from("clubs").select("id").in("id", unique).eq("hidden", false)
  return new Set(((data || []) as { id: number }[]).map((r) => r.id))
}

/** Quita las noches de club cuyo local ya no está en la web (las que no tienen local se quedan). */
export async function keepVisibleClubNights<T extends { club_id?: number | null }>(rows: T[]): Promise<T[]> {
  const clubIds = rows.map((r) => r.club_id).filter((id): id is number => typeof id === "number")
  if (clubIds.length === 0) return rows
  const visible = await visibleClubIds(clubIds)
  return rows.filter((r) => typeof r.club_id !== "number" || visible.has(r.club_id))
}
