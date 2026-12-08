import ClubsView, { clubsMetadata } from "../../components/city/ClubsView"

// 05/11/2026: antes 3600 s. Subido a 6 h para gastar menos «ISR Writes» de Vercel (ver src/app/clubs/[slug]/page.tsx).
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400

export const metadata = clubsMetadata("barcelona")

export default function ClubsPage() {
  return <ClubsView city="barcelona" />
}
