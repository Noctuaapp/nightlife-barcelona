// Navegadores dentro de otras apps (13/12/2026): Instagram, TikTok, Facebook, Messenger, Snapchat, LinkedIn… y cualquier
// «webview» genérico. Google no deja iniciar sesión ahí (sale «Error 403: disallowed_useragent») y tampoco se puede
// instalar la app desde ellos. Mucha gente llega a Noctua desde un enlace de Instagram o TikTok: en vez de mandarla a un
// error de Google, se le explica que abra la web en su navegador.

export type InAppName = "instagram" | "tiktok" | "facebook" | "snapchat" | "linkedin" | "pinterest" | "line" | "twitter" | "webview"

const APPS: [InAppName, RegExp][] = [
  ["instagram", /Instagram/i],
  ["tiktok", /TikTok|musical_ly|BytedanceWebview|ByteLocale|Trill/i],
  ["facebook", /FBAN|FBAV|FB_IAB|FBIOS|FB4A|MessengerForiOS|\bOrca-Android\b/i],
  ["snapchat", /Snapchat/i],
  ["linkedin", /LinkedInApp/i],
  ["pinterest", /Pinterest/i],
  ["line", /\bLine\//],
  ["twitter", /Twitter for|TwitterAndroid/i],
]

/** Nombre de la app si la web está abierta dentro de una; null en un navegador normal (Chrome, Safari, Samsung, Firefox…). */
export function inAppBrowser(ua: string): InAppName | null {
  if (!ua) return null
  for (const [name, re] of APPS) if (re.test(ua)) return name
  // Webview genérico de Android: lleva «; wv)» en el agente.
  if (/Android/i.test(ua) && /;\s*wv\)/.test(ua)) return "webview"
  // iPhone/iPad sin «Safari/» al final: WKWebView de otra app. Chrome (CriOS), Firefox (FxiOS), Edge (EdgiOS) y la app
  // de Google (GSA) sí son navegadores.
  if (/iPhone|iPad|iPod/i.test(ua) && !/Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|GSA\//.test(ua)) return "webview"
  return null
}

/** Enlace para abrir esta misma página en Chrome desde Android (si no está, el navegador por defecto). null fuera de Android. */
export function openInChromeUrl(href: string, ua: string): string | null {
  if (!/Android/i.test(ua)) return null
  try {
    const u = new URL(href)
    const fallback = encodeURIComponent(u.toString())
    return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fallback};end`
  } catch {
    return null
  }
}
