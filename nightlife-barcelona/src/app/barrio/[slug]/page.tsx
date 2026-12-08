import type { Metadata } from "next"
import { BarrioView, barrioMetadata } from "../../../components/city/AreaPages"

// /barrio/el-born, /barrio/poblenou… Una página por barrio con sus discotecas (ver src/lib/areas.ts y
// src/components/city/AreaPages.tsx). Los barrios de Madrid viven en /madrid/barrio/[slug].
// 05/11/2026: antes 3600 s. Subido a 6 h para gastar menos «ISR Writes» de Vercel (ver src/app/clubs/[slug]/page.tsx).
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400
export async function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  return barrioMetadata("barcelona", props)
}

export default async function BarrioPage(props: Props) {
  return <BarrioView city="barcelona" params={props.params} />
}
