import { useEffect, useState } from "react"
import { supabase } from "./supabase"
import { STYLES } from "./areas"
import { createSlug } from "./slug"

// Tus gustos (04/12/2026, supabase/159_gustos_del_perfil.sql). Se marcan en Perfil › Cuenta: la música que te gusta, por qué
// barrios sales y lo que sueles gastar en entrar. No quitan nada: solo hacen que lo que encaja salga antes en el carrusel
// «Esta noche» de la portada y tenga más papeletas en Sorpréndeme. Se guardan en tu perfil y, para no esperar a la base de
// datos en cada página, también en este navegador.

export type Budget = "free" | "15" | "any"
export type Tastes = { music: string[]; zones: string[]; budget: Budget | null }

// Los mismos estilos que «¿Qué te apetece?» (lib/areas.ts), sin «electrónica», que ya incluye techno y house.
export const TASTE_MUSIC = STYLES.filter((s) => s.slug !== "electronica").map((s) => s.slug)
export const TASTE_ZONES_MAX = 6

const KEY = "noctua:tastes"
const EMPTY: Tastes = { music: [], zones: [], budget: null }

export function parseTastes(raw: unknown): Tastes {
  if (!raw || typeof raw !== "object") return EMPTY
  const r = raw as Record<string, unknown>
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 12) : [])
  const budget = r.budget === "free" || r.budget === "15" || r.budget === "any" ? r.budget : null
  return { music: list(r.music).filter((m) => TASTE_MUSIC.includes(m)), zones: list(r.zones).slice(0, TASTE_ZONES_MAX), budget }
}

export function hasTastes(t: Tastes | null): t is Tastes {
  return !!t && (t.music.length > 0 || t.zones.length > 0 || (t.budget !== null && t.budget !== "any"))
}

export function cachedTastes(): Tastes | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? parseTastes(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

function cache(t: Tastes) {
  try {
    localStorage.setItem(KEY, JSON.stringify(t))
    window.dispatchEvent(new Event("noctua:tastes"))
  } catch {}
}

export async function saveTastes(userId: string, t: Tastes): Promise<boolean> {
  const { error } = await supabase.from("profiles").update({ tastes: t }).eq("id", userId)
  if (!error) cache(t)
  return !error
}

// Los gustos de quien ha iniciado sesión: primero los guardados en el navegador (al momento) y luego los de su perfil.
export function useTastes(): Tastes | null {
  const [tastes, setTastes] = useState<Tastes | null>(null)
  useEffect(() => {
    let cancelled = false
    setTastes(cachedTastes())
    const refresh = () => setTastes(cachedTastes())
    window.addEventListener("noctua:tastes", refresh)
    supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id
      if (!uid) {
        if (!cancelled) setTastes(null)
        return
      }
      const { data: row, error } = await supabase.from("profiles").select("tastes").eq("id", uid).maybeSingle()
      if (cancelled || error || !row) return
      const t = parseTastes((row as { tastes?: unknown }).tastes)
      cache(t)
      setTastes(t)
    })
    return () => {
      cancelled = true
      window.removeEventListener("noctua:tastes", refresh)
    }
  }, [])
  return tastes
}

// El primer número del precio («15 €», «10-20 €», «Gratis hasta la 1») o 0 si es gratis; null si no se sabe.
function entryPrice(c: Record<string, unknown>): number | null {
  const free = typeof c.free_entry_info === "string" && c.free_entry_info.trim() !== ""
  const p = typeof c.price === "string" ? c.price.toLowerCase() : ""
  if (free || /gratis|free|gratu/.test(p)) return 0
  const m = p.match(/(\d+(?:[.,]\d+)?)/)
  return m ? Number(m[1].replace(",", ".")) : null
}

// Cuánto encaja un local con tus gustos: 0 nada; cada coincidencia suma (música, barrio, precio).
export function tasteScore(c: Record<string, unknown>, t: Tastes | null): number {
  if (!hasTastes(t)) return 0
  let score = 0
  const music = typeof c.music === "string" ? c.music : ""
  if (music && t.music.length > 0) {
    const hits = STYLES.filter((s) => t.music.includes(s.slug) && s.rx.test(music)).length
    score += Math.min(hits, 2)
  }
  // Los barrios se guardan por su nombre («Gràcia») y se comparan sin tildes ni mayúsculas.
  if (t.zones.length > 0 && typeof c.neighborhood === "string" && c.neighborhood.trim()) {
    const mine = createSlug(c.neighborhood.trim())
    if (t.zones.some((z) => createSlug(z) === mine)) score += 1
  }
  if (t.budget === "free" || t.budget === "15") {
    const price = entryPrice(c)
    if (price !== null && price <= (t.budget === "free" ? 0 : 15)) score += 0.5
  }
  return score
}
