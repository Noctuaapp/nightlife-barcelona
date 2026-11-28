import type { Metadata } from "next"
import StickerSheet from "../../../components/owner/StickerSheet"

// Pegatina con QR para la puerta y la barra de un local, lista para imprimir, y la insignia
// «Encuéntranos en Noctua» para su web (28/11/2026, plan de monetización: «que cada local traiga visitas
// y registros»). La enlazan la ficha (solo para el admin y el dueño) y /mi-club. No se indexa.
export const metadata: Metadata = {
  title: "Pegatina con QR | Noctua",
  robots: { index: false, follow: false },
}

export default async function StickerPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return <StickerSheet slug={slug} />
}
