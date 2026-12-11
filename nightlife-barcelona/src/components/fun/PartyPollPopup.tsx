"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { usePagePath } from "../../lib/pagePath"
import { Share2, Timer, X } from "lucide-react"
import NocOwl from "../mascot/NocOwl"
import { useOwnLevelColor } from "../mascot/NocSays"
import { supabase } from "../../lib/supabase"
import { useLanguage } from "../../context/LanguageContext"
import type { PartyPoll } from "../../lib/partyPolls"
import { madridDayNumber } from "../../lib/partyPollDay"
import { track } from "../../lib/track"
import { readLocalVotes, recordLocalVote, votedOnDay } from "../../lib/partyPollLocal"
import { setPopupState, usePopupSlot } from "../../lib/popupGate"
import { DOTS, dotsFilled, shareText, verdictOwlMood, verdictText } from "../../lib/pollVerdict"
import AuthGateModal from "../ui/AuthGateModal"

// Juego "¿Qué prefieres?" (pedido por Jordi: "encuestas rollo el juego que preferirías... ambiente
// fiesta y cachondeo"). Decisiones: sale como popup al entrar y NO da XP, es solo por diversión.
//
// Cuándo aparece:
//   - A todo el mundo (30/10/2026; antes solo con sesión). Con cuenta, los votos van a su cuenta
//     (party_poll_votes) y no se guarda nada en el navegador. Sin cuenta, el voto es anónimo
//     (party_poll_anon_votes) y para no repetirle la pregunta se guarda en el dispositivo una marca
//     de qué votó. Desde el 07/12/2026 esa marca ya no depende del banner de cookies (se trata como «qué avisos
//     has visto», igual que el aviso de registro) y la encuesta sale a todo el mundo: antes, quien no aceptaba
//     las cookies —la mayoría— no la veía nunca.
//   - Quien juega sin cuenta no ha confirmado que es mayor de edad, así que NO recibe las preguntas
//     que hablan de alcohol (ALCOHOL_POLL_IDS en lib/partyPolls.ts, pedido por Jordi el 30/10/2026):
//     esas solo salen con cuenta.
//   - UNA encuesta al día (pedido por Jordi: "quiero que salga una encuesta al día"), la misma
//     para todo el mundo ese día — ver pollOfTheDay() en lib/partyPolls.ts. Si ya votó hoy (día
//     de Barcelona), no sale más hasta mañana. Si cierra sin votar, vuelve a salir en su próxima
//     visita de ese mismo día.
//   - Unos segundos después de entrar, nunca en admin / login / registro. Se vuelve a comprobar
//     cuando cambia el día, al volver a la pestaña o a la app (móvil en segundo plano toda la
//     noche) y al iniciar sesión. Antes solo se miraba una vez por carga de la web: con la app
//     abierta desde el día anterior no salía hasta cerrar sesión y volver a entrar (25/10/2026).
//   - Tras votar ve los porcentajes de todo el mundo. Nada de "Otra": mañana, la siguiente.
//   - El veredicto (05/11/2026, lib/pollVerdict.ts): además de los porcentajes, Noc le dice cómo le ha ido
//     contra el resto («eres de los raros», «ciudad dividida»…), con 20 puntos que muestran qué parte
//     de la gente piensa como él/ella, y un botón para compartirlo (el enlace lleva ?utm_source=poll
//     para saber cuánta gente llega por ahí). Con menos de 8 votos solo dice que es de los primeros.
//   - Toques sin querer (04/11/2026): tocar fuera de la tarjeta YA NO la cierra (antes un toque suelto al
//     aparecer la hacía desaparecer y ese día no volvía), y durante los primeros instantes los botones
//     no responden, para que el toque que iba dirigido a la página de debajo no se cuele como un voto o
//     un cierre. Se cierra con la X, con Escape o con «Cerrar» después de votar.
//   - Cola de avisos (03/11/2026, lib/popupGate.ts): ya no sale a la vez que el banner de cookies ni
//     que el aviso de registro. Pasados los segundos de espera, espera su turno: después de las
//     cookies y antes del registro, y con una pausa entre uno y otro.

