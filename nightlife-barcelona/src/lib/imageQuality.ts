// Fotos de la portada (17/12/2026).
//
// Las tarjetas de la portada (Esta noche, Estilos) son verticales y casi todas las fotos de los locales son horizontales,
// de 800-1000 px (vienen así de Google). Para llenar una tarjeta vertical, la foto se recorta por los lados y se amplía: en
// un móvil, una tarjeta de 300 px de alto necesita unos 900 px de foto de alto y la foto tiene 600. Por eso se veían
// pixeladas. Dos ajustes:
//   · se pide la foto entera: el «sizes» de estas tarjetas pide bastante más ancho que la tarjeta (en el móvil, el de la
//     pantalla), así el navegador pide la versión de 1080-1200 px y Vercel devuelve la original sin reducirla a 828;
//   · calidad 85 en vez de 75 (menos manchas al ampliar). Solo aquí: son 20-30 fotos.
// Lo que de verdad lo arregla es subir fotos grandes: Admin › Herramientas › «Fotos de portada pequeñas» lista las que
// miden menos de 800 px.
export const HOME_CARD_QUALITY = 85
