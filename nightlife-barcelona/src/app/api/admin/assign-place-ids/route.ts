import { NextResponse } from "next/server"

// RETIRADA el 29/11/2026 («quiero quitar las herramientas que pisan mi trabajo manual y el de mi socio»).
// Era «Asignar ficha de Google a clubs nuevos»: enlazaba el primer resultado de Google SIN comprobar que el nombre se pareciera.
// El cron de cada noche (refresh-google-data, paso 0) ya busca la ficha de los clubs nuevos comprobando nombre y ciudad.
// La ruta se queda solo para responder que ya no existe: no lee ni escribe nada.

export const dynamic = "force-dynamic"

export async function GET() {
  return NextResponse.json({ error: "Herramienta retirada: ya no hace nada." }, { status: 410 })
}
