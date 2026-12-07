// Día de hoy en Barcelona como número (días desde 1970): la encuesta del día cambia a medianoche de aquí, no a la del
// navegador de cada uno. Archivo aparte y diminuto (07/12/2026) para que la ventana de la encuesta lo use sin cargar las
// 365 preguntas (lib/partyPolls.ts), que llegan después con un import dinámico.
export function madridDayNumber(d: Date = new Date()): number {
  const ymd = d.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" })
  return Math.floor(Date.parse(`${ymd}T00:00:00Z`) / 86400000)
}
