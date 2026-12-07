"use client"

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { supabase } from "./supabase"
import { OPEN_PLAN, parseClubPlan, planAllows, photosRoom, type ClubPlanInfo, type PlanFeature } from "./planFeatures"

// El plan del local para su dueño (07/12/2026, supabase/165). «Mi club» y la ficha pública (cuando la mira su dueño) lo
// leen con my_club_plan() y bloquean con candado lo que su plan no incluye. Para cualquier otra persona, para el admin
// en la ficha y si la función aún no existe en la base de datos, no se limita nada.

export type ClubPlan = ClubPlanInfo & {
  can: (feature: PlanFeature) => boolean
  unlockFor: (feature: PlanFeature) => string | null
  room: (currentPhotos: number) => number
}

function withHelpers(info: ClubPlanInfo): ClubPlan {
  return {
    ...info,
    can: (f) => planAllows(info, f),
    unlockFor: (f) => info.unlocks[f] ?? null,
    room: (n) => photosRoom(info, n),
  }
}

const ClubPlanContext = createContext<ClubPlan>(withHelpers(OPEN_PLAN))

export function useLoadClubPlan(clubId: number | null | undefined, enabled: boolean): ClubPlan {
  const [info, setInfo] = useState<ClubPlanInfo>(OPEN_PLAN)
  useEffect(() => {
    if (!enabled || !clubId) return
    let alive = true
    supabase.rpc("my_club_plan", { p_club: clubId }).then(({ data, error }) => {
      if (alive) setInfo(error ? OPEN_PLAN : parseClubPlan(data))
    })
    return () => {
      alive = false
    }
  }, [clubId, enabled])
  return useMemo(() => withHelpers(enabled && clubId ? info : OPEN_PLAN), [info, enabled, clubId])
}

// Para «Mi club», que ya ha cargado el plan con useLoadClubPlan y lo pasa a sus piezas.
export function ClubPlanValue({ value, children }: { value: ClubPlan; children: ReactNode }) {
  return <ClubPlanContext.Provider value={value}>{children}</ClubPlanContext.Provider>
}

// Para la ficha pública: solo pide el plan si quien mira es el dueño.
export function ClubPlanProvider({ clubId, enabled, children }: { clubId: number; enabled: boolean; children: ReactNode }) {
  const plan = useLoadClubPlan(clubId, enabled)
  return <ClubPlanContext.Provider value={plan}>{children}</ClubPlanContext.Provider>
}

export function useClubPlan(): ClubPlan {
  return useContext(ClubPlanContext)
}
