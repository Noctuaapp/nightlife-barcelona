"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Copy, ExternalLink, ListChecks, RefreshCw, Ticket } from "lucide-react"
import { supabase } from "../../lib/supabase"
import { useLanguage } from "../../context/LanguageContext"
import { toast } from "../ui/Toast"
import { PromoEditor } from "../nightlife/club/NoctuaPromo"
import { ListEditor } from "../nightlife/club/GuestList"
import PlanGate from "./PlanLock"

// «Promos y lista» en /mi-club (28/11/2026). Antes el código Noctua y la Lista Noctua solo se editaban desde la ficha
// pública y el dueño no los encontraba. Aquí ve si los tiene activos, los edita con los mismos editores que la ficha
// (solo en español, como allí) y copia el enlace de la puerta para su personal (supabase/140: sin cuenta, con una clave
// que puede cambiar cuando quiera).

const DAY_SHORT: Record<number, string> = { 1: "L", 2: "M", 3: "X", 4: "J", 5: "V", 6: "S", 0: "D" }
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]
const SITE = "https://www.noctuaapp.com"

type PromoRow = { id: number; title: string; active: boolean; ends_on: string | null }
type ListRow = { active: boolean; title: string; days: number[]; closes_at: string }

const box = "rounded-[22px] border border-white/10 bg-surface p-5 sm:p-6"
const ghost = "inline-flex items-center justify-center gap-2 rounded-ctl border border-white/15 px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-white/5 disabled:opacity-50"
const primary = "inline-flex items-center justify-center gap-2 rounded-ctl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-strong"

