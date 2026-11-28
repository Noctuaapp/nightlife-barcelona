// Avisos de los locales que sigues (29/11/2026, supabase/150_seguir_locales.sql). La base de datos guarda el texto en castellano
// (title/body) y, aparte, el tipo de cambio (change_kind) y el nombre del local (club_name): así la campana y el buzón del perfil
// lo enseñan en el idioma de cada persona. Cualquier otro aviso se enseña tal cual, como siempre.

export type FollowKind = "hours" | "closed" | "reopened" | "promo" | "session"

const KINDS: FollowKind[] = ["hours", "closed", "reopened", "promo", "session"]

type NotifLike = { type?: string | null; title?: string | null; body?: string | null; change_kind?: string | null; club_name?: string | null }

export function notifTexts(n: NotifLike, t: (key: string) => string): { title: string; body: string } {
  const kind = n.change_kind as FollowKind | null | undefined
  if (n.type === "follow_update" && kind && KINDS.includes(kind) && n.club_name) {
    const key = `follow.${kind}`
    const title = t(key)
    if (title && title !== key) {
      const body = t("follow.body")
      return { title: title.replace("{club}", n.club_name), body: body === "follow.body" ? n.body || "" : body }
    }
  }
  return { title: n.title || "", body: n.body || "" }
}
