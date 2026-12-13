"use client"

import { useEffect, useMemo, useState } from "react"
import Icon from "../ui/Icon"
import { Pencil } from "lucide-react"
import { InlineEditText } from "../admin/InlineEdit"
import { useLanguage } from "../../context/LanguageContext"
import { useClubText } from "../../lib/useClubText"
import { madridClock } from "../../lib/clubHours"
import { dayRuns, groupRows, isVariableRow, rowsFromClub } from "../../lib/clubHoursEditor"
import { weekChart } from "../../lib/hoursChart"

// Horario de la ficha como lo lee la gente (12/11/2026): siete bolitas con los días de la semana, encendidas las noches
// en que abre el local, y debajo las horas. Antes era una celda de la rejilla de datos con el texto tal como se guarda
// ("V 00:30-05:00 | S-D 00:30-06:00"): se cortaba si era largo y, con los horarios de madrugada, las letras llevan el día
// de calendario y no la noche, así que parecía que abría el domingo. Aquí los días son NOCHES, igual que en el editor del
// admin (lib/clubHoursEditor.ts): «Jue» es la noche del jueves, que acaba ya el viernes de madrugada.
// Si el horario es texto libre que no se puede repartir por días, se enseña tal cual y las bolitas salen de los días de
// apertura (si los hay).

function names(locale: string, width: "long" | "short" | "narrow"): string[] {
  try {
    const f = new Intl.DateTimeFormat(locale, { weekday: width, timeZone: "UTC" })
    // 1 de enero de 2024 fue lunes.
    return Array.from({ length: 7 }, (_, i) => {
      const w = f.format(new Date(Date.UTC(2024, 0, 1 + i))).replace(/\.$/, "")
      return w.charAt(0).toUpperCase() + w.slice(1)
    })
  } catch {
    return width === "narrow"
      ? ["L", "M", "X", "J", "V", "S", "D"]
      : width === "long"
        ? ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
        : ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
  }
}

