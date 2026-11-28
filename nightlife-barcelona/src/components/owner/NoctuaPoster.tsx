"use client"

import { useEffect, useState } from "react"
import QRCode from "qrcode"
import QrCard, { QrCardStyles, QR_OPTIONS, type QrCardFormat } from "./QrCard"

// Cartel de Noctua para colgar en sitios (universidades, residencias, hostales, tiendas…) (28/11/2026). El QR lleva a la
// portada de Noctua. Se le pone dónde se va a colgar y va en el enlace como utm_source=cartel-<sitio>: en Admin › Datos,
// «De dónde llegan», sale como «Cartel: <sitio>», así se ve qué cartel trae visitas. Herramienta interna: solo en español.

const SITE = "https://www.noctuaapp.com"

// «Residencia Gràcia» → «residencia-gracia» (como mucho 30 letras: utm_source se guarda con 40 como máximo).
function placeSlug(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/g, "")
}

export default function NoctuaPoster() {
  const [place, setPlace] = useState("")
  const [format, setFormat] = useState<QrCardFormat>("a4")
  const [qr, setQr] = useState("")

  const slug = placeSlug(place)
  const source = slug ? `cartel-${slug}` : "cartel"
  const target = `${SITE}/?utm_source=${source}`

  useEffect(() => {
    QRCode.toString(target, QR_OPTIONS)
      .then(setQr)
      .catch(() => setQr(""))
  }, [target])

  const qrDownload = qr ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}` : ""

  return (
    <main className="stk-page min-h-screen bg-night px-4 pb-16 pt-8 text-ink sm:px-6">
      <QrCardStyles format={format} />

      <div className="mx-auto grid max-w-4xl gap-10 lg:grid-cols-[auto_1fr] lg:items-start">
        <div className="mx-auto">
          <QrCard qr={qr} name="La noche de Barcelona" line="Clubs, bares y planes de hoy, en directo" />
        </div>

        <div className="stk-side max-w-xl">
          <h1 className="text-2xl font-bold">Cartel de Noctua</h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">
            Para colgar en universidades, residencias, hostales o tiendas. El QR lleva a la portada de Noctua.
          </p>

          <label htmlFor="poster-place" className="mt-6 block text-sm font-semibold">
            ¿Dónde lo vas a colgar?
          </label>
          <input
            id="poster-place"
            value={place}
            onChange={(e) => setPlace(e.target.value.slice(0, 60))}
            placeholder="Ej.: UAB Biociències, Hostal Gràcia…"
            className="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-base text-ink outline-none transition placeholder:text-zinc-500 focus:border-brand focus:bg-white/[0.06]"
          />
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            {slug ? (
              <>
                En Admin › Datos, «De dónde llegan», saldrá como <strong className="text-zinc-200">Cartel: {slug}</strong>. Haz un cartel por sitio para saber cuál funciona.
              </>
            ) : (
              <>Si lo dejas vacío, todas las visitas salen juntas como «Cartel de Noctua».</>
            )}
          </p>

          <p className="mt-6 text-sm font-semibold">Tamaño</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              [
                ["a4", "A4 (21 × 29,7 cm)"],
                ["sticker", "Pegatina (10 × 14 cm)"],
              ] as [QrCardFormat, string][]
            ).map(([f, label]) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                aria-pressed={format === f}
                className={`btn-pill px-5 py-2.5 text-sm ${format === f ? "btn-primary" : "btn-secondary"}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" onClick={() => window.print()} className="btn-pill btn-primary px-6 py-3 text-sm">
              Imprimir cartel
            </button>
            {qrDownload && (
              <a href={qrDownload} download={`noctua-qr-${source}.svg`} className="btn-pill btn-secondary px-5 py-3 text-sm">
                Descargar solo el QR
              </a>
            )}
          </div>
          <p className="mt-3 text-xs text-zinc-500">
            Al imprimir, elige tamaño real (100 %) y sin márgenes.{" "}
            {format === "a4" ? "Sale en un A4 entero." : "Mide 10 × 14 cm."}
          </p>
        </div>
      </div>
    </main>
  )
}
