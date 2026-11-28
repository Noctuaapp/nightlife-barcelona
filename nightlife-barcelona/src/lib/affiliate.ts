import { safeUrl } from "./safeUrl"

// Enlaces de entradas con atribución (28/11/2026, plan de monetización).
//
// Todos los botones de entradas pasan por aquí antes de salir de Noctua:
//   · Si la web de entradas tiene un programa de afiliados dado de alta, el enlace se envuelve con el
//     enlace de afiliado (así Noctua cobra su comisión por cada entrada vendida).
//   · Si no, se le añade utm_source=noctuaapp: el local o el promotor ve en su Google Analytics cuánta gente
//     le llega desde Noctua, que es justo lo que hay que enseñarle para venderle algo.
//
// Los programas se configuran sin tocar código, en Vercel › Settings › Environment Variables:
//   NEXT_PUBLIC_AFFILIATE_LINKS = [{"host":"feverup.com","template":"https://…?u={url}"},{"host":"xceed.me","params":"ref=noctua"}]
//   · host: el dominio de la web de entradas (vale también para sus subdominios).
//   · template: el enlace de afiliado que te da el programa, con {url} donde va la dirección original.
//   · params: parámetros que se añaden a la dirección original (cuando el programa funciona así).
// Hay que volver a desplegar después de cambiarla. Si está mal escrita, se ignora y salen los enlaces normales.
//
// El clic se sigue contando con el dominio ORIGINAL (outboundHost del enlace sin tocar), no el del afiliado.

type Rule = { host: string; template?: string; params?: string }

let cached: Rule[] | null = null

function rules(): Rule[] {
  if (cached) return cached
  try {
    const raw = JSON.parse(process.env.NEXT_PUBLIC_AFFILIATE_LINKS || "[]")
    cached = Array.isArray(raw)
      ? raw.filter((r): r is Rule => !!r && typeof r.host === "string" && r.host.length > 0)
      : []
  } catch {
    cached = []
  }
  return cached
}

function hostOf(u: URL): string {
  return u.hostname.toLowerCase().replace(/^www\./, "")
}

export function ticketHref(raw: string | null | undefined): string | undefined {
  const url = safeUrl(raw)
  if (!url) return undefined
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return url
  }
  const host = hostOf(u)
  const rule = rules().find((r) => {
    const h = r.host.toLowerCase().replace(/^www\./, "")
    return host === h || host.endsWith(`.${h}`)
  })
  if (rule?.template && rule.template.includes("{url}")) {
    const wrapped = safeUrl(rule.template.replace("{url}", encodeURIComponent(url)))
    if (wrapped) return wrapped
  }
  if (rule?.params) {
    new URLSearchParams(rule.params).forEach((v, k) => {
      if (!u.searchParams.has(k)) u.searchParams.set(k, v)
    })
  }
  if (!u.searchParams.has("utm_source")) {
    u.searchParams.set("utm_source", "noctuaapp")
    u.searchParams.set("utm_medium", "referral")
  }
  return u.toString()
}