export default function ClubHoursWeek({
  clubId,
  hours,
  openDays,
  isAdmin = false,
  variant = "default",
}: {
  clubId: number
  hours: string
  openDays?: string[] | null
  isAdmin?: boolean
  // «compact» (pase de la ficha «cine», 13/12/2026): la semana en líneas cortas, dentro del desplegable; esta noche, en ámbar.
  variant?: "default" | "compact"
}) {
  const { t, locale } = useLanguage()
  const ct = useClubText()
  const { rows, legacy } = useMemo(() => rowsFromClub(hours, openDays), [hours, openDays])
  const initials = useMemo(() => names(locale, "narrow").map((s) => s.slice(0, 1)), [locale])
  const long = useMemo(() => names(locale, variant === "compact" ? "long" : "short"), [locale, variant])

  // La noche de hoy (hasta las 06:00 todavía es la de ayer). Solo tras montar: depende de la hora.
  const [tonight, setTonight] = useState<number | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  useEffect(() => {
    const { dow, minutes } = madridClock()
    setTonight(((dow + (minutes < 6 * 60 ? 5 : 6)) % 7 + 7) % 7)
  }, [])

  const groups = groupRows(rows)
  // Días que abren «según programación» (28/11/2026): sin hora fija, p. ej. entre semana según conciertos o sesiones.
  const variable = legacy ? [] : rows.flatMap((r, i) => (isVariableRow(r) ? [i] : []))
  const anyDay = rows.some((r) => r.on)
  const structured = !legacy && (groups.length > 0 || variable.length > 0)
  // Qué pasa esta noche: la hora de esa noche, o que no abre.
  const tonightRow = tonight !== null && structured ? rows[tonight] : null
  const tonightTime = tonightRow && tonightRow.on ? groups.find((g) => g.days.includes(tonight as number))?.time ?? null : null
  const tonightClosed = tonight !== null && structured && !rows[tonight].on
  const tonightVariable = tonight !== null && variable.includes(tonight)
  const variableLabel = t("club.hoursVariable")

  const adminEdit = isAdmin && (
    <div className="mt-2.5">
      {editOpen ? (
        <p className="break-words rounded-ctl bg-white/[0.05] px-3 py-2 text-xs text-zinc-300">
          <InlineEditText table="clubs" id={clubId} field="hours" value={hours} />
        </p>
      ) : (
        <button type="button" onClick={() => setEditOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-white/10 hover:text-white">
          <Pencil size={12} aria-hidden="true" /> Editar horario
        </button>
      )}
    </div>
  )

  if (variant === "compact") {
    if (!structured)
      return (
        <div>
          <p className="break-words text-sm font-semibold leading-snug text-ink">{legacy ? ct.hours(legacy, openDays) : hours}</p>
          {adminEdit}
        </div>
      )
    // Desplegable «Horario de la semana» del pase (13/12/2026): una línea por noche, de lunes a domingo, con el día entero y sus
    // horas. Hoy, en ámbar. Antes era una sección propia con barras que ocupaba media pantalla.
    const days = weekChart(rows).days
    return (
      <div>
        <ul className="divide-y divide-white/[0.06]">
          {days.map((d, i) => {
            const isToday = tonight === i
            return (
              <li key={i} aria-current={isToday ? "date" : undefined} className="flex items-baseline justify-between gap-3 py-2">
                <span className={`flex items-baseline gap-2 text-[14px] ${isToday ? "font-extrabold text-[#f5a54a]" : d.kind === "closed" ? "text-[#8f8a9f]" : "font-semibold text-[#d8d4e2]"}`}>
                  {long[i]}
                  {isToday && <span className="text-[11px] font-extrabold">{t("cine.todayShort")}</span>}
                </span>
                <span
                  className={`text-right text-[14px] tabular-nums ${
                    isToday && d.kind === "open"
                      ? "font-extrabold text-[#f5a54a]"
                      : d.kind === "open"
                        ? "font-bold text-[#f6f4fa]"
                        : d.kind === "variable"
                          ? "text-[13px] font-semibold text-[#c9b8ff]"
                          : "text-[#8f8a9f]"
                  }`}
                >
                  {d.kind === "open" ? d.time : d.kind === "variable" ? variableLabel : t("cine.closed")}
                </span>
              </li>
            )
          })}
        </ul>
        {adminEdit}
      </div>
    )
  }

  return (
    <section className="mx-auto mt-3 max-w-6xl px-4 sm:px-6" aria-labelledby="club-hours-title">
      <div className="rounded-card border border-white/10 bg-surface p-3.5 sm:flex sm:items-center sm:gap-8 sm:p-5">
        <div className="flex items-center justify-between gap-3 sm:w-44 sm:shrink-0 sm:flex-col sm:items-start sm:justify-center sm:gap-2.5">
          <div className="flex items-center gap-2.5">
            <Icon name="clock" className="h-4 w-4 shrink-0 text-brand-soft" />
            <h2 id="club-hours-title" className="text-xs font-semibold text-zinc-300 sm:text-sm">
              {t("club.hours")}
            </h2>
          </div>
          {(tonightTime || tonightClosed || tonightVariable) && (
            <p
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none ${
                tonightTime ? "border-brand/50 bg-brand/15 text-brand-soft" : tonightVariable ? "border-dashed border-brand/60 text-brand-soft" : "border-white/10 bg-white/5 text-zinc-300"
              }`}
            >
              {tonightTime ? `${t("nav.tonight")} · ${tonightTime}` : tonightVariable ? `${t("nav.tonight")} · ${variableLabel}` : t("attendance.closedTonight")}
            </p>
          )}
        </div>

        {anyDay && (
          <ul aria-hidden="true" className="mt-3.5 grid grid-cols-7 gap-1.5 sm:mt-0 sm:flex sm:gap-2">
            {rows.map((r, i) => (
              <li
                key={i}
                className={`mx-auto grid aspect-square w-full max-w-11 place-items-center rounded-full text-[13px] font-bold sm:mx-0 sm:h-10 sm:w-10 sm:max-w-none ${
                  isVariableRow(r) && !legacy
                    ? "border-2 border-dashed border-brand/70 text-brand-soft"
                    : r.on
                      ? "bg-brand text-white shadow-[0_0_18px_-3px_rgba(124,92,255,.85)]"
                      : "border border-white/15 text-zinc-500"
                } ${tonight === i ? "ring-2 ring-white/85 ring-offset-2 ring-offset-surface" : ""}`}
              >
                {initials[i]}
              </li>
            ))}
          </ul>
        )}

        <div className={`min-w-0 sm:flex-1 ${anyDay ? "mt-3.5 border-t border-white/10 pt-3 sm:mt-0 sm:border-0 sm:pt-0 sm:pl-2" : "mt-3.5 sm:mt-0"}`}>
          {legacy ? (
            <p className="break-words text-[13px] font-semibold leading-snug text-ink sm:text-sm">{ct.hours(legacy, openDays)}</p>
          ) : groups.length === 1 && variable.length === 0 ? (
            <p className="font-display text-base leading-tight text-ink sm:text-lg">{groups[0].time}</p>
          ) : (
            <dl>
              {groups.map((g) => (
                <div key={g.time} className="flex items-baseline justify-between gap-4 border-t border-white/10 py-1.5 first:border-t-0 first:pt-0 last:pb-0 sm:justify-start sm:gap-6">
                  <dt className="text-sm text-zinc-300 sm:w-24">{dayRuns(g.days, long)}</dt>
                  <dd className="font-display text-sm text-ink sm:text-base">{g.time}</dd>
                </div>
              ))}
              {variable.length > 0 && (
                <div className="flex items-baseline justify-between gap-4 border-t border-white/10 py-1.5 first:border-t-0 first:pt-0 last:pb-0 sm:justify-start sm:gap-6">
                  <dt className="text-sm text-zinc-300 sm:w-24">{dayRuns(variable, long)}</dt>
                  <dd className="text-sm font-semibold text-brand-soft">{variableLabel}</dd>
                </div>
              )}
            </dl>
          )}
          {/* Solo admin (27/11/2026): antes salía siempre la línea «Texto guardado: …» en letra pequeña, que quedaba mal en la
              ficha. Ahora es un botón discreto «Editar horario» que despliega el texto para cambiarlo. */}
          {isAdmin && (
            <div className="mt-2.5">
              {editOpen ? (
                <p className="break-words rounded-ctl bg-white/[0.05] px-3 py-2 text-xs text-zinc-300">
                  <InlineEditText table="clubs" id={clubId} field="hours" value={hours} />
                </p>
              ) : (
                <button type="button" onClick={() => setEditOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-white/10 hover:text-white">
                  <Pencil size={12} aria-hidden="true" /> Editar horario
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
