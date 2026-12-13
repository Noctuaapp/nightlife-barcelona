"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Check, Eye, EyeOff } from "lucide-react"
import { supabase } from "../../lib/supabase"
import { safeNextPath } from "../../lib/nextPath"
import { cityPath } from "../../lib/cities"
import { useSelectedCity } from "../../lib/previewCity"
import { track } from "../../lib/track"
import CountrySelect from "../../components/ui/CountrySelect"
import { useLanguage } from "../../context/LanguageContext"
import Header from "../../components/layout/Header"
import BottomNav from "../../components/layout/BottomNav"
import GoogleButton from "../../components/auth/GoogleButton"
import { consentMetadata } from "../../lib/signupConsent"
import { USERNAME_MIN, cleanUsername, usernameAvailable } from "../../lib/username"
import { parsePasswordIssue, passwordIssueCode, passwordIssueText } from "../../lib/authErrors"
import CaptchaBox from "../../components/auth/CaptchaBox"
import { captchaEnabled, captchaOptions, CAPTCHA_PENDING_MESSAGE } from "../../lib/captcha"
import NightBackdrop from "../../components/ui/NightBackdrop"

// Dominios de correo temporal/desechable más usados (10 minutos, buzones de un solo uso, etc.).
// Confirmar el correo ya filtra direcciones inventadas o mal escritas (el enlace nunca llega),
// pero no filtra estas, porque sí reciben el correo de verdad — solo que a nadie que vaya a
// volver. La lista no es exhaustiva (salen dominios nuevos constantemente) pero cubre los que
// más se repiten.
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com", "10minutemail.com", "10minutemail.net", "20minutemail.com",
  "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamail.biz",
  "guerrillamail.de", "temp-mail.org", "tempmail.com", "tempmail.net", "tempmailo.com",
  "throwawaymail.com", "yopmail.com", "yopmail.net", "yopmail.fr", "trashmail.com",
  "trashmail.net", "getnada.com", "maildrop.cc", "sharklasers.com", "dispostable.com",
  "mytemp.email", "fakeinbox.com", "mailnesia.com", "emailondeck.com", "mohmal.com",
  "moakt.com", "33mail.com", "spamgourmet.com", "mintemail.com", "mail-temporaire.fr",
  "discard.email", "discardmail.com", "tempinbox.com", "fakemailgenerator.com",
  "burnermail.io", "crazymailing.com", "emailtemporario.com.br", "correotemporal.org",
  "tempr.email", "inboxkitten.com", "luxusmail.org", "mailcatch.com", "spam4.me",
])

function isDisposableEmail(value: string): boolean {
  const domain = value.split("@")[1]?.toLowerCase().trim()
  return !!domain && DISPOSABLE_EMAIL_DOMAINS.has(domain)
}

// Comprobar contraseñas filtradas de verdad (contra una lista real, tipo HaveIBeenPwned) es una
// función de pago en Supabase ("Leaked Password Protection", solo a partir del plan Pro). Como
// alternativa gratuita, se bloquean aquí las contraseñas más obvias/repetidas — no es lo mismo,
// pero corta el caso más burdo (y más común) sin coste.
const COMMON_WEAK_PASSWORDS = new Set([
  "12345678", "123456789", "1234567890", "password", "password1", "password123",
  "qwerty123", "qwertyuiop", "11111111", "123123123", "123123123a", "abc123456",
  "iloveyou1", "admin1234", "letmein123", "welcome123", "monkey123", "football1",
  "123456789a", "87654321", "00000000", "zxcvbnm123", "qwerty1234", "1q2w3e4r5t",
  "abcd1234", "trustno1", "sunshine1", "princess1", "dragon123", "superman1",
  "noctua123", "barcelona1",
])

function isWeakPassword(value: string, email: string, username: string): boolean {
  if (value.length < 8) return true
  const lower = value.toLowerCase()
  if (COMMON_WEAK_PASSWORDS.has(lower)) return true
  if (/^\d+$/.test(value)) return true // solo números (12345678, 00000000...)
  if (new Set(lower).size <= 2) return true // aaaaaaaa, abababab...
  const emailLocal = email.split("@")[0]?.toLowerCase().trim()
  if (emailLocal && lower === emailLocal) return true
  if (username && lower === username.toLowerCase().trim()) return true
  return false
}

