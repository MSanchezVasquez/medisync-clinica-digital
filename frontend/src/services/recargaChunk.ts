function claveRuta() {
  return 'medisync:recarga-chunk:' + window.location.pathname;
}

export function limpiarRecargaChunk() {
  try {
    sessionStorage.removeItem(claveRuta());
  } catch {
    // Si el navegador bloquea el almacenamiento, el botón de recarga sigue disponible.
  }
}

window.addEventListener('vite:preloadError', (evento) => {
  try {
    const clave = claveRuta();
    if (sessionStorage.getItem(clave)) return;
    sessionStorage.setItem(clave, '1');
  } catch {
    return;
  }
  evento.preventDefault();
  window.location.reload();
});
