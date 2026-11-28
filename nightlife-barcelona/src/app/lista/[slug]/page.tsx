import type { Metadata } from "next"
import GuestListDoor from "../../../components/owner/GuestListDoor"

// Lista Noctua para la puerta del local (28/11/2026). La ven el admin, el dueño vinculado y el personal con el enlace de la
// puerta (?k=..., supabase/140): la comprobación la hace guest_list_for_club() en la base de datos. No se indexa.
export const metadata: Metadata = {
  title: "Lista Noctua | Noctua",
  robots: { index: false, follow: false },
}

export default async function GuestListDoorPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ k?: string | string[] }>
}) {
  const { slug } = await params
  const { k } = await searchParams
  const doorKey = typeof k === "string" && /^[a-f0-9]{24,64}$/i.test(k) ? k : null
  return <GuestListDoor slug={slug} doorKey={doorKey} />
}