const EXCLUDED_PREFIXES = ["/admin", "/login", "/signup", "/confirm-age", "/blocked", "/profile/change-password", "/recuperar"]
const SHOW_DELAY_MS = 6000
// Tiempo tras aparecer en el que los botones aún no responden (el dedo suele seguir en la pantalla).
const TOUCH_GUARD_MS = 700

// Día (de Barcelona) en que ya se comprobó, en memoria: navegar entre páginas el mismo día no lo
// vuelve a disparar, pero al día siguiente sí.
let checkedDay: number | null = null

// Cuándo empezó la visita (11/12/2026, «hay gente a la que no le sale la encuesta»). Antes la espera de SHOW_DELAY_MS
// volvía a empezar en cada cambio de página: quien pasaba de una ficha a otra en menos de 6 s no la veía nunca. Ahora
// cuenta desde que se abrió la web: al cambiar de página solo se espera lo que falte.
let visitStartedAt: number | null = null
const remainingDelay = (): number => {
  const now = Date.now()
  if (visitStartedAt === null) visitStartedAt = now
  return Math.max(0, SHOW_DELAY_MS - (now - visitStartedAt))
}

// Las 365 preguntas en 8 idiomas pesan: se cargan aparte, la primera vez que hacen falta, y no en cada página (07/12/2026).
type PollsLib = typeof import("../../lib/partyPolls")
let pollsLib: PollsLib | null = null
const loadPollsLib = async (): Promise<PollsLib> => (pollsLib ??= await import("../../lib/partyPolls"))

const UI = {
  es: { title: "¿Qué preferirías?", or: "VS", adult: "+18 · sin filtro", close: "Cerrar", yours: "Tu elección", fun: "La de hoy. Nadie ve lo que votas, solo el total. Sé sincero/a.", tomorrow: "Vuelve mañana, que la próxima es peor.", share: "Compartir", copied: "Enlace copiado", likeYou: "piensa como tú", nextIn: "Sale en {t}.", left: "Quedan {t}" },
  ca: { title: "Què preferiries?", or: "VS", adult: "+18 · sense filtre", close: "Tancar", yours: "La teva tria", fun: "La d'avui. Ningú veu què votes, només el total. Sigues sincer/a.", tomorrow: "Torna demà, que la propera és pitjor.", share: "Compartir", copied: "Enllaç copiat", likeYou: "pensa com tu", nextIn: "Surt d'aquí a {t}.", left: "Queden {t}" },
  en: { title: "Would you rather?", or: "VS", adult: "18+ · no filter", close: "Close", yours: "Your pick", fun: "Today's one. Nobody sees your vote, only the totals. Be honest.", tomorrow: "Come back tomorrow, the next one's worse.", share: "Share", copied: "Link copied", likeYou: "think like you", nextIn: "Drops in {t}.", left: "{t} left" },
  // 07/12/2026: el resto de idiomas de la web (antes veían la encuesta en inglés).
  de: { title: "Was wäre dir lieber?", or: "VS", adult: "18+ · ungefiltert", close: "Schließen", yours: "Deine Wahl", fun: "Die von heute. Niemand sieht deine Stimme, nur das Ergebnis. Sei ehrlich.", tomorrow: "Komm morgen wieder, die nächste ist schlimmer.", share: "Teilen", copied: "Link kopiert", likeYou: "denken wie du", nextIn: "Kommt in {t}.", left: "Noch {t}" },
  fr: { title: "Tu préfères ?", or: "VS", adult: "18+ · sans filtre", close: "Fermer", yours: "Ton choix", fun: "Celle du jour. Personne ne voit ton vote, seulement le total. Sois honnête.", tomorrow: "Reviens demain, la prochaine est pire.", share: "Partager", copied: "Lien copié", likeYou: "pensent comme toi", nextIn: "Elle arrive dans {t}.", left: "Encore {t}" },
  it: { title: "Preferiresti?", or: "VS", adult: "18+ · senza filtri", close: "Chiudi", yours: "La tua scelta", fun: "Quella di oggi. Nessuno vede il tuo voto, solo il totale. Sii sincero.", tomorrow: "Torna domani, la prossima è peggio.", share: "Condividi", copied: "Link copiato", likeYou: "la pensa come te", nextIn: "Arriva tra {t}.", left: "Mancano {t}" },
  nl: { title: "Wat heb je liever?", or: "VS", adult: "18+ · zonder filter", close: "Sluiten", yours: "Jouw keuze", fun: "Die van vandaag. Niemand ziet wat je stemt, alleen het totaal. Wees eerlijk.", tomorrow: "Kom morgen terug, de volgende is erger.", share: "Delen", copied: "Link gekopieerd", likeYou: "denkt zoals jij", nextIn: "Komt over {t}.", left: "Nog {t}" },
  pt: { title: "O que preferias?", or: "VS", adult: "18+ · sem filtro", close: "Fechar", yours: "A tua escolha", fun: "A de hoje. Ninguém vê o teu voto, só o total. Sê sincero.", tomorrow: "Volta amanhã, que a próxima é pior.", share: "Partilhar", copied: "Link copiado", likeYou: "pensa como tu", nextIn: "Sai daqui a {t}.", left: "Faltam {t}" },
}
type UiLocale = keyof typeof UI

