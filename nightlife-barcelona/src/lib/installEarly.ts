// Aviso «se puede instalar» capturado desde el primer momento (13/12/2026). Chrome puede lanzar «beforeinstallprompt» antes de
// que React arranque; InstallCapture lo escucha después y, si llegaba antes, se perdía: el botón «Instalar» enseñaba los pasos
// a mano en vez del cuadro de Chrome. Este trozo va en el <head> (app/layout.tsx) y lo guarda igual que InstallCapture
// (window.__noctuaInstall + el evento «noctua-install-ready», ver lib/useInstallPrompt.ts). Sin "use client": es texto.
export const INSTALL_EARLY_SCRIPT = `(function(){try{window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__noctuaInstall=e;try{localStorage.removeItem('noctua_app_installed')}catch(_){}window.dispatchEvent(new Event('noctua-install-ready'))})}catch(e){}})()`
