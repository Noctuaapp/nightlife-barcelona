// Nombres de los orígenes de visita que vienen de nuestros QR y enlaces (28/11/2026). lib/track.ts guarda el utm_source
// tal cual; aquí se traduce para el admin y el informe de cada local:
//   qr           → la pegatina con QR de un local (app/pegatina)
//   web          → la insignia «Encuéntranos en Noctua» en la web de un local
//   cartel       → el cartel de Noctua (app/cartel) sin sitio
//   cartel-uab   → el cartel colgado en «uab»
export function ownSourceLabel(source: string | null | undefined): string | null {
  if (!source) return null
  if (source === "qr") return "QR de la pegatina"
  if (source === "web") return "Web del local"
  if (source === "cartel") return "Cartel de Noctua"
  if (source.startsWith("cartel-")) return `Cartel: ${source.slice(7)}`
  return null
}