type Results = { a: number; b: number }

// Diseño de «cara a cara» (07/12/2026, «que sea más atractivo y visual»). Cada opción es una baldosa grande con su color
// (A rosa y B azul, como dos equipos) y entre las dos un sello «VS». Al votar, la que elegiste se queda encendida con
// «Tu elección», la otra se apaga, cada una se llena hasta su porcentaje y los números cuentan hasta el total. Los
// puntos del veredicto se encienden en el color de tu lado.
const SIDES = [
  { from: "#d6336c", to: "#6b1f5f", glow: "rgba(214,51,108,0.5)", dot: "#ff7fb0" },
  { from: "#0f96b0", to: "#2a3d9e", glow: "rgba(15,150,176,0.5)", dot: "#6fe2f5" },
] as const

// Cuenta de 0 al porcentaje en ~0,8 s cuando llegan los resultados (sin animación si el móvil la tiene reducida).
function useCountUp(target: number, run: boolean): number {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!run) {
      setValue(0)
      return
    }
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setValue(target)
      return
    }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 800)
      setValue(Math.round(target * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, run])
  return value
}

// Minutos que faltan para la medianoche de Madrid, que es cuando cambia la pregunta (madridDayNumber).
function minutesToNextPoll(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now)
  const h = Number(parts.find((x) => x.type === "hour")?.value ?? 0)
  const m = Number(parts.find((x) => x.type === "minute")?.value ?? 0)
  return Math.max(1, 24 * 60 - (h * 60 + m))
}
function formatWait(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  // Espacios que no se parten: «4 h 22 min» nunca se corta a media línea.
  return h > 0 ? `${h}\u00a0h\u00a0${m}\u00a0min` : `${m}\u00a0min`
}

// Chispas al votar: direcciones fijas (no aleatorias, para que el render sea estable).
const SPARKS = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2
  const r = 70 + (i % 3) * 22
  return { dx: Math.round(Math.cos(a) * r), dy: Math.round(Math.sin(a) * r * 0.55), size: 6 + (i % 3) * 2 }
})

