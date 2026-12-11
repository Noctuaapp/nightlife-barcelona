import { Unbounded } from "next/font/google"

// Las fichas «cine» (11/12/2026) usan Unbounded a 600 y 700, como en el diseño aprobado. La web carga solo el 800 (layout.tsx),
// que en los títulos de sección y en el nombre del local queda demasiado grueso y ancho. Va aparte, con su propia variable,
// para no cambiar cómo se ve el resto de la web; solo lo descargan las fichas de local, evento y noche.
export const cineFont = Unbounded({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-cine",
  display: "swap",
})
