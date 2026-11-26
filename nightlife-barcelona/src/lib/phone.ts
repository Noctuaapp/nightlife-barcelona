/**
 * Enlace para llamar (26/11/2026): «tel:» con solo el «+» y las cifras. En el móvil abre la app de llamadas con el número
 * ya puesto; la llamada no empieza hasta que la persona pulsa llamar. Sin cifras suficientes, nada.
 */
export function phoneHref(raw?: string | null): string | null {
  const v = (raw || "").trim()
  const digits = v.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "")
  return digits.replace(/\D/g, "").length >= 6 ? `tel:${digits}` : null
}

/**
 * El número para leerlo (26/11/2026): los de España, sin el +34 y en grupos «932 07 20 52»; los de fuera, tal como se escribieron.
 */
export function formatPhone(raw?: string | null): string {
  const v = (raw || "").trim()
  const digits = v.replace(/\D/g, "")
  const es = digits.length === 11 && digits.startsWith("34") ? digits.slice(2) : digits.length === 13 && digits.startsWith("0034") ? digits.slice(4) : digits
  if (es.length === 9 && /^[6789]/.test(es) && (!v.startsWith("+") || v.replace(/\s/g, "").startsWith("+34"))) {
    return `${es.slice(0, 3)} ${es.slice(3, 5)} ${es.slice(5, 7)} ${es.slice(7)}`
  }
  return v
}
