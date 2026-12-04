"use client"

import { useEffect, useState } from "react"
import { X } from "lucide-react"
import Link from "../system/CityLink"
import Image from "../ui/SafeImage"
import { useLanguage } from "../../context/LanguageContext"
import { supabase } from "../../lib/supabase"
import { useSelectedCity } from "../../lib/previewCity"
import { FALLBACK_IMAGE } from "../../lib/fallbackImage"

// Local del día (04/12/2026, supabase/157_local_del_dia.sql). Un local que ha pagado por salir un día concreto. En la
// portada, a los pocos segundos, sube una tarjeta suave abajo con su foto, su nombre y «Ver local». Lleva la etiqueta
// «Patrocinado» (es publicidad y tiene que reconocerse), pequeña y sin llamar la atención. Sale una vez por local del día y
// dispositivo; si en ese momento hay otra ventana abierta (cookies, Sorpréndeme…), espera a que se cierre.
// 04/12/2026 (SQL 158): cada local del día dura 24 horas seguidas desde que empieza; se pide el que está saliendo ahora.

type Pick = {
  day: string
  tagline: string | null
  clubs: { id: number; name: string; slug: string | null; image: string | null; neighborhood: string | null; music: string | null; hidden?: boolean | null } | null
}

const DELAY_MS = 4000

export default function LocalDelDia() {
  const { t } = useLanguage()
  const city = useSelectedCity()
  const [pick, setPick] = useState<Pick | null>(null)
  const [open, setOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const seenKey = pick ? `noctua:ldd:${city}:${pick.day}` : ""

  useEffect(() => {
    let cancelled = false
    const now = new Date().toISOString()
    supabase
      .from("local_del_dia")
      .select("day, tagline, clubs(id, name, slug, image, neighborhood, music, hidden)")
      .eq("city", city)
      .lte("starts_at", now)
      .gt("ends_at", now)
      .order("starts_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data) return
        const p = data as unknown as Pick
        if (!p.clubs || p.clubs.hidden || !p.clubs.slug) return
        try {
          if (localStorage.getItem(`noctua:ldd:${city}:${p.day}`)) return
        } catch {
          return
        }
        setPick(p)
      })
    return () => {
      cancelled = true
    }
  }, [city])

  // Se enseña a los 4 s, y nunca encima de otra ventana: si hay una abierta, lo vuelve a mirar cada pocos segundos.
  useEffect(() => {
    if (!pick || open) return
    let timer = 0
    const tryShow = () => {
      if (document.querySelector('[role="dialog"]')) {
        timer = window.setTimeout(tryShow, 3000)
        return
      }
      try {
        localStorage.setItem(seenKey, "1")
      } catch {}
      setOpen(true)
      supabase.rpc("local_del_dia_hit", { p_city: city, p_kind: "view" }).then(() => {}, () => {})
    }
    timer = window.setTimeout(tryShow, DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [pick, open, city, seenKey])

  if (!pick?.clubs || !open) return null
  const club = pick.clubs

  const close = () => {
    setLeaving(true)
    window.setTimeout(() => setOpen(false), 220)
  }

  const meta = [club.neighborhood, club.music?.split(/[,/]/)[0]?.trim()].filter(Boolean).join(" · ")

  return (
    <aside
      aria-label={t("localDelDia.title")}
      className={`ldd-card fixed inset-x-3 z-[60] mx-auto max-w-[400px] sm:inset-x-auto sm:right-6 sm:mx-0 ${leaving ? "ldd-out" : ""}`}
      style={{ bottom: "calc(6.25rem + var(--dock-lift, 0px))" }}
    >
      <div className="relative flex items-center gap-3.5 rounded-[22px] border border-white/12 bg-[#1b1729]/95 p-3 pr-11 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.7)] backdrop-blur-md">
        <div className="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-2xl">
          <Image src={club.image || FALLBACK_IMAGE} alt="" fill sizes="72px" className="object-cover" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold text-brand-soft">
            {t("localDelDia.title")} <span className="font-medium text-zinc-500">· {t("localDelDia.sponsored")}</span>
          </p>
          <p className="mt-0.5 truncate text-[15px] font-bold leading-snug text-ink">{club.name}</p>
          <p className="truncate text-xs text-zinc-400">{pick.tagline || meta}</p>
          <Link
            href={`/clubs/${club.slug}`}
            onClick={() => {
              supabase.rpc("local_del_dia_hit", { p_city: city, p_kind: "click" }).then(() => {}, () => {})
              close()
            }}
            className="mt-2 inline-flex rounded-full bg-white px-4 py-1.5 text-xs font-bold text-night transition hover:bg-zinc-200"
          >
            {t("localDelDia.cta")}
          </Link>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t("localDelDia.close")}
          className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>
    </aside>
  )
}
