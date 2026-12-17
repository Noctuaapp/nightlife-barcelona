"use client"

import { useState } from "react"

import { useFavorites } from "../../context/FavoritesContext"
import { useLanguage } from "../../context/LanguageContext"
import AuthGateModal from "../ui/AuthGateModal"
import Icon from "../ui/Icon"
import { toast } from "../ui/Toast"
import { track } from "../../lib/track"

type FavoriteButtonProps = {
  itemType: "club" | "event" | "club_event"
  itemId: number
  // "tile": recuadro pequeño (ficha de club). "icon": solo el corazón (barra fija del móvil).
  // "overlay": corazón redondo pequeño para ponerlo sobre la foto de una tarjeta de un listado.
  variant?: "full" | "tile" | "icon" | "overlay" | "glass" | "cine" | "cineIcon" | "cineTile" | "cineRow"
}

const REMINDER_OPTIONS = [
  { value: 0, key: "favorites.reminder_same_day" },
  { value: 1, key: "favorites.reminder_1_day" },
  { value: 3, key: "favorites.reminder_3_days" },
  { value: 7, key: "favorites.reminder_1_week" },
]

export default function FavoriteButton({
  itemType,
  itemId,
  variant = "full",
}: FavoriteButtonProps) {
  const { isFavorite, toggleFavorite, setReminder, getReminder } = useFavorites()
  const { t } = useLanguage()
  const [showAuthGate, setShowAuthGate] = useState(false)

  const active = isFavorite(itemType, itemId)
  // «Seguir» (29/11/2026): en los locales el botón es Seguir / Siguiendo (misma tabla de favoritos de siempre); al seguir uno
  // llegan avisos a la campana si cambia el horario, una sesión o una promo (supabase/150_seguir_locales.sql). Noches y eventos
  // siguen siendo «Guardar».
  const isClub = itemType === "club"
  const label = (on: boolean, short = false) =>
    isClub
      ? t(on ? (short ? "favorites.followingShort" : "favorites.following") : short ? "favorites.followShort" : "favorites.follow")
      : t(on ? (short ? "favorites.savedShort" : "favorites.saved") : short ? "favorites.saveShort" : "favorites.save")
  const showReminder = active && (itemType === "event" || itemType === "club_event")
  const currentReminder = getReminder(itemType, itemId)

  // Se anota cuando un local queda guardado (favorite_click: es el «Guardar» de las estadísticas de
  // los dueños) y, si no hay cuenta, que ha salido el aviso de registro (auth_gate_view): es el
  // momento de más valor para pedirla. Quitar un favorito no cuenta.
  const handleToggle = async () => {
    const wasSaved = active
    const ok = await toggleFavorite(itemType, itemId)
    if (ok && !wasSaved) track("favorite_click", { itemType, itemId, meta: { from: variant } })
    if (ok && !wasSaved && isClub) toast(t("favorites.followToast"), 4000)
    if (!ok) {
      setShowAuthGate(true)
      track("auth_gate_view", { itemType, itemId, meta: { reason: "favorite", from: variant } })
    }
  }

  // Antes, elegir una opción de aviso actualizaba el color del botón pero no decía nada más — y
  // como "el mismo día" ya viene marcado por defecto desde que se guarda (reminder_days_before: 0),
  // tocarlo no cambiaba nada visible: parecía que el toque no había hecho nada y no había manera de
  // "confirmarlo". Ahora cada toque, cambie o no el valor, muestra un aviso claro de que ha quedado
  // guardado.
  const handleReminder = async (value: number) => {
    await setReminder(itemType, itemId, value)
    toast(`✓ ${t(REMINDER_OPTIONS.find((o) => o.value === value)?.key || "")}`)
  }

  return (
    <>
      {variant === "glass" ? (
        // Ficha «cine» (11/12/2026): botón redondo de cristal sobre la foto de portada.
        <button
          type="button"
          onClick={handleToggle}
          aria-pressed={active}
          aria-label={label(active)}
          className={`cine-glass flex h-11 w-11 items-center justify-center rounded-full transition ${active ? "!border-[#f5a54a]/60 text-[#f5a54a]" : "text-[#f6f4fa]"}`}
        >
          <Icon name="heart" className={`h-5 w-5 ${active ? "fill-current" : ""}`} />
        </button>
      ) : variant === "cineIcon" || variant === "cineTile" ? (
        // Pase de las fichas de evento «cine» (11/12/2026): cuadrado con el icono (móvil) o casilla con el nombre (ordenador).
        <button
          type="button"
          onClick={handleToggle}
          aria-pressed={active}
          aria-label={variant === "cineIcon" ? label(active) : undefined}
          className={`cine-ghost ${variant === "cineIcon" ? "flex h-[54px] w-[54px] items-center justify-center" : "flex h-16 w-full min-w-0 flex-col items-center justify-center gap-[5px] px-1 text-xs font-extrabold"} ${active ? "!text-[#f5a54a]" : ""}`}
        >
          <Icon name="heart" className={`h-5 w-5 ${active ? "fill-current" : ""}`} />
          {variant === "cineTile" && <span className="max-w-full truncate">{label(active, true)}</span>}
        </button>
      ) : variant === "cineRow" ? (
        // Pase de la ficha del local (17/12/2026): «Seguir» junto a «Compartir», bajo «Cómo llegar», en el móvil y en el ordenador.
        <button
          type="button"
          onClick={handleToggle}
          aria-pressed={active}
          className={`cine-ghost flex h-12 w-full min-w-0 items-center justify-center gap-2 px-3 text-sm font-extrabold ${active ? "!text-[#f5a54a]" : ""}`}
        >
          <Icon name="heart" className={`h-5 w-5 shrink-0 ${active ? "fill-current" : "text-[#f5a54a]"}`} />
          <span className="truncate">{label(active, true)}</span>
        </button>
      ) : variant === "cine" ? (
        // Columna fija de la ficha en ordenador (11/12/2026): «Seguir» con la explicación de lo que pasa al seguir.
        <button type="button" onClick={handleToggle} aria-pressed={active} className="cine-ghost flex w-full items-center gap-3 px-4 py-3.5 text-left">
          <Icon name="heart" className={`h-5 w-5 shrink-0 text-[#f5a54a] ${active ? "fill-current" : ""}`} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold">{label(active)}</span>
            {isClub && !active && <span className="mt-0.5 block text-xs text-[#8f8a9f]">{t("cine.followHint")}</span>}
          </span>
        </button>
      ) : variant === "overlay" ? (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            handleToggle()
          }}
          aria-pressed={active}
          aria-label={label(active)}
          className={`act act-save act-solo flex h-10 w-10 items-center justify-center rounded-full ${active ? "act-on" : ""}`}
        >
          <Icon name="heart" className={`h-[18px] w-[18px] ${active ? "fill-current" : ""}`} />
        </button>
      ) : variant === "icon" ? (
        <button
          onClick={handleToggle}
          aria-pressed={active}
          aria-label={label(active)}
          className={`act act-save act-solo flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl ${active ? "act-on" : ""}`}
        >
          <Icon name="heart" className={`h-5 w-5 ${active ? "fill-current" : ""}`} />
        </button>
      ) : variant === "tile" ? (
        <button
          onClick={handleToggle}
          aria-pressed={active}
          className={`act act-save flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-ctl px-2 py-3 text-xs font-semibold ${active ? "act-on" : ""}`}
        >
          <Icon name="heart" className={`h-5 w-5 ${active ? "fill-current" : ""}`} />
          {label(active, true)}
        </button>
      ) : (
        <button
          onClick={handleToggle}
          aria-pressed={active}
          className={`act act-save flex w-full items-center justify-center gap-2 rounded-ctl px-6 py-3.5 text-sm font-semibold ${active ? "act-on" : ""}`}
        >
          <Icon name="heart" className={`h-4 w-4 ${active ? "fill-current" : ""}`} />
          {label(active)}
        </button>
      )}

      {showReminder && variant !== "icon" && variant !== "glass" && variant !== "cineIcon" && variant !== "cineTile" && variant !== "cineRow" && (
        <div className={`mt-3 rounded-ctl border border-white/10 bg-white/5 p-4 ${variant === "tile" ? "col-span-full" : ""}`}>
          <p className="mb-3 text-xs font-semibold text-zinc-400">{t("favorites.remindMe")}</p>
          <div className="flex flex-wrap gap-2">
            {REMINDER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleReminder(opt.value)}
                className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
                  currentReminder === opt.value
                    ? "bg-white text-black"
                    : "border border-white/10 bg-white/[0.04] text-white hover:bg-white/10"
                }`}
              >
                {currentReminder === opt.value && <Icon name="check" className="h-3.5 w-3.5" />}
                {t(opt.key)}
              </button>
            ))}
          </div>
        </div>
      )}

      <AuthGateModal
        open={showAuthGate}
        onClose={() => setShowAuthGate(false)}
        subtitleKey="authGate.subtitleFavorites"
        reason="favorite"
      />
    </>
  )
}
