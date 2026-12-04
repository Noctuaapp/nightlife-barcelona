"use client"

import { useEffect, useState } from "react"
import { Sparkles, X } from "lucide-react"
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

  const go = () => {
    supabase.rpc("local_del_dia_hit", { p_city: city, p_kind: "click" }).then(() => {}, () => {})
    close()
  }

  // 04/12/2026 («en el ordenador se ve muy pequeño y es poco visual»): ahora la foto del local manda. Tarjeta grande con la
  // foto arriba, el nombre encima de la foto, la frase y «Ver local» debajo. En el ordenador, 440 px a la derecha.
  return (
    <aside
      aria-label={t("localDelDia.title")}
      className={`ldd-card fixed inset-x-3 z-[60] mx-auto max-w-[420px] sm:inset-x-auto sm:right-6 sm:mx-0 sm:w-[440px] sm:max-w-none lg:w-[480px] ${leaving ? "ldd-out" : ""}`}
      style={{ bottom: "calc(6.25rem + var(--dock-lift, 0px))" }}
    >
      <div className="ldd-frame relative overflow-hidden rounded-[26px] bg-[#16131f] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]">
        <Link href={`/clubs/${club.slug}`} onClick={go} className="group relative block aspect-[16/9] w-full overflow-hidden" tabIndex={-1} aria-hidden="true">
          <Image
            src={club.image || FALLBACK_IMAGE}
            alt=""
            fill
            sizes="(min-width: 1024px) 480px, (min-width: 640px) 440px, 100vw"
            className="object-cover transition duration-700 ease-out motion-safe:group-hover:scale-[1.04]"
          />
          <span className="absolute inset-0 bg-gradient-to-t from-[#16131f] via-[#16131f]/40 to-transparent" />
        </Link>

        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-[#f5c542] backdrop-blur-md">
          <Sparkles size={13} aria-hidden="true" /> {t("localDelDia.title")}
        </span>
        <button
          type="button"
          onClick={close}
          aria-label={t("localDelDia.close")}
          className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75"
        >
          <X size={17} aria-hidden="true" />
        </button>

        <div className="relative -mt-14 px-5 pb-5">
          <p className="font-display text-[26px] leading-[1.05] text-white [text-shadow:0_2px_16px_rgba(0,0,0,.6)] sm:text-[30px]">{club.name}</p>
          {meta && <p className="mt-1.5 truncate text-sm text-zinc-300">{meta}</p>}
          {pick.tagline && (
            <p className="mt-3 rounded-2xl bg-[#f5c542]/[0.10] px-3.5 py-2.5 text-[15px] font-semibold leading-snug text-[#fde68a] ring-1 ring-inset ring-[#f5c542]/25">
              {pick.tagline}
            </p>
          )}
          <div className="mt-4 flex items-center justify-between gap-3">
            <Link
              href={`/clubs/${club.slug}`}
              onClick={go}
              className="inline-flex h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-night transition hover:bg-zinc-200"
            >
              {t("localDelDia.cta")}
            </Link>
            <span className="text-[11px] font-medium text-zinc-500">{t("localDelDia.sponsored")}</span>
          </div>
        </div>
      </div>
    </aside>
  )
}
