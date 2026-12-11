"use client"

import { useEffect, useRef, useState } from "react"
import Icon from "../ui/Icon"
import { useLanguage } from "../../context/LanguageContext"

// «Añadir al calendario» en la ficha de un evento (05/12/2026). Dos opciones: Google Calendar (abre su web con el evento
// rellenado) y un archivo .ics, que abren el calendario del iPhone, Outlook y casi todos los demás. No hace falta cuenta.
//
// · Con hora de inicio: de esa hora (en hora de Madrid) a la de fin; si la de fin es más temprana, es del día siguiente (una
//   sesión de 23:00 a 6:00). Sin hora de fin, tres horas.
// · Sin hora, o si dura varios días: evento de día entero, del primer al último día.

type CalEvent = {
  id: number | string
  title: string
  date: string | null
  date_end?: string | null
  start_time?: string | null
  end_time?: string | null
  venue?: string | null
  address?: string | null
}

const pad = (n: number) => String(n).padStart(2, "0")

function parseTime(raw: string | null | undefined): [number, number] | null {
  const m = String(raw || "").match(/(\d{1,2})(?:[:.h](\d{2}))?/)
  if (!m) return null
  const h = Number(m[1])
  const mi = Number(m[2] || 0)
  if (h > 23 || mi > 59) return null
  return [h, mi]
}

// Una hora de Madrid («2026-12-11», 20:00) en UTC, con el horario de verano que toque ese día.
function madridToUtc(ymd: string, h: number, mi: number): Date {
  const [y, m, d] = ymd.split("-").map(Number)
  const guess = Date.UTC(y, m - 1, d, h, mi)
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Madrid",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(guess))
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const shown = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"))
  return new Date(guess - (shown - guess))
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
const ymdCompact = (ymd: string) => ymd.replace(/-/g, "")
function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Fechas del evento para el calendario: con hora (UTC) o de día entero. */
function calendarRange(ev: CalEvent): { allDay: boolean; start: string; end: string } | null {
  if (!ev.date) return null
  const first = ev.date.slice(0, 10)
  const last = (ev.date_end || ev.date).slice(0, 10)
  const start = parseTime(ev.start_time)
  if (!start || last > first) return { allDay: true, start: ymdCompact(first), end: ymdCompact(addDays(last < first ? first : last, 1)) }
  const from = madridToUtc(first, start[0], start[1])
  const endT = parseTime(ev.end_time)
  let to: Date
  if (endT) {
    const sameDay = endT[0] * 60 + endT[1] > start[0] * 60 + start[1]
    to = madridToUtc(sameDay ? first : addDays(first, 1), endT[0], endT[1])
  } else {
    to = new Date(from.getTime() + 3 * 3600_000)
  }
  return { allDay: false, start: stamp(from), end: stamp(to) }
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n")

export default function AddToCalendar({
  event,
  onPick,
  className = "",
  variant = "default",
}: {
  event: CalEvent
  onPick?: (target: "google" | "ics") => void
  className?: string
  // Ficha «cine» (11/12/2026): «icon», cuadrado con solo el icono (móvil); «tile», casilla con el icono encima del nombre.
  variant?: "default" | "icon" | "tile"
}) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    document.addEventListener("keydown", close)
    return () => {
      document.removeEventListener("mousedown", close)
      document.removeEventListener("keydown", close)
    }
  }, [open])

  const range = calendarRange(event)
  if (!range) return null
  const where = [event.venue, event.address].filter(Boolean).join(", ")

  const google = () => {
    const url = new URL("https://calendar.google.com/calendar/render")
    url.searchParams.set("action", "TEMPLATE")
    url.searchParams.set("text", event.title)
    url.searchParams.set("dates", `${range.start}/${range.end}`)
    if (where) url.searchParams.set("location", where)
    url.searchParams.set("details", window.location.href)
    onPick?.("google")
    setOpen(false)
    window.open(url.toString(), "_blank", "noopener,noreferrer")
  }

  const ics = () => {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Noctua//Eventos//ES",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:event-${event.id}@noctuaapp.com`,
      `DTSTAMP:${stamp(new Date())}`,
      range.allDay ? `DTSTART;VALUE=DATE:${range.start}` : `DTSTART:${range.start}`,
      range.allDay ? `DTEND;VALUE=DATE:${range.end}` : `DTEND:${range.end}`,
      `SUMMARY:${icsText(event.title)}`,
      where ? `LOCATION:${icsText(where)}` : "",
      `DESCRIPTION:${icsText(window.location.href)}`,
      `URL:${window.location.href}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].filter(Boolean)
    const blob = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `${String(event.title).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "evento"}.ics`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    onPick?.("ics")
    setOpen(false)
  }

  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={variant === "icon" ? t("event.addToCalendar") : undefined}
        className={
          variant === "icon"
            ? "cine-ghost flex h-[54px] w-[54px] items-center justify-center"
            : variant === "tile"
              ? "cine-ghost flex h-16 w-full min-w-0 flex-col items-center justify-center gap-[5px] px-1 text-xs font-extrabold"
              : "act flex w-full items-center justify-center gap-2 rounded-ctl px-5 py-3.5 text-sm font-semibold"
        }
      >
        <Icon name="calendar" className={variant === "default" ? "h-4 w-4" : "h-5 w-5"} />
        {variant === "default" ? <> {t("event.addToCalendar")}</> : variant === "tile" ? <span className="max-w-full truncate">{t("cine.calendar")}</span> : null}
      </button>
      {open && (
        <div role="menu" className={`absolute top-full z-30 mt-2 min-w-[220px] ${variant === "icon" ? "right-0" : "left-0 right-0"}`}>
        <div className=" overflow-hidden rounded-ctl border border-white/10 bg-[#1e1b29] p-1 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.7)]">
          <button type="button" role="menuitem" onClick={google} className="flex w-full items-center gap-3 rounded-[10px] px-3.5 py-3 text-left text-sm font-semibold text-ink hover:bg-white/[0.06]">
            <Icon name="calendar" className="h-4 w-4 text-brand-soft" /> {t("event.calendarGoogle")}
          </button>
          <button type="button" role="menuitem" onClick={ics} className="flex w-full items-center gap-3 rounded-[10px] px-3.5 py-3 text-left text-sm font-semibold text-ink hover:bg-white/[0.06]">
            <Icon name="calendar" className="h-4 w-4 text-brand-soft" /> {t("event.calendarIcs")}
          </button>
        </div>
        </div>
      )}
    </div>
  )
}
