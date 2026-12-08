import type { Metadata } from "next"
import { BarrioView, barrioMetadata } from "../../../../components/city/AreaPages"

// Barrios (zonas) de Madrid (Fase E): /madrid/barrio/malasana, /madrid/barrio/chueca… Mismas páginas que las de Barcelona,
// con los locales de Madrid.
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400
export async function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  return barrioMetadata("madrid", props)
}

export default async function MadridBarrioPage(props: Props) {
  return <BarrioView city="madrid" params={props.params} />
}
