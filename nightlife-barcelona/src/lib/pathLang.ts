// Idioma de las páginas internacionales por su ruta (07/12/2026). /en, /de, /fr e /it son páginas escritas en ese
// idioma (guías para turistas), pero la etiqueta <html lang> decía «es» en todas: el HTML del servidor siempre sale con
// «es» y luego LanguageContext ponía el idioma elegido en el menú, que no tiene por qué ser el de la página.
// Ahora, en esas rutas, manda la ruta: el navegador, los lectores de pantalla y los buscadores ven el idioma real.

export const PATH_LANGS = ["en", "de", "fr", "it"] as const
export type PathLang = (typeof PATH_LANGS)[number]

const RE = /^\/(en|de|fr|it)(\/|$)/

export function langFromPath(pathname: string | null | undefined): PathLang | null {
  const m = RE.exec(pathname || "")
  return m ? (m[1] as PathLang) : null
}

// Script diminuto que va en el <head> (app/layout.tsx): corrige la etiqueta antes de que se pinte nada, también para
// quien lee el HTML sin esperar a que cargue la web. No usa cookies ni guarda nada.
export const PATH_LANG_SCRIPT = `(function(){try{var m=/^\\/(en|de|fr|it)(\\/|$)/.exec(location.pathname);if(m)document.documentElement.lang=m[1]}catch(e){}})()`
