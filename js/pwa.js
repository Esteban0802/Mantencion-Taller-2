/* Instalación y avisos: sin caché de datos, escrituras ni recargas automáticas. */
(() => {
  'use strict';
  if (document.querySelector('.vectaria-app-tools')) return;
  const base = new URL('../', document.currentScript.src);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let promptPendiente = null;
  let focoAnterior;
  const tools = document.createElement('aside');
  tools.className = 'vectaria-app-tools';
  tools.setAttribute('aria-label', 'Aplicación Vectaria');
  tools.innerHTML = '<div class="vectaria-app-status" role="status" data-offline hidden>Sin conexión. Vectaria necesita internet para consultar y confirmar cambios. No cierres formularios pendientes.</div><div class="vectaria-app-status" role="status" data-update hidden>Hay una nueva versión de Vectaria. Guarda tu trabajo antes de actualizar.<br><button type="button" class="vectaria-app-button" data-reload>Actualizar cuando termine</button></div><button type="button" class="vectaria-app-button vectaria-app-install" data-install><img alt="" width="22" height="22">Instalar Vectaria</button>';
  tools.querySelector('img').src = new URL('img/pwa/icon-192.png', base).href;
  document.body.append(tools);
  const install = tools.querySelector('[data-install]');
  const dialog = document.createElement('dialog');
  dialog.className = 'vectaria-app-dialog';
  dialog.setAttribute('aria-labelledby', 'vectaria-app-title');
  dialog.innerHTML = '<header><h2 id="vectaria-app-title">Vectaria en tu dispositivo</h2><button type="button" aria-label="Cerrar">×</button></header><div class="vectaria-app-content"><p>Abre Vectaria desde su icono y trabaja con tu cuenta habitual.</p><ol></ol><button type="button" class="vectaria-app-button" data-native hidden>Instalar ahora</button><p class="vectaria-app-note">La instalación depende de tu navegador. Necesitas internet para trabajar; instalar la app no habilita el trabajo sin conexión.</p></div>';
  document.body.append(dialog);
  const native = dialog.querySelector('[data-native]');
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instrucciones = ios
    ? ['Abre esta dirección en Safari.', 'Pulsa Compartir y elige «Añadir a pantalla de inicio».', 'Activa «Abrir como app web» si aparece y pulsa Añadir.']
    : ['Abre Vectaria en Chrome o Microsoft Edge.', 'Busca «Instalar Vectaria» o «Instalar esta página como aplicación» en el menú del navegador o en la barra de direcciones.', 'Confirma la instalación. Si no aparece, puedes seguir trabajando desde el navegador.'];
  for (const texto of instrucciones) { const li = document.createElement('li'); li.textContent = texto; dialog.querySelector('ol').append(li); }
  install.hidden = standalone();
  const mostrarInstalacion = () => { focoAnterior = document.activeElement; native.hidden = !promptPendiente; if (!dialog.open) dialog.showModal(); };
  install.addEventListener('click', mostrarInstalacion);
  dialog.querySelector('header button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => focoAnterior?.focus());
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); promptPendiente = event; native.hidden = false; });
  native.addEventListener('click', async () => {
    const pendiente = promptPendiente;
    if (!pendiente) return;
    promptPendiente = null; native.hidden = true;
    try { await pendiente.prompt(); const eleccion = await pendiente.userChoice; if (eleccion.outcome === 'accepted') dialog.close(); } catch { /* Las instrucciones manuales siguen disponibles. */ }
  });
  window.addEventListener('appinstalled', () => { install.hidden = true; promptPendiente = null; if (dialog.open) dialog.close(); });
  const entrada = new URL(location.href);
  if (entrada.searchParams.get('instalar') === '1') {
    entrada.searchParams.delete('instalar');
    history.replaceState(history.state, '', entrada.href);
    if (!standalone()) mostrarInstalacion();
  }
  const estadoRed = () => { tools.querySelector('[data-offline]').hidden = navigator.onLine; };
  window.addEventListener('online', estadoRed); window.addEventListener('offline', estadoRed); estadoRed();
  tools.querySelector('[data-reload]').addEventListener('click', () => {
    if (!navigator.onLine) return;
    if (window.confirm('¿Guardaste tu trabajo? Se recargará esta pantalla. Los datos sin guardar podrían perderse.')) location.reload();
  });
  const version = document.querySelector('meta[name="vectaria-version"]')?.content;
  let comprobando = false;
  async function revisarVersion() {
    if (!version || version === 'desarrollo' || !navigator.onLine || document.hidden || comprobando) return;
    comprobando = true;
    try {
      const response = await fetch(new URL('pwa-version.json', base), {cache:'no-store', credentials:'omit'});
      if (!response.ok) return;
      const actual = await response.json();
      if (typeof actual.version === 'string' && actual.version !== version) tools.querySelector('[data-update]').hidden = false;
    } catch { /* Un fallo de red no debe interrumpir el trabajo. */ }
    finally { comprobando = false; }
  }
  setInterval(revisarVersion, 300000);
  document.addEventListener('visibilitychange', revisarVersion);
  window.addEventListener('online', revisarVersion);
})();
