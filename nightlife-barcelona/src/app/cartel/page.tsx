import type { Metadata } from "next"
import NoctuaPoster from "../../components/owner/NoctuaPoster"

// Cartel de Noctua con QR a la portada, para colgar en universidades, residencias, hostales… (28/11/2026). Herramienta
// interna: no se indexa y no sale en ningún menú (noctuaapp.com/cartel).
export const metadata: Metadata = {
  title: "Cartel con QR | Noctua",
  robots: { index: false, follow: false },
}

export default function PosterPage() {
  return <NoctuaPoster />
}
