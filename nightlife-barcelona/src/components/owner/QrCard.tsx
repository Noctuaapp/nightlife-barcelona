"use client"

// Tarjeta con QR de Noctua para imprimir (28/11/2026). La usan la pegatina de cada local (app/pegatina/[slug]) y el cartel
// de Noctua (app/cartel). Arriba el logo de Noctua (el búho y NOCTUA) con su brillo azul, como en la cabecera de la web;
// el titular en la letra de cartel de Noctua (Unbounded) con una línea en inglés para los turistas, y el QR en una tarjeta
// blanca con troquel, como el «Pase de esta noche» de las fichas, con un nombre y una frase en el talón. El QR tiene margen
// blanco de sobra para que se lea con poca luz. Nada cambia con el tiempo (ni promos ni horarios): se imprime una vez y
// sigue siendo verdad.
//
// Se diseña a 10 × 14 cm. En A4 se imprime la misma tarjeta ampliada (zoom 2,1 → 21 × 29,4 cm).

export const QR_NIGHT = "#0f0c19"
const LOGO = "/noctua_logo.png"

export type QrCardFormat = "sticker" | "a4"

export function QrCardStyles({ format = "sticker" }: { format?: QrCardFormat }) {
  const page = format === "a4" ? "210mm 297mm" : "100mm 140mm"
  const printZoom = format === "a4" ? "zoom:2.1;top:1.5mm;" : "top:0;"
  return (
    <style>{`
      .stk-card{position:relative;width:100mm;height:140mm;box-sizing:border-box;padding:6.5mm 7mm 5mm;overflow:hidden;border-radius:6mm;color:#fff;
        font-family:var(--font-sans),system-ui,sans-serif;text-align:center;
        background:radial-gradient(64mm 40mm at 50% 9%,rgba(56,140,255,.34),transparent 72%),radial-gradient(90mm 46mm at 50% 100%,rgba(124,92,255,.34),transparent 72%),${QR_NIGHT};
        -webkit-print-color-adjust:exact;print-color-adjust:exact;display:flex;flex-direction:column;align-items:center}
      .stk-star{position:absolute;border-radius:50%;background:#fff}
      .stk-logo{position:relative;display:block;width:34mm;height:auto;filter:drop-shadow(0 0 3.5mm rgba(56,140,255,.55))}
      .stk-title{position:relative;margin:5mm 0 0;font-family:var(--font-display),system-ui,sans-serif;font-weight:800;font-size:21px;line-height:1.08;letter-spacing:-.03em;white-space:nowrap}
      .stk-en{position:relative;margin:2mm 0 0;font-size:10.5px;font-weight:600;color:#9cc4ff}
      .stk-ticket{position:relative;align-self:stretch;margin-top:auto;border-radius:5mm;background:#fff;color:#0e0b16;box-shadow:0 4mm 12mm -4mm rgba(90,110,255,.7)}
      .stk-qr{width:55mm;height:55mm;margin:0 auto;padding:6mm 0 5mm}
      .stk-qr svg{width:100%;height:100%;display:block}
      .stk-cut{position:relative;height:0;margin:0 4.5mm;border-top:.45mm dashed #cfcadb}
      .stk-cut::before,.stk-cut::after{content:"";position:absolute;top:-2.6mm;width:5.2mm;height:5.2mm;border-radius:50%;background:${QR_NIGHT}}
      .stk-cut::before{left:-7.1mm}
      .stk-cut::after{right:-7.1mm}
      .stk-stub{padding:3.4mm 5.5mm 4mm}
      .stk-name{margin:0;font-family:var(--font-display),system-ui,sans-serif;font-weight:800;font-size:15px;line-height:1.12;letter-spacing:-.02em;overflow-wrap:anywhere}
      .stk-name.is-long{font-size:12.5px}
      .stk-live{display:inline-flex;align-items:center;gap:1.6mm;margin:1.8mm 0 0;font-size:10px;font-weight:800;color:#3d2fb0}
      .stk-dot{flex:none;width:1.8mm;height:1.8mm;border-radius:50%;background:#7c5cff;box-shadow:0 0 0 .8mm rgba(124,92,255,.22)}
      .stk-url{position:relative;margin-top:3.6mm;font-size:10px;font-weight:700;letter-spacing:.02em;color:#c9c2ff}
      @media screen and (max-width:440px){.stk-card{zoom:.9}}
      @media screen and (max-width:400px){.stk-card{zoom:.84}}
      @media screen and (max-width:360px){.stk-card{zoom:.78}}
      @page{size:${page};margin:0}
      @media print{
        html,body{background:${QR_NIGHT}!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        body *{visibility:hidden!important}
        .stk-card,.stk-card *{visibility:visible!important}
        .stk-card{position:fixed;left:0;${printZoom}border-radius:0}
        .stk-side{display:none!important}
        .stk-page{padding:0!important;min-height:0!important;height:${format === "a4" ? "297mm" : "140mm"}!important;overflow:hidden!important}
      }
    `}</style>
  )
}

const STARS = [
  [8, 46, 0.9, 0.55],
  [61, 6, 0.7, 0.5],
  [92, 49, 0.8, 0.45],
  [5, 4, 0.6, 0.3],
  [88, 25, 0.6, 0.35],
]

export default function QrCard({ qr, name, line }: { qr: string; name: string; line: string }) {
  return (
    <div className="stk-card">
      {STARS.map(([x, y, s, o], i) => (
        <span key={i} aria-hidden="true" className="stk-star" style={{ left: `${x}mm`, top: `${y}mm`, width: `${s}mm`, height: `${s}mm`, opacity: o }} />
      ))}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="stk-logo" src={LOGO} alt="Noctua" />
      <p className="stk-title">¿Qué hay esta noche?</p>
      <p className="stk-en">What&apos;s on tonight? Scan me</p>

      <div className="stk-ticket">
        <div className="stk-qr">{qr ? <div style={{ width: "100%", height: "100%" }} dangerouslySetInnerHTML={{ __html: qr }} /> : null}</div>
        <div className="stk-cut" aria-hidden="true" />
        <div className="stk-stub">
          <p className={`stk-name${name.length > 22 ? " is-long" : ""}`}>{name}</p>
          <p className="stk-live">
            <span className="stk-dot" aria-hidden="true" />
            {line}
          </p>
        </div>
      </div>

      <p className="stk-url">noctuaapp.com</p>
    </div>
  )
}

// El QR en SVG, oscuro sobre blanco y sin margen propio (el margen lo da la tarjeta).
export const QR_OPTIONS = { type: "svg" as const, margin: 0, errorCorrectionLevel: "M" as const, color: { dark: "#0e0b16", light: "#ffffff" } }
