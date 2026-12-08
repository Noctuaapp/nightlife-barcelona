import type { Metadata } from "next"
import HomeView from "../../components/city/HomeView"
import { cityHomeMetadata } from "../../lib/citySeo"

// Portada de Madrid (Fase E). Mismo componente que la de Barcelona, con los locales de Madrid. Mientras Madrid esté en
// prelaunch, la lista llega vacía (fetchVisibleClubs) y la puerta de /madrid solo deja pasar al admin.
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400

export const metadata: Metadata = cityHomeMetadata("madrid")

export default function MadridHome() {
  return <HomeView city="madrid" />
}