function localStore(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export default function PartyPollPopup() {
  const pathname = usePagePath() || ""
  const { locale, t } = useLanguage()
  const ui = UI[(locale in UI ? locale : "en") as UiLocale]

  const [open, setOpen] = useState(false)
  const [poll, setPoll] = useState<PartyPoll | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  // true = juega sin cuenta (voto anónimo, con permiso de cookies para recordarlo).
  const [anon, setAnon] = useState(false)
  const [choice, setChoice] = useState<0 | 1 | null>(null)
  const [results, setResults] = useState<Results | null>(null)
  const [sending, setSending] = useState(false)
  const [mounted, setMounted] = useState(false)
  // Puntos del veredicto encendidos (se encienden uno a uno un instante después de votar) y aviso de
  // «enlace copiado» cuando el móvil no tiene menú de compartir.
  const [dotsOn, setDotsOn] = useState(false)
  // La barra del «tira y afloja» sale del 50/50 y se desliza hasta el reparto real un instante después de votar.
  const [splitOn, setSplitOn] = useState(false)
  const [copied, setCopied] = useState(false)
  // Ventana de cuenta que ofrece el enlace de después de votar (solo sin cuenta).
  const [showGate, setShowGate] = useState(false)
  // false durante los primeros instantes tras abrirse (ver TOUCH_GUARD_MS).
  const [touchReady, setTouchReady] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  // Noc con el color del nivel de Club Noctua de quien juega (antes salía siempre gris).
  const levelColor = useOwnLevelColor()
  // Porcentajes que cuentan hacia arriba al ver los resultados (ver useCountUp).
  const totalVotes = results ? results.a + results.b : 0
  const countA = useCountUp(totalVotes ? Math.round((results!.a / totalVotes) * 100) : 0, results !== null)
  const countB = useCountUp(totalVotes ? Math.round((results!.b / totalVotes) * 100) : 0, results !== null)
  // Sube cada vez que hay que volver a mirar (pestaña visible otra vez, sesión iniciada).
  const [recheck, setRecheck] = useState(0)
  // Cola de avisos: `waiting` = ya está preparada y va a salir; `armed` = ya pasaron los segundos de
  // espera; `slot` = le toca (no hay otro aviso en pantalla).
  const slot = usePopupSlot("poll")
  const [waiting, setWaiting] = useState(false)
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    const bump = () => {
      if (document.visibilityState === "visible" && checkedDay !== madridDayNumber()) setRecheck((n) => n + 1)
    }
    document.addEventListener("visibilitychange", bump)
    window.addEventListener("focus", bump)
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") {
        checkedDay = null
        setRecheck((n) => n + 1)
      }
    })
    return () => {
      document.removeEventListener("visibilitychange", bump)
      window.removeEventListener("focus", bump)
      sub.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    setMounted(true)
    if (visitStartedAt === null) visitStartedAt = Date.now()
  }, [])

  useEffect(() => {
    if (open) return
    if (checkedDay === madridDayNumber()) return
    if (EXCLUDED_PREFIXES.some((p) => pathname.startsWith(p))) return

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    // El día solo se da por comprobado cuando la encuesta ya salió o no hay nada que enseñar. Si se
    // marcara al preparar, cambiar de página antes de que pasen los segundos de espera cancelaba el
    // aviso y ya no volvía a salir ese día (corregido el 30/10/2026). Ahora, al acabar la espera solo se
    // «arma»: sale cuando le toca en la cola de avisos (ver más abajo).
    const schedule = (todays: PartyPoll) => {
      setPoll(todays)
      setChoice(null)
      setResults(null)
      setWaiting(true)
      timer = setTimeout(() => {
        if (!cancelled) setArmed(true)
      }, remainingDelay())
    }

    const prepare = async () => {
      const { data: sessionData } = await supabase.auth.getSession()
      const uid = sessionData.session?.user.id ?? null
      if (cancelled) return
      const today = madridDayNumber()

      // Sin cuenta: lo votado se recuerda en el dispositivo (lib/partyPollLocal.ts) para no repetirlo.
      if (!uid) {
        const local = readLocalVotes(localStore())
        if (votedOnDay(local, today)) {
          checkedDay = today
          return
        }
        const lib = await loadPollsLib()
        if (cancelled) return
        const todays = lib.pollOfTheDay(new Set(Object.keys(local)), today, { allowAlcohol: false })
        if (!todays) {
          checkedDay = today
          return
        }
        setUserId(null)
        setAnon(true)
        schedule(todays)
        return
      }

      const { data: mine, error } = await supabase
        .from("party_poll_votes")
        .select("poll_id, created_at")
        .eq("user_id", uid)
      // Si la tabla aún no existe (SQL sin ejecutar) o falla la consulta, no se enseña nada.
      if (error || cancelled) return
      const rows = (mine || []) as { poll_id: string; created_at: string }[]
      const voted = new Set(rows.map((v) => v.poll_id))
      if (rows.some((v) => madridDayNumber(new Date(v.created_at)) === today)) {
        checkedDay = today
        return
      }
      // Lo votado antes en este dispositivo sin cuenta tampoco se repite.
      {
        const local = readLocalVotes(localStore())
        if (votedOnDay(local, today)) {
          checkedDay = today
          return
        }
        Object.keys(local).forEach((id) => voted.add(id))
      }
      const lib = await loadPollsLib()
      if (cancelled) return
      const todays = lib.pollOfTheDay(voted, today, { allowAlcohol: true })
      if (!todays) {
        checkedDay = today
        return
      }
      setUserId(uid)
      setAnon(false)
      schedule(todays)
    }
    prepare()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      setWaiting(false)
      setArmed(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, recheck])

  // Sale cuando ya pasó la espera Y le toca en la cola de avisos.
  useEffect(() => {
    if (!armed || !slot || open) return
    checkedDay = madridDayNumber()
    setArmed(false)
    setWaiting(false)
    setOpen(true)
  }, [armed, slot, open])

  // Le cuenta a la cola si está abierta o a punto de salir (el aviso de registro espera por ella).
  useEffect(() => {
    setPopupState("poll", { open, pending: waiting && !open })
  }, [open, waiting])
  useEffect(() => () => setPopupState("poll", { open: false, pending: false }), [])


  const close = useCallback(() => setOpen(false), [])

  // Los puntos del veredicto se encienden después de que las barras se hayan movido.
  useEffect(() => {
    if (!results) {
      setDotsOn(false)
      setSplitOn(false)
      return
    }
    const id = window.setTimeout(() => setDotsOn(true), 450)
    const split = window.setTimeout(() => setSplitOn(true), 60)
    return () => {
      window.clearTimeout(id)
      window.clearTimeout(split)
    }
  }, [results])

  useEffect(() => {
    if (!open) {
      setTouchReady(false)
      return
    }
    const id = window.setTimeout(() => setTouchReady(true), TOUCH_GUARD_MS)
    return () => window.clearTimeout(id)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close()
    }
    window.addEventListener("keydown", onKey)
    dialogRef.current?.focus()
    return () => window.removeEventListener("keydown", onKey)
  }, [open, close])

  const vote = async (picked: 0 | 1) => {
    if (!poll || choice !== null || sending) return
    if (!anon && !userId) return
    setSending(true)
    setChoice(picked)
    // Un toque corto en el móvil al votar (donde se puede; en iPhone no hace nada).
    try {
      navigator.vibrate?.(12)
    } catch {
      /* sin vibración, sin problema */
    }
    const { error } = anon
      ? await supabase.from("party_poll_anon_votes").insert({ poll_id: poll.id, choice: picked })
      : await supabase.from("party_poll_votes").insert({ poll_id: poll.id, choice: picked, user_id: userId })
    // Se recuerda en este dispositivo solo si el voto se guardó y hay permiso de cookies.
    if (!error) recordLocalVote(localStore(), poll.id, madridDayNumber())
    track("party_poll_vote", { itemType: "poll", itemName: poll.id, meta: { choice: picked } })
    const { data } = await supabase.rpc("party_poll_results", { p_poll_id: poll.id })
    const row = Array.isArray(data) ? data[0] : data
    // Si por lo que sea no llegan los totales, al menos se cuenta su propio voto.
    setResults({
      a: Number(row?.votes_a ?? (picked === 0 ? 1 : 0)),
      b: Number(row?.votes_b ?? (picked === 1 ? 1 : 0)),
    })
    setSending(false)
  }

  // Tras votar sin cuenta (15/11/2026): un enlace discreto, no un aviso. Votar sigue siendo libre (decisión del 30/10); lo
  // que se ofrece es lo único que de verdad se gana con cuenta aquí: las preguntas +18 y que los votos queden en la cuenta.
  const openGate = () => {
    setShowGate(true)
    track("auth_gate_view", { itemType: "poll", itemName: poll?.id ?? null, meta: { reason: "poll", from: "verdict" } })
  }
  const gate = <AuthGateModal open={showGate} onClose={() => setShowGate(false)} reason="poll" aboveOverlays />

  if (!mounted || !open) return showGate ? gate : null

  // pollsLib ya está cargada: `poll` solo existe después de cargarla.
  const text = poll && pollsLib ? pollsLib.pollText(poll, locale) : null
  const total = results ? results.a + results.b : 0
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0)
  const mineCount = results && choice !== null ? (choice === 0 ? results.a : results.b) : 0
  const verdict = results && poll && choice !== null ? verdictText(locale, mineCount, total, poll.id) : null

  const shareVerdict = async () => {
    if (!verdict || !text || choice === null || !poll) return
    const message = shareText(locale, choice === 0 ? text.a : text.b, verdict.bucket, verdict.pct, text)
    const url = `${window.location.origin}/?utm_source=poll`
    track("share_click", { itemType: "poll", itemName: poll.id })
    try {
      if (navigator.share) {
        await navigator.share({ title: "Noctua", text: message, url })
        return
      }
      await navigator.clipboard.writeText(`${message} ${url}`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      /* quien cierra el menú de compartir no ha hecho nada malo */
    }
  }

  const option = (idx: 0 | 1, label: string) => {
    const shownPct = idx === 0 ? countA : countB
    const mine = choice === idx
    const showing = results !== null
    const side = SIDES[idx]
    const faded = choice !== null && !mine
    return (
      <button
        type="button"
        onClick={() => vote(idx)}
        disabled={choice !== null || !touchReady}
        aria-pressed={mine}
        className={`poll-anim relative flex min-h-[112px] w-full items-center gap-3 overflow-hidden rounded-[22px] px-5 py-5 text-left text-white transition-[filter,box-shadow,transform] duration-500 active:scale-[0.98] disabled:active:scale-100 ${
          choice === null ? "hover:brightness-110" : ""
        }`}
        style={{
          background: `linear-gradient(135deg, ${side.from}, ${side.to})`,
          // La que no elegiste conserva su color (es el que se ve en la barra), pero apagado.
          filter: faded ? "saturate(0.35) brightness(0.62)" : "none",
          boxShadow: mine ? `0 16px 36px -12px ${side.glow}, inset 0 0 0 2px rgba(255,255,255,0.9)` : "inset 0 0 0 1px rgba(255,255,255,0.1)",
          animation: mine
            ? "pollPop 0.45s cubic-bezier(.3,1.6,.5,1)"
            : `${idx === 0 ? "pollInL" : "pollInR"} 0.55s cubic-bezier(.2,1,.3,1) ${idx === 0 ? "0s" : "0.07s"} both`,
        }}
      >
        {/* Brillo de la baldosa (arriba a la izquierda) */}
        <span aria-hidden="true" className="pointer-events-none absolute -left-10 -top-12 h-32 w-32 rounded-full bg-white/15 blur-2xl" />
        {/* Chispas al elegirla */}
        {mine && (
          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2">
            {SPARKS.map((k, i) => (
              <span
                key={i}
                className="poll-anim absolute rounded-full"
                style={{
                  width: k.size,
                  height: k.size,
                  background: i % 2 ? "#fff" : side.dot,
                  ["--dx" as string]: `${k.dx}px`,
                  ["--dy" as string]: `${k.dy}px`,
                  animation: `pollSpark 0.7s cubic-bezier(.15,.8,.3,1) ${(i % 4) * 0.02}s both`,
                }}
              />
            ))}
          </span>
        )}
        <span className="relative min-w-0 flex-1">
          <span className="block text-[17px] font-extrabold leading-snug tracking-tight [text-wrap:balance]">{label}</span>
          {showing && mine && (
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-black text-[#0a0910]">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
              {ui.yours}
            </span>
          )}
        </span>
        {showing && <span className="relative shrink-0 font-display text-[2.1rem] leading-none tabular-nums">{shownPct}%</span>}
      </button>
    )
  }

  // Reparto para la barra: lo de A (rosa) a la izquierda, lo de B (azul) a la derecha.
  const splitA = splitOn && results ? pct(results.a) : 50
  const knobAt = Math.min(92, Math.max(8, splitA))

  return (
    <>
    {createPortal(
    <div
      className="fixed inset-0 z-[1100] flex items-end justify-center bg-night/80 p-4 sm:items-center"
      style={{ animation: "pollFade 0.25s ease-out" }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="party-poll-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="relative isolate max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-card border border-white/10 bg-surface p-6 shadow-2xl"
        // El foco va al diálogo al abrirse (para Escape y lectores de pantalla), pero sin el anillo
        // morado global de :focus-visible alrededor de toda la tarjeta.
        style={{ animation: "pollRise 0.45s cubic-bezier(.2,1.2,.4,1)", outline: "none" }}
      >
        {/* Los dos colores de las opciones, muy suaves, en las esquinas de la tarjeta */}
        <span aria-hidden="true" className="pointer-events-none absolute -left-20 -top-24 -z-10 h-56 w-56 rounded-full blur-3xl" style={{ background: "rgba(214,51,108,0.22)" }} />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-20 -z-10 h-56 w-56 rounded-full blur-3xl" style={{ background: "rgba(15,150,176,0.2)" }} />
        <button type="button" onClick={close} disabled={!touchReady} aria-label={ui.close} className="absolute right-4 top-4 rounded-full p-2 text-zinc-400 transition hover:text-ink disabled:opacity-60">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3">
          <NocOwl size={56} mood={verdict ? verdictOwlMood(verdict.bucket) : "party"} levelColor={levelColor} />
          <div className="min-w-0">
            <h2 id="party-poll-title" className="font-display text-2xl text-ink">{ui.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {poll && pollsLib?.isAlcoholPoll(poll) && (
                <span className="inline-block rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black text-[#0a0910]">{ui.adult}</span>
              )}
              {/* Lo que le queda a la pregunta de hoy (cambia a medianoche) */}
              {!results && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-zinc-200 tabular-nums">
                  <Timer size={12} aria-hidden="true" className="shrink-0" />
                  {ui.left.replace("{t}", formatWait(minutesToNextPoll()))}
                </span>
              )}
            </div>
          </div>
        </div>

        {text && (
          <>
            <div className="mt-5 flex flex-col">
              {option(0, text.a)}
              {/* Junta entre las dos: antes de votar, el sello «VS»; después, la barra del tira y afloja con el sello
                  deslizándose hasta el reparto real (rosa = la de arriba, azul = la de abajo). */}
              <div
                aria-hidden="true"
                className="relative z-10 transition-[height] duration-500 ease-out"
                style={{ height: results ? 56 : 10 }}
              >
                <div
                  className="absolute inset-x-1 top-1/2 flex h-3 -translate-y-1/2 overflow-hidden rounded-full transition-opacity duration-300"
                  style={{ opacity: results ? 1 : 0 }}
                >
                  <span className="h-full" style={{ width: `${splitA}%`, background: `linear-gradient(90deg, ${SIDES[0].to}, ${SIDES[0].from})`, transition: "width 0.9s cubic-bezier(.2,.8,.2,1)" }} />
                  <span className="h-full w-[3px] shrink-0 bg-[#0a0910]" />
                  <span className="h-full flex-1" style={{ background: `linear-gradient(90deg, ${SIDES[1].from}, ${SIDES[1].to})` }} />
                </div>
                <span
                  className={`poll-anim absolute top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white/25 bg-[#0a0910] font-display text-[15px] text-white shadow-[0_8px_20px_rgba(0,0,0,0.6)] transition-[left,rotate] duration-[900ms] ${
                    results ? "rotate-0" : "-rotate-6"
                  }`}
                  style={{ left: `${knobAt}%`, transitionTimingFunction: "cubic-bezier(.2,.8,.2,1)", animation: "pollStamp 0.5s cubic-bezier(.3,1.5,.5,1) 0.22s both" }}
                >
                  {ui.or}
                </span>
              </div>
              {option(1, text.b)}
            </div>

            {verdict ? (
              <div className="mt-4">
                <div className="rounded-2xl border bg-[#14111c] p-4" style={{ animation: "pollRise 0.5s cubic-bezier(.2,1.2,.4,1)", borderColor: `${SIDES[choice ?? 0].dot}40` }}>
                  <p className="font-display text-xl leading-tight text-white">{verdict.title}</p>
                  <p className="mt-1.5 text-[13px] leading-snug text-zinc-300">{verdict.line}</p>
                  {verdict.bucket !== "early" && (
                    <div className="mt-4 flex flex-col gap-3 min-[360px]:flex-row min-[360px]:items-center min-[360px]:gap-4" aria-hidden="true">
                      <div className="grid w-full grid-cols-10 gap-1.5 min-[360px]:flex-1">
                        {Array.from({ length: DOTS }, (_, i) => (
                          <span
                            key={i}
                            className={`aspect-square rounded-full transition-colors duration-300 motion-reduce:transition-none ${dotsOn && i < dotsFilled(verdict.pct) ? "" : "bg-white/[0.12]"}`}
                            style={{ transitionDelay: `${i * 35}ms`, ...(dotsOn && i < dotsFilled(verdict.pct) ? { background: SIDES[choice ?? 0].dot } : {}) }}
                          />
                        ))}
                      </div>
                      <div className="flex shrink-0 items-baseline gap-2 min-[360px]:block min-[360px]:text-right">
                        <p className="font-display text-3xl leading-none tabular-nums text-white">{verdict.pct}%</p>
                        <p className="text-[11px] font-semibold text-zinc-400 min-[360px]:mt-1">{ui.likeYou}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={shareVerdict}
                    className="btn-pill btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-sm active:scale-95"
                  >
                    <Share2 size={15} aria-hidden="true" className="shrink-0" /> {copied ? ui.copied : ui.share}
                  </button>
                  <button type="button" onClick={close} className="btn-pill btn-secondary px-4 py-3 text-sm active:scale-95">
                    {ui.close}
                  </button>
                </div>
                <p className="mt-3 text-center text-xs leading-snug text-muted">
                  {ui.tomorrow} {ui.nextIn.replace("{t}", formatWait(minutesToNextPoll()))}
                </p>
                {anon && !userId && (
                  <button
                    type="button"
                    onClick={openGate}
                    className="mt-2 block w-full text-center text-xs font-semibold leading-snug text-zinc-300 underline-offset-4 transition hover:text-white hover:underline"
                  >
                    {t("authGate.ctaPoll")}
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-4 min-h-[40px] text-xs leading-snug text-muted">{ui.fun}</p>
            )}
          </>
        )}
      </div>
      <style>{`
        @keyframes pollFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes pollRise { from { opacity: 0; transform: translateY(24px) scale(.97) } to { opacity: 1; transform: none } }
        @keyframes pollInL { from { opacity: 0; transform: translateX(-28px) rotate(-1.5deg) } to { opacity: 1; transform: none } }
        @keyframes pollInR { from { opacity: 0; transform: translateX(28px) rotate(1.5deg) } to { opacity: 1; transform: none } }
        @keyframes pollStamp { from { opacity: 0; transform: scale(2.2) } 60% { opacity: 1; transform: scale(.92) } to { opacity: 1; transform: scale(1) } }
        @keyframes pollPop { 0% { transform: scale(1) } 40% { transform: scale(1.035) } 100% { transform: scale(1) } }
        @keyframes pollSpark { from { opacity: 1; transform: translate(-50%, -50%) scale(1) } to { opacity: 0; transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(.4) } }
        @media (prefers-reduced-motion: reduce) { .poll-anim { animation: none !important } }
      `}</style>
    </div>,
    document.body
  )}
    {gate}
    </>
  )
}
