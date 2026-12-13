// Nombre de usuario (13/12/2026). Antes, si el nombre elegido ya existía, el registro y «Antes de continuar» enseñaban
// el error de la base de datos en inglés («duplicate key value violates unique constraint…») o lo perdían en silencio.
// Ahora se limpia igual en todas partes y se comprueba antes de guardar (supabase/171: username_available).

type RpcClient = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }> }

export const USERNAME_MIN = 3

/** Como se guarda: en minúsculas y sin espacios a los lados. */
export function cleanUsername(raw: string): string {
  return raw.toLowerCase().trim()
}

/**
 * ¿Está libre? true / false, o null si no se puede saber (falta el SQL 171, sin conexión…): entonces se intenta guardar
 * igual y, si choca, se avisa por el error de la base de datos (código 23505).
 */
export async function usernameAvailable(client: RpcClient, username: string, selfId?: string | null): Promise<boolean | null> {
  try {
    const { data, error } = await client.rpc("username_available", { p_username: cleanUsername(username), p_self: selfId ?? null })
    if (error || typeof data !== "boolean") return null
    return data
  } catch {
    return null
  }
}

/** ¿Este error de Supabase es «ese nombre ya existe»? */
export function isUsernameTaken(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === "23505" || /profiles_username_key|duplicate key/i.test(error.message || ""))
}
