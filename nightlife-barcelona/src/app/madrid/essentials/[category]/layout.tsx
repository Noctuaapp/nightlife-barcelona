import type { Metadata } from "next"
import EssentialsCategoryServer, { essentialCategoryParams, essentialsCategoryMetadata } from "../../../../components/city/EssentialsCategoryServer"

// Categorías de esenciales de Madrid (Fase E): mismo título, descripción y texto de servidor que las de Barcelona, con los
// esenciales de Madrid (src/components/city/EssentialsCategoryServer.tsx).
export function generateStaticParams() {
  return essentialCategoryParams("madrid")
}
export const dynamicParams = false
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400

export async function generateMetadata(props: { params: Promise<{ category: string }> }): Promise<Metadata> {
  return essentialsCategoryMetadata("madrid", props)
}

export default function MadridEssentialsCategoryLayout({ children, params }: { children: React.ReactNode; params: Promise<{ category: string }> }) {
  return (
    <EssentialsCategoryServer city="madrid" params={params}>
      {children}
    </EssentialsCategoryServer>
  )
}
