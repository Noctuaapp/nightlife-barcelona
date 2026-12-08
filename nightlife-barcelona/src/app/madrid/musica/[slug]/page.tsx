import type { Metadata } from "next"
import { StyleView, styleMetadata } from "../../../../components/city/AreaPages"
import { STYLES } from "../../../../lib/areas"

// Estilos de música de Madrid (Fase E): /madrid/musica/techno, /madrid/musica/reggaeton…
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400
export function generateStaticParams() {
  return STYLES.map((s) => ({ slug: s.slug }))
}
export const dynamicParams = false

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  return styleMetadata("madrid", props)
}

export default async function MadridMusicaPage(props: Props) {
  return <StyleView city="madrid" params={props.params} />
}
