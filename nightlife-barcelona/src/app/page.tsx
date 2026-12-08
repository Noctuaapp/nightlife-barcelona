import type { Metadata } from "next"
import { spanishAlternates } from "../lib/intl/site"
import HomeView from "../components/city/HomeView"

// La portada es un Server Component async (components/city/HomeView.tsx): los clubs se piden en el servidor antes de enviar la
// respuesta, así que el HTML que llega de entrada ya trae los datos reales. Barcelona vive aquí; Madrid, en /madrid.
// 05/11/2026: antes 3600 s. Subido a 6 h para gastar menos «ISR Writes» de Vercel (ver src/app/clubs/[slug]/page.tsx).
// 08/12/2026: 24 h (antes 6 h), por el uso de Vercel. Lo que se cambia desde el admin o «Mi club» se ve al momento igual (touchCache); lo que se cambia a mano con SQL, en 24 h como mucho.
export const revalidate = 86400

// Título, descripción y Open Graph vienen de layout.tsx. Aquí solo se añade el enlace a la portada en inglés (/en) para Google
// (hreflang, 10/11/2026); el canonical sigue siendo la propia página ("./").
export const metadata: Metadata = {
  alternates: { ...spanishAlternates("", ""), canonical: "./" },
}

export default function Home() {
  return <HomeView city="barcelona" />
}
