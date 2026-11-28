import { NextResponse } from "next/server"

// RETIRADA el 29/11/2026 («quiero quitar las herramientas que pisan mi trabajo manual y el de mi socio»).
// Era «Revisar fichas de Google mal asignadas», de un solo uso (limpieza inicial). Si la ficha no cuadraba, borraba la galería
// también la de fotos subidas a mano, y ponía de portada /clubs/razz.jpg, un archivo que no existe. El cron de cada noche ya comprueba las fichas respetando las fotos a mano.
// La ruta se queda solo para responder que ya no existe: no lee ni escribe nada.

export const dynamic = "force-dynamic"

export async function GET() {
  return NextResponse.json({ error: "Herramienta retirada: ya no hace nada." }, { status: 410 })
}
