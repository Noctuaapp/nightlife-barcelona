"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "../../lib/supabase"
import ArrowIcon from "../../components/ui/ArrowIcon"
import TermsText from "../../components/ui/TermsText"
import CountrySelect from "../../components/ui/CountrySelect"
import { useLanguage } from "../../context/LanguageContext"
import { track } from "../../lib/track"
import { safeNextPath } from "../../lib/nextPath"
import { consentComplete, readSignupConsent } from "../../lib/signupConsent"
import { USERNAME_MIN, cleanUsername, isUsernameTaken, usernameAvailable } from "../../lib/username"

export default function ConfirmAgePage() {
  const router = useRouter()
  const { t, locale } = useLanguage()
  const [checking, setChecking] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [confirmedAge, setConfirmedAge] = useState(false)
  const [birthDate, setBirthDate] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  // Quien entra con Google nunca pasa por el formulario de registro (Google no da usuario,
  // género ni país), así que esos campos se quedaban vacíos para siempre. Ahora, si al llegar
  // aquí el perfil todavía no tiene usuario, se piden en esta misma pantalla: el usuario es tan
  // obligatorio como la fecha de nacimiento; género y país son opcionales (27/10/2026).
  const [needsProfile, setNeedsProfile] = useState(false)
  const [username, setUsername] = useState("")
  const [gender, setGender] = useState("")
  const [country, setCountry] = useState("")
  // País y género son opcionales: van plegados tras un enlace para que la pantalla sea más corta
  // (03/11/2026). Si ya vienen rellenos (alta con email), se enseñan abiertos.
  const [showMore, setShowMore] = useState(false)

  useEffect(() => {
    const check = async () => {
      const { data } = await supabase.auth.getSession()
      if (!data.session) {
        router.replace("/login")
        return
      }
      const user = data.session.user
      const { data: profile } = await supabase
        .from("profiles")
        .select("terms_accepted_at, birth_year, username, gender, country")
        .eq("id", user.id)
        .maybeSingle()

      // Si el alta fue con email y hubo que confirmar el correo antes de tener sesión, el
      // username/género/país se quedaron solo en los metadatos de auth (signup los guarda ahí
      // además de en profiles, justo para este caso) — se sincronizan aquí, la primera vez que
      // hay sesión, en vez de perderse para siempre.
      const meta = user.user_metadata as { username?: string; country?: string; gender?: string } | null
      let finalUsername = profile?.username || null
      if (meta?.username && !profile?.username) {
        const { error: metaError } = await supabase.from("profiles").upsert({
          id: user.id,
          username: cleanUsername(meta.username),
          gender: profile?.gender || meta.gender || null,
          country: profile?.country || meta.country || null,
        })
        // Solo si se ha guardado de verdad (13/12/2026): si el nombre ya lo tenía otra persona, antes se daba por bueno y la
        // cuenta se quedaba sin nombre de usuario. Ahora se pide aquí, con el que eligió ya escrito para cambiarlo.
        if (!metaError) finalUsername = cleanUsername(meta.username)
        else track("confirm_age_error", { meta: { step: "meta", code: metaError.code || null } })
      }

      // Solo se salta esta pantalla si ya aceptó los términos Y tiene la edad guardada (las cuentas
      // antiguas sin año de nacimiento pasan por aquí una vez para confirmarla).
      if (consentComplete(profile)) {
        router.replace(safeNextPath())
        return
      }

      // Alta con correo: la casilla y la fecha de nacimiento se rellenaron en el formulario de registro,
      // pero sin sesión (hay que confirmar el correo) no se pudieron guardar en el perfil; quedaron en los
      // metadatos. Se pasan aquí, la primera vez que hay sesión, y no se vuelve a preguntar lo mismo.
      const signup = readSignupConsent(meta)
      if (signup && finalUsername) {
        const { error: syncError } = await supabase.from("profiles").upsert({
          id: user.id,
          terms_accepted_at: profile?.terms_accepted_at || signup.termsAcceptedAt,
          birth_year: profile?.birth_year || signup.birthYear,
        })
        if (!syncError) {
          track("confirm_age_done", { meta: { from: "signup" } })
          router.replace(safeNextPath())
          return
        }
        // Si no se pudo guardar, se enseña el formulario normal.
      }
      // Sin usuario (típico de entrar con Google, que no lo da) — se pide aquí mismo, junto con
      // el resto de datos obligatorios.
      if (!finalUsername) {
        setNeedsProfile(true)
        setGender(profile?.gender || meta?.gender || "")
        setCountry(profile?.country || meta?.country || "")
        // Nombre de usuario ya sugerido (editable): quien entra con Google no lo ha escrito nunca, y
        // pedirlo en blanco es un paso más. Es genérico a propósito: el usuario se enseña en público,
        // así que no se saca del nombre ni del correo de Google.
        setUsername(meta?.username ? cleanUsername(meta.username) : `noctambulo${Math.floor(1000 + Math.random() * 9000)}`)
      }
      setUserId(user.id)
      setChecking(false)
      track("confirm_age_view")
    }
    check()
  }, [router])

  const handleConfirm = async () => {
    setError("")
    if (needsProfile && !username.trim()) {
      setError(t("signup.error_fill_all"))
      return
    }
    if (needsProfile && cleanUsername(username).length < USERNAME_MIN) {
      setError(t("profile.username_too_short"))
      return
    }
    if (!acceptedTerms || !confirmedAge) {
      setError(t("consent.checkOne"))
      return
    }
    if (!birthDate) {
      setError(t("consent.birthDateRequired"))
      return
    }
    const bd = new Date(birthDate + "T00:00:00")
    const today = new Date()
    let age = today.getFullYear() - bd.getFullYear()
    if (today.getMonth() < bd.getMonth() || (today.getMonth() === bd.getMonth() && today.getDate() < bd.getDate())) age--
    if (isNaN(age) || age < 18) {
      setError(t("consent.under18"))
      return
    }
    if (!userId) return
    setSaving(true)
    // Nombre ya cogido: se avisa antes de guardar, en el idioma de la persona (antes salía el error de la base de datos).
    if (needsProfile && (await usernameAvailable(supabase, username, userId)) === false) {
      setSaving(false)
      setError(t("profile.username_taken"))
      return
    }
    const { error: upsertError } = await supabase.from("profiles").upsert({
      id: userId,
      terms_accepted_at: new Date().toISOString(),
      birth_year: bd.getFullYear(),
      ...(needsProfile
        ? { username: cleanUsername(username), gender: gender || null, country: country || null }
        : {}),
    })
    setSaving(false)
    if (upsertError) {
      // Mensaje entendible en vez del texto técnico de la base de datos; el código va a la analítica para verlo en el admin.
      setError(isUsernameTaken(upsertError) ? t("profile.username_taken") : t("consent.saveError"))
      track("confirm_age_error", { meta: { step: "save", code: upsertError.code || null } })
      return
    }
    track("confirm_age_done")
    // Vuelve a la página en la que estaba cuando se registró (Header pasa ?next=), no a la portada.
    router.replace(safeNextPath())
  }

  if (checking) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-night text-white">
        <p className="text-sm text-zinc-400">{t("common.loading")}</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-night px-4 text-white">
      <div className="w-full max-w-md rounded-card border border-white/10 bg-surface p-8">
        <h1 className="mb-3 text-2xl font-semibold">{t("consent.title")}</h1>
        <p className="mb-6 text-sm leading-relaxed text-zinc-300">{t("consent.body")}</p>

        {needsProfile && (
          <div className="mb-5 space-y-3">
            <input
              type="text"
              placeholder={t("signup.username")}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-ctl border border-white/15 bg-night px-4 py-3.5 text-base text-ink outline-none focus:border-brand transition"
            />
            {showMore || country || gender ? (
              <>
                <CountrySelect value={country} onChange={setCountry} locale={locale} placeholder={`${t("signup.country")} (${t("signup.optional")})`} />
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  style={{ colorScheme: "dark" }}
                  className="w-full rounded-ctl border border-white/15 bg-night px-4 py-3.5 text-base text-zinc-300 outline-none focus:border-brand transition"
                >
                  <option style={{ backgroundColor: "#18181b", color: "#fff" }} value="">
                    {`${t("signup.gender")} (${t("signup.optional")})`}
                  </option>
                  <option style={{ backgroundColor: "#18181b", color: "#fff" }} value="Hombre">
                    {t("signup.gender_male")}
                  </option>
                  <option style={{ backgroundColor: "#18181b", color: "#fff" }} value="Mujer">
                    {t("signup.gender_female")}
                  </option>
                  <option style={{ backgroundColor: "#18181b", color: "#fff" }} value="Prefiero no decirlo">
                    {t("signup.gender_unspecified")}
                  </option>
                </select>
              </>
            ) : (
              <button type="button" onClick={() => setShowMore(true)} className="px-1 text-sm font-semibold text-zinc-400 underline-offset-4 transition hover:text-ink hover:underline">
                {t("signup.moreOptional")}
              </button>
            )}
          </div>
        )}

        {/* Una sola casilla (03/11/2026): términos + mayoría de edad. La edad se sigue comprobando con la
            fecha de nacimiento de abajo (los menores de 18 no pasan). */}
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={acceptedTerms && confirmedAge}
            onChange={(e) => {
              setAcceptedTerms(e.target.checked)
              setConfirmedAge(e.target.checked)
            }}
            className="mt-1 h-4 w-4 flex-shrink-0 rounded accent-[#7c5cff]"
          />
          <span className="text-sm leading-relaxed text-zinc-400">
            <TermsText newTab /> {t("consent.ageConfirm")}
          </span>
        </label>

        <div className="mt-5">
          <label className="mb-2 block px-1 text-sm text-zinc-300">{t("consent.birthDate")}</label>
          <input
            type="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            min="1900-01-01"
            max={new Date().toISOString().slice(0, 10)}
            style={{ colorScheme: "dark" }}
            className="w-full rounded-ctl border border-white/15 bg-night px-5 py-4 text-zinc-300 outline-none transition focus:border-brand"
          />
          <p className="mt-2 px-1 text-xs leading-relaxed text-zinc-400">
            {t("birthYear.help")}
          </p>
        </div>

        {error && <p className="mt-4 text-sm font-semibold text-red-300">{error}</p>}

        <button
          onClick={handleConfirm}
          disabled={saving}
          className="btn-pill btn-primary mt-6 flex w-full items-center justify-center gap-2 py-4 disabled:opacity-50"
        >
          {saving ? t("profile.saving") : (<>{t("consent.continue")} <ArrowIcon className="h-4 w-4" /></>)}
        </button>
      </div>
    </main>
  )
}