export default function SignupPage() {
  const { t, locale } = useLanguage()
  const city = useSelectedCity() // la ciudad en pantalla (la recordada, porque /signup es una página común): lib/cityMemory.ts
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [username, setUsername] = useState("")
  const [country, setCountry] = useState("")
  const [gender, setGender] = useState("")
  const [birthDate, setBirthDate] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  // Una sola casilla (03/11/2026): términos + «soy mayor de 18». La edad se sigue comprobando con la
  // fecha de nacimiento (los menores de 18 no pasan), así que no se pierde ninguna comprobación.
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  // País y género son opcionales: van plegados tras un enlace para acortar el formulario.
  const [showMore, setShowMore] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  // Verificación anti-robots (solo si está configurada: ver lib/captcha.ts). El token vale una vez.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaRound, setCaptchaRound] = useState(0)
  // Si el proyecto de Supabase tiene activado "Confirm email" (Authentication → Providers →
  // Email), signUp() no deja sesión abierta hasta que se pulsa el enlace del correo — antes aquí
  // se redirigía igualmente a la web como si ya hubiera entrado, y la persona se encontraba sin
  // explicación pidiéndole iniciar sesión otra vez. Ahora se detecta y se muestra un aviso claro.
  const [checkEmail, setCheckEmail] = useState(false)
  // El formulario con email empieza plegado (29/10/2026): lo primero y más llamativo es «Continuar
  // con Google» (un toque, sin contraseña), porque rellenar nombre, correo, contraseña, fecha y casillas
  // da pereza y se abandona. Quien prefiere email lo despliega con un toque (se anota signup_email_open).
  const [showEmail, setShowEmail] = useState(false)

  // Embudo de registro (27/10/2026): cuánta gente abre el formulario, cuántos lo envían, cuántos lo
  // completan y en qué paso se quedan (Admin › Visitas). Solo se anota un código del motivo, nunca
  // lo que la persona ha escrito.
  useEffect(() => {
    track("signup_view", { meta: { next: safeNextPath() } })
  }, [])

  const fail = (reason: string, message: string) => {
    setError(message)
    track("signup_error", { meta: { step: "form", reason } })
  }

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    // País y género son opcionales (27/10/2026): no se exigen. También se pueden indicar o cambiar
    // después en Perfil.
    if (!email || !password || !username) {
      fail("fill_all", t("signup.error_fill_all"))
      return
    }
    if (cleanUsername(username).length < USERNAME_MIN) {
      fail("username_short", t("profile.username_too_short"))
      return
    }
    if (isDisposableEmail(email)) {
      fail("disposable_email", "No se admiten correos temporales ni desechables. Usa un correo real al que tengas acceso.")
      return
    }
    if (isWeakPassword(password, email, username)) {
      fail("weak_password", "Esa contraseña es demasiado fácil de adivinar (o está entre las más usadas/filtradas). Usa una distinta, de al menos 8 caracteres, que no sea solo números ni tu usuario o correo.")
      return
    }
    if (!birthDate) {
      fail("birth_date", "Indica tu fecha de nacimiento.")
      return
    }
    // Edad exacta a partir de la fecha completa (con solo el año no se puede saber si alguien de
    // 17 ya cumplió 18). Los menores de 18 no pueden registrarse.
    const bd = new Date(birthDate + "T00:00:00")
    const today = new Date()
    let age = today.getFullYear() - bd.getFullYear()
    if (today.getMonth() < bd.getMonth() || (today.getMonth() === bd.getMonth() && today.getDate() < bd.getDate())) age--
    if (isNaN(age) || age < 18) {
      fail("under_18", "Noctua es solo para mayores de 18 años. No puedes registrarte.")
      return
    }
    if (!acceptedTerms) {
      fail("terms", t("signup.error_terms"))
      return
    }
    if (captchaEnabled() && !captchaToken) {
      fail("captcha", CAPTCHA_PENDING_MESSAGE)
      return
    }

    track("signup_submit")
    setLoading(true)

    // Nombre de usuario ya cogido (13/12/2026): se avisa aquí, antes de crear la cuenta. Antes la cuenta se creaba igual y el
    // nombre se perdía en silencio (o salía un error de la base de datos en inglés al confirmar la edad).
    if ((await usernameAvailable(supabase, username)) === false) {
      setLoading(false)
      fail("username_taken", t("profile.username_taken"))
      return
    }

    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        // Se guarda también en los metadatos de auth (no solo en profiles) porque, si Supabase
        // exige confirmar el correo, el upsert a profiles de más abajo no llega a ejecutarse
        // (no hay sesión todavía) — así el username/país/género no se pierden: confirm-age los
        // recupera de aquí la primera vez que la persona entra tras confirmar.
        // La aceptación de términos y la edad (la casilla y la fecha son obligatorias arriba) se apuntan
        // aquí también: sin sesión no se puede escribir en profiles, y así no se pierde. Al entrar por
        // primera vez, /confirm-age la pasa al perfil sin volver a preguntar.
        data: { username: cleanUsername(username), country, gender, ...consentMetadata(bd.getFullYear()) },
        // El enlace del correo de confirmación abre la web en el navegador (a menudo en otra pestaña o aplicación, donde no queda ciudad
        // recordada): para quien se registró desde Madrid, que lleve a la portada de Madrid y no a la de Barcelona (16/11/2026). En
        // Barcelona no se pasa nada: se mantiene el comportamiento de siempre (la URL del sitio en Supabase). Si Supabase no tuviera
        // esa dirección en su lista de permitidas, ignora este valor y usa la de siempre: no rompe la confirmación.
        ...(city !== "barcelona" ? { emailRedirectTo: `${window.location.origin}${cityPath("/", city)}` } : {}),
        ...captchaOptions(captchaToken),
      },
    })

    if (signUpError) {
      setCaptchaToken(null)
      setCaptchaRound((r) => r + 1)
      // Supabase tiene sus propias reglas de contraseña y responde en inglés: se explica en el idioma de la
      // persona (ver lib/authErrors.ts) y en la analítica va un código corto, no la frase cortada.
      const pwIssue = parsePasswordIssue(signUpError.message)
      setError(pwIssue ? passwordIssueText(pwIssue, t, locale) : signUpError.message)
      track("signup_error", { meta: { step: "auth", reason: pwIssue ? passwordIssueCode(pwIssue) : signUpError.message.slice(0, 80) } })
      setLoading(false)
      return
    }

    // Con "Confirm email" activado en Supabase, signUp() no abre sesión todavía (hay que pulsar
    // el enlace del correo primero) — data.session viene null. Antes se redirigía igualmente
    // como si ya hubiera entrado, y además este upsert fallaba en silencio (sin sesión, las
    // políticas de la tabla no dejan escribir), así que el perfil (usuario, género, etc.) se
    // perdía para quien tuviera que confirmar el correo. Ahora, si no hay sesión, se avisa de que
    // hay que revisar el correo en vez de seguir como si nada.
    if (!data.session) {
      track("signup_ok", { meta: { confirm_email: true } })
      setLoading(false)
      setCheckEmail(true)
      return
    }
    track("signup_ok", { meta: { confirm_email: false } })

    if (data.user) {
      await supabase.from("profiles").upsert({
        id: data.user.id,
        username: cleanUsername(username),
        gender: gender || null,
        // Se guarda también en profiles (no solo en los metadatos de auth) para que la ficha de
        // usuario en /admin/users pueda mostrarlo.
        country: country || null,
        // Se pide la fecha completa para comprobar la mayoría de edad, pero solo se guarda el año.
        birth_year: bd.getFullYear(),
        terms_accepted_at: new Date().toISOString(),
      })
    }

    window.location.href = safeNextPath()
  }

  if (checkEmail) {
    return (
      <>
        <Header />
        <main className="flex min-h-screen flex-col items-center justify-center bg-black px-4 text-center text-white">
          <div className="w-full max-w-md rounded-card border border-white/10 bg-white/[0.03] p-8 backdrop-blur-xl">
            <p className="mb-3 text-xs font-semibold text-purple-400">Un último paso</p>
            <h1 className="mb-3 text-2xl font-bold">Revisa tu correo</h1>
            <p className="text-sm leading-relaxed text-zinc-400">
              Te hemos enviado un enlace de confirmación a <span className="font-semibold text-white">{email}</span>. Ábrelo desde el móvil o el ordenador para activar tu cuenta y poder entrar.
            </p>
            <div className="mt-5 rounded-ctl border border-white/10 bg-white/5 px-4 py-3 text-left">
              <p className="text-sm font-semibold text-white">¿No te llega?</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Revisa la carpeta de spam o promociones — muchas veces el correo de confirmación acaba ahí. Si tras unos minutos sigue sin aparecer, prueba a registrarte otra vez.
              </p>
            </div>
          </div>
        </main>
        <BottomNav />
      </>
    )
  }

  return (
    <>
      <Header />
      <main className="relative isolate min-h-screen bg-black pb-40 text-white">
        <NightBackdrop tone="violet" />
        <section className="relative overflow-hidden px-4 pt-14 pb-10">
          <div className="absolute inset-0 bg-gradient-to-b from-purple-500/10 via-transparent to-transparent" />
          <div className="relative mx-auto max-w-md text-center">
            <h1 className="text-5xl font-black tracking-tight">{t("signup.title")}</h1>
            <p className="mt-4 text-zinc-400">{t("signup.subtitle")}</p>
            {/* Lo que se gana de verdad al registrarse (03/11/2026): XP del check-in, el primer reto y el
                resumen mensual. Sin promesas que la web no cumpla. */}
            <ul className="mx-auto mt-6 max-w-xs space-y-2.5 text-left">
              {[
                t("authGate.benefitChallenge"),
                t("authGate.benefitFollow"),
              ].map((b) => (
                <li key={b} className="flex items-start gap-2.5 text-sm text-zinc-300">
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                    style={{ background: "linear-gradient(135deg, #a855f7 0%, #ec4899 100%)" }}
                  >
                    <Check size={12} strokeWidth={3} className="text-white" aria-hidden="true" />
                  </span>
                  {b}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-md px-4">
          <div className="rounded-card border border-white/10 bg-white/[0.03] p-8 backdrop-blur-xl">

            {/* Google: primero, grande y blanco — el camino con menos pereza */}
            <GoogleButton from="signup" />
            <p className="mt-2.5 text-center text-xs text-zinc-400">{t("authGate.googleHint")}</p>

            {!showEmail && (
              <button
                type="button"
                onClick={() => {
                  setShowEmail(true)
                  track("signup_email_open")
                }}
                className="btn-pill btn-secondary mt-6 w-full px-6 py-3.5 text-sm hover:text-white"
              >
                {t("signup.withEmail")}
              </button>
            )}

            {showEmail && (
              <>
                <div className="my-6 flex items-center gap-4">
                  <div className="h-px flex-1 bg-white/10" />
                  <span className="text-xs text-zinc-400">{t("signup.or")}</span>
                  <div className="h-px flex-1 bg-white/10" />
                </div>

            <form onSubmit={handleSignup} className="space-y-4">
              <input
                type="text"
                placeholder={t("signup.username")}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="w-full rounded-2xl border border-white/10 bg-black/40 px-5 py-4 outline-none focus:border-purple-500/50 transition"
              />
              <input
                type="email"
                placeholder={t("signup.email")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="w-full rounded-2xl border border-white/10 bg-black/40 px-5 py-4 outline-none focus:border-purple-500/50 transition"
              />
              {/* Con ojo para ver lo que se escribe: no hay campo de repetir contraseña, y en el móvil
                  equivocarse al teclearla a ciegas es de lo que más hace abandonar. */}
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder={t("signup.password")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full rounded-2xl border border-white/10 bg-black/40 py-4 pl-5 pr-14 outline-none focus:border-purple-500/50 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t("signup.hidePassword") : t("signup.showPassword")}
                  aria-pressed={showPassword}
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 transition hover:text-white"
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
              {/* País y género son opcionales (27/10/2026): se pueden dejar vacíos, y la primera opción
                  (vacía) permite volver a quitarlos. Desde el 03/11/2026 van plegados tras un enlace. */}
              {showMore || country || gender ? (
                <>
                  <CountrySelect value={country} onChange={setCountry} locale={locale} placeholder={`${t("signup.country")} (${t("signup.optional")})`} />
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    style={{ colorScheme: "dark" }}
                    className="w-full rounded-2xl border border-white/10 bg-black/40 px-5 py-4 outline-none focus:border-purple-500/50 transition text-zinc-300"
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
                <button type="button" onClick={() => setShowMore(true)} className="px-1 text-sm font-semibold text-zinc-400 underline-offset-4 transition hover:text-white hover:underline">
                  {t("signup.moreOptional")}
                </button>
              )}

              <div>
                <label className="mb-2 block px-1 text-xs text-zinc-400">Fecha de nacimiento</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  min="1900-01-01"
                  max={new Date().toISOString().slice(0, 10)}
                  required
                  style={{ colorScheme: "dark" }}
                  className="w-full rounded-2xl border border-white/10 bg-black/40 px-5 py-4 outline-none focus:border-purple-500/50 transition text-zinc-300"
                />
                <p className="mt-2 px-1 text-xs leading-relaxed text-zinc-400">
                  Los datos del año de nacimiento se usarán para mejorar tus búsquedas.
                </p>
              </div>

              <label className="flex items-start gap-3 cursor-pointer pt-2">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded accent-purple-500 flex-shrink-0"
                />
                <span className="text-sm text-zinc-400 leading-relaxed">
                  Acepto los{" "}
                  <a href="/terms" className="text-purple-400 hover:text-purple-300 transition">términos y condiciones</a>
                  {" "}y la{" "}
                  <a href="/privacy" className="text-purple-400 hover:text-purple-300 transition">política de privacidad</a>
                  {" "}de Noctua, incluyendo el uso de mi ubicación para mostrar contenido relevante. Confirmo que soy mayor de 18 años.
                </span>
              </label>

              <div className="empty:hidden">
                <CaptchaBox onToken={setCaptchaToken} resetKey={captchaRound} />
              </div>

              {error && <p className="text-sm font-bold text-red-400">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="btn-pill btn-primary w-full py-4 disabled:opacity-50"
              >
                {loading ? t("signup.creating") : t("signup.create")}
              </button>
            </form>
              </>
            )}

            <p className="mt-6 text-center text-sm text-zinc-400">
              <Link href="/login" className="text-white hover:text-zinc-300 transition">
                {t("signup.existing")}
              </Link>
            </p>
          </div>
        </section>
      </main>
      <BottomNav />
    </>
  )
}