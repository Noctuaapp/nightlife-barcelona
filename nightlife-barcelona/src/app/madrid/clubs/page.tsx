import ClubsView, { clubsMetadata } from "../../../components/city/ClubsView"

// Listado de clubs de Madrid (Fase E): el mismo que el de Barcelona, con los locales de Madrid.
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400

export const metadata = clubsMetadata("madrid")

export default function MadridClubsPage() {
  return <ClubsView city="madrid" />
}
