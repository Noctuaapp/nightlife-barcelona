import type { Metadata } from "next"
import { StyleView, styleMetadata } from "../../../components/city/AreaPages"
import { STYLES } from "../../../lib/areas"

// /musica/techno, /musica/reggaeton… Una página por estilo con los locales que lo pinchan. Los de Madrid viven en
// /madrid/musica/[slug] (ver src/components/city/AreaPages.tsx).
// 05/11/2026: antes 3600 s. Subido a 6 h para gastar menos «ISR Writes» de Vercel (ver src/app/clubs/[slug]/page.tsx).
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400
export function generateStaticParams() {
  return STYLES.map((s) => ({ slug: s.slug }))
}
export const dynamicParams = false

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  return styleMetadata("barcelona", props)
}

export default async function MusicaPage(props: Props) {
  return <StyleView city="barcelona" params={props.params} />
}
