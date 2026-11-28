"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import QRCode from "qrcode"
import { supabase } from "../../lib/supabase"
import QrCard, { QrCardStyles, QR_OPTIONS } from "./QrCard"

// Pegatina de un local para imprimir (10 × 14 cm) y la insignia para su web. Ver app/pegatina/[slug].
// Herramienta para el dueño y el admin: solo en español, como el editor del código Noctua.
//
// · El QR lleva a la ficha con utm_source=qr, así en Admin › Datos se ve cuánta gente entra escaneando.
// · La insignia es HTML con estilos dentro (no depende de nada de Noctua salvo el icono) y enlaza la ficha
//   con utm_source=web: además de visitas, es un enlace desde la web del local, que ayuda en Google.
// · La tarjeta (logo, titular, QR y talón) es components/owner/QrCard, la misma del cartel de Noctua (app/cartel).

const SITE = "https://www.noctuaapp.com"

type Club = { name: string; slug: string }

export default function StickerSheet({ slug }: { slug: string }) {
  const [club, setClub] = useState<Club | null | undefined>(undefined)
  const [qr, setQr] = useState("")
  const [copied, setCopied] = useState(false)

  const listing = `${SITE}/clubs/${encodeURIComponent(slug)}`
  const qrTarget = `${listing}?utm_source=qr&utm_medium=pegatina`

  useEffect(() => {
    let current = true
    supabase
      .from("clubs")
      .select("name, slug")
      .eq("slug", slug)
      .maybeSingle()
      .then(({ data }) => {
        if (current) setClub((data as Club | null) || null)
      })
    return () => {
      current = false
    }
  }, [slug])

  useEffect(() => {
    QRCode.toString(qrTarget, QR_OPTIONS)
      .then(setQr)
      .catch(() => setQr(""))
  }, [qrTarget])

  const badgeHtml = `<a href="${listing}?utm_source=web&utm_medium=insignia" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:10px;padding:8px 18px 8px 8px;border-radius:999px;background:#120f1c;border:1px solid rgba(124,92,255,.55);color:#fff;font:600 14px/1.2 system-ui,-apple-system,Segoe UI,sans-serif;text-decoration:none"><img src="${SITE}/icon.png" alt="" width="30" height="30" style="border-radius:50%;display:block">Encuéntranos en Noctua</a>`

  const copyBadge = async () => {
    try {
      await navigator.clipboard.writeText(badgeHtml)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      /* el navegador no deja copiar: el código está a la vista para copiarlo a mano */
    }
  }

  const qrDownload = qr ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}` : ""

  if (club === null) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16 text-ink">
        <p className="text-lg font-semibold">No encontramos ese local.</p>
        <Link href="/mi-club" className="mt-4 inline-block text-sm font-semibold text-brand-soft underline">Volver a mi club</Link>
      </main>
    )
  }

  return (
    <main className="stk-page min-h-screen bg-night px-4 pb-16 pt-8 text-ink sm:px-6">
      <QrCardStyles format="sticker" />

      <div className="mx-auto grid max-w-4xl gap-10 lg:grid-cols-[auto_1fr] lg:items-start">
        {/* La pegatina, a tamaño real en pantalla */}
        <div className="mx-auto">
          <QrCard qr={qr} name={club?.name || " "} line="Lo que pasa hoy aquí, en directo" />
        </div>

        {/* Instrucciones y la insignia para su web */}
        <div className="stk-side max-w-xl">
          <h1 className="text-2xl font-bold">Pegatina para {club?.name || "tu local"}</h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">
            Imprímela en papel adhesivo o plastifícala y ponla en la puerta y en la barra. Quien la escanea llega a tu ficha y, si tienes código Noctua, se registra para verlo.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => window.print()} className="btn-pill btn-primary px-6 py-3 text-sm">
              Imprimir pegatina
            </button>
            {qrDownload && (
              <a href={qrDownload} download={`noctua-qr-${slug}.svg`} className="btn-pill btn-secondary px-5 py-3 text-sm">
                Descargar solo el QR
              </a>
            )}
            <Link href={`/clubs/${slug}`} className="btn-pill btn-secondary px-5 py-3 text-sm">
              Ver la ficha
            </Link>
          </div>
          <p className="mt-3 text-xs text-zinc-500">Al imprimir, elige tamaño real (100 %) y sin márgenes. Mide 10 × 14 cm.</p>

          <h2 className="mt-10 text-lg font-bold">Insignia para tu web</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">
            Pega este código en tu web, donde pongas tus redes. Lleva a tu ficha de Noctua.
          </p>
          <div className="mt-4 rounded-card border border-white/10 bg-white p-5">
            <div dangerouslySetInnerHTML={{ __html: badgeHtml }} />
          </div>
          <textarea
            readOnly
            value={badgeHtml}
            onFocus={(e) => e.currentTarget.select()}
            rows={4}
            className="mt-3 w-full resize-none rounded-ctl border border-white/10 bg-surface p-3 font-mono text-[11px] leading-relaxed text-zinc-300"
            aria-label="Código de la insignia"
          />
          <button type="button" onClick={copyBadge} className="btn-pill btn-secondary mt-2 px-5 py-2.5 text-sm">
            {copied ? "Copiado" : "Copiar código"}
          </button>
        </div>
      </div>
    </main>
  )
}