export default function OwnerPromoList({ clubId, slug }: { clubId: number; slug: string }) {
  const { t } = useLanguage()
  const [promo, setPromo] = useState<PromoRow | null | undefined>(undefined)
  const [list, setList] = useState<ListRow | null | undefined>(undefined)
  const [editing, setEditing] = useState<"promo" | "list" | null>(null)
  const [doorKey, setDoorKey] = useState<string | null>(null)
  const [doorError, setDoorError] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const today = new Date().toISOString().slice(0, 10)
    const [p, l] = await Promise.all([
      supabase.from("club_promos").select("id, title, active, ends_on").eq("club_id", clubId).order("created_at", { ascending: false }),
      supabase.from("guest_list_settings").select("active, title, days, closes_at").eq("club_id", clubId).maybeSingle(),
    ])
    const rows = ((p.data as PromoRow[] | null) || []).filter((r) => r.active && (!r.ends_on || r.ends_on >= today))
    setPromo(rows[0] || null)
    setList((l.data as ListRow | null) || null)
  }, [clubId])

  useEffect(() => {
    load()
    supabase.rpc("guest_list_door_link", { p_club: clubId }).then(({ data, error }) => {
      if (error || !data) setDoorError(true)
      else setDoorKey(String(data))
    })
  }, [clubId, load])

  const doorUrl = doorKey ? `${SITE}/lista/${slug}?k=${doorKey}` : ""

  const copyDoor = async () => {
    if (!doorUrl) return
    try {
      await navigator.clipboard.writeText(doorUrl)
      toast(t("ownerPortal.doorCopied"), 2500)
    } catch {
      toast(doorUrl, 6000)
    }
  }

  const resetDoor = async () => {
    if (!window.confirm(t("ownerPortal.doorResetConfirm"))) return
    setBusy(true)
    const { data, error } = await supabase.rpc("guest_list_door_reset", { p_club: clubId })
    setBusy(false)
    if (error || !data) return toast(t("ownerPortal.doorError"), 3500)
    setDoorKey(String(data))
    toast(t("ownerPortal.doorResetDone"), 3000)
  }

  const days = (list?.days || []).slice().sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b)).map((d) => DAY_SHORT[d] ?? "").join(" ")

  return (
    <div className="space-y-4">
      {/* Código Noctua (con candado si el plan del local no lo incluye, supabase/165) */}
      <PlanGate feature="promo_code">
      <div className={box}>
        <h3 className="flex items-center gap-2 text-base font-semibold text-ink">
          <Ticket size={17} className="text-brand-soft" aria-hidden="true" /> {t("ownerPortal.promoCardTitle")}
        </h3>
        <p className="mt-1.5 text-sm text-zinc-400">{t("ownerPortal.promoCardDesc")}</p>
        {editing === "promo" ? (
          <div className="mt-4">
            <PromoEditor clubId={clubId} onDone={() => { setEditing(null); load() }} />
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              {promo === undefined ? "" : promo ? (
                <span className="font-semibold text-open">{t("ownerPortal.activeLabel")}: <span className="text-ink">{promo.title}</span></span>
              ) : (
                <span className="text-zinc-400">{t("ownerPortal.promoNone")}</span>
              )}
            </p>
            <button type="button" onClick={() => setEditing("promo")} className={promo ? ghost : primary}>
              {promo ? t("ownerPortal.editBtn") : t("ownerPortal.promoCreate")}
            </button>
          </div>
        )}
      </div>

      </PlanGate>

      {/* Lista Noctua (con candado si el plan del local no la incluye) */}
      <PlanGate feature="guest_list">
      <div className={box}>
        <h3 className="flex items-center gap-2 text-base font-semibold text-ink">
          <ListChecks size={17} className="text-brand-soft" aria-hidden="true" /> {t("ownerPortal.listCardTitle")}
        </h3>
        <p className="mt-1.5 text-sm text-zinc-400">{t("ownerPortal.listCardDesc")}</p>
        {editing === "list" ? (
          <div className="mt-4">
            <ListEditor clubId={clubId} onDone={() => { setEditing(null); load() }} />
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              {list === undefined ? "" : list?.active ? (
                <span className="font-semibold text-open">
                  {t("ownerPortal.activeLabel")}: <span className="text-ink">{list.title}</span>
                  <span className="ml-1 font-normal text-zinc-400">· {days} · {String(list.closes_at).slice(0, 5)}</span>
                </span>
              ) : (
                <span className="text-zinc-400">{t("ownerPortal.listNone")}</span>
              )}
            </p>
            <button type="button" onClick={() => setEditing("list")} className={list ? ghost : primary}>
              {list ? t("ownerPortal.editBtn") : t("ownerPortal.listCreate")}
            </button>
          </div>
        )}

        {/* Enlace de la puerta para el personal (sin cuenta). Solo cuando ya tiene lista. */}
        {list && (
        <div className="mt-5 rounded-ctl border border-white/10 bg-night/40 p-4">
          <p className="text-sm font-semibold text-ink">{t("ownerPortal.doorTitle")}</p>
          <p className="mt-1 text-sm leading-relaxed text-zinc-400">{t("ownerPortal.doorDesc")}</p>
          {doorError ? (
            <p className="mt-3 text-sm text-zinc-400">{t("ownerPortal.doorError")}</p>
          ) : (
            <>
              <p className="mt-3 truncate rounded-ctl border border-white/10 bg-night px-3 py-2.5 font-mono text-xs text-zinc-300">{doorUrl || " "}</p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button type="button" onClick={copyDoor} disabled={!doorUrl} className={primary}>
                  <Copy size={15} aria-hidden="true" /> {t("ownerPortal.doorCopy")}
                </button>
                <Link href={doorKey ? `/lista/${slug}?k=${doorKey}` : `/lista/${slug}`} className={ghost}>
                  <ExternalLink size={15} aria-hidden="true" /> {t("ownerPortal.doorOpen")}
                </Link>
                <button type="button" onClick={resetDoor} disabled={busy || !doorUrl} className={ghost}>
                  <RefreshCw size={15} aria-hidden="true" /> {t("ownerPortal.doorReset")}
                </button>
              </div>
            </>
          )}
        </div>
        )}
      </div>
      </PlanGate>
    </div>
  )
}
