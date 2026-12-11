/**
 * Correo de contacto de un local (11/12/2026, supabase/166_correo_del_local.sql): algo@algo.algo, sin espacios.
 * La base de datos pide lo mismo, así que un correo que pasa aquí también se puede guardar.
 */
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Enlace «mailto:» para el botón «Correo» de la ficha. Sin un correo válido, nada. */
export function emailHref(raw?: string | null): string | null {
  const v = (raw || "").trim()
  return v.length <= 200 && EMAIL_RE.test(v) ? `mailto:${v}` : null
}
