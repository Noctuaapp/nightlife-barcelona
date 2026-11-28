"use client"

import { useEffect, useState } from "react"
import { supabase } from "./supabase"

// Locales destacados (de pago) (29/11/2026, supabase/147_destacados.sql y Admin › Destacados).
//   · «destacado»: sale el primero en /clubs y en las páginas de zona y barrio, con la etiqueta «Destacado».
//   · «top» («Muy destacado», el que paga más): además sale el primero en el carrusel «Esta noche» de la portada.
// Un destacado puede valer para toda la ciudad o solo cuando se mira una zona o un barrio concretos. La base de datos ya
// devuelve solo los de esta noche (club_features_tonight): cuando se acaban, desaparecen solos.

export type FeatureLevel = "destacado" | "top"
export type FeatureScope = "ciudad" | "zona" | "barrio"
export type ActiveFeature = { club_id: number; level: FeatureLevel; scope: FeatureScope; scope_value: string | null }

// Lo que se está mirando: una zona (nombre de lib/zones) y/o unos barrios.
export type FeatureContext = { zones?: Iterable<string | null | undefined>; barrios?: Iterable<string | null | undefined> }

const norm = (s: string | null | undefined) =>
  (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

let cache: Promise<ActiveFeature[]> | null = null

export function fetchActiveFeatures(): Promise<ActiveFeature[]> {
  if (!cache) {
    cache = Promise.resolve(supabase.rpc("club_features_tonight"))
      .then(({ data, error }) => (error || !Array.isArray(data) ? [] : (data as ActiveFeature[])))
      .catch(() => [])
  }
  return cache
}

export function useActiveFeatures(): ActiveFeature[] {
  const [list, setList] = useState<ActiveFeature[]>([])
  useEffect(() => {
    let alive = true
    fetchActiveFeatures().then((l) => {
      if (alive) setList(l)
    })
    return () => {
      alive = false
    }
  }, [])
  return list
}

// Nivel de destacado de cada local para lo que se está mirando (el más alto si tiene varios). Sin zona ni barrio elegidos
// solo cuentan los de toda la ciudad.
export function featureLevels(features: ActiveFeature[], ctx: FeatureContext = {}): Map<number, FeatureLevel> {
  const zones = new Set([...(ctx.zones || [])].map(norm).filter(Boolean))
  const barrios = new Set([...(ctx.barrios || [])].map(norm).filter(Boolean))
  const out = new Map<number, FeatureLevel>()
  for (const f of features) {
    const applies =
      f.scope === "ciudad" ||
      (f.scope === "zona" && zones.has(norm(f.scope_value))) ||
      (f.scope === "barrio" && barrios.has(norm(f.scope_value)))
    if (!applies) continue
    const id = Number(f.club_id)
    if (out.get(id) !== "top") out.set(id, f.level === "top" ? "top" : "destacado")
  }
  return out
}

// Pone delante los destacados (primero los «Muy destacados»), sin cambiar el orden del resto.
export function featuredFirst<T extends { id?: unknown }>(list: T[], levels: Map<number, FeatureLevel>): T[] {
  if (levels.size === 0) return list
  const rank = (c: T) => {
    const l = levels.get(Number(c.id))
    return l === "top" ? 0 : l === "destacado" ? 1 : 2
  }
  return list
    .map((c, i) => ({ c, i, r: rank(c) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.c)
}
