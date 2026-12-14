import { redirect } from "next/navigation"

// «Tu mes en Noctua» (14/12/2026): fuera. El resumen salía de los check-ins y del «Asistiré», que ya no existen; quien tenga el
// enlace guardado va a su perfil. Se volverá a pensar cuando se rehaga Club Noctua.
export default function MiMesPage() {
  redirect("/profile")
}
