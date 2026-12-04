const API_URL =
  process.env.IOT_API_URL || 'http://127.0.0.1:3000/api/sensores';
const archivoUci = process.env.IOT_UCI_INPUT;
const emulador = process.env.UCI_PERMITIR_EMULADOR === '1' &&
  process.env.NODE_ENV !== 'production' && ['127.0.0.1', '[::1]', 'localhost'].includes(new URL(API_URL).hostname);
const tokenUci = emulador ? process.env.UCI_EMULADOR_TOKEN : process.env.IOT_UCI_TOKEN;

async function conectarUci() {
  const { readFile } = await import('node:fs/promises');
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokenUci };
  const salaUrl = API_URL.replace(/\/sensores\/?$/, '/uci/sala');
  const enviadas = new Map();
  async function ciclo() {
    try {
      const sala = await fetch(salaUrl, { headers, signal: AbortSignal.timeout(3000) });
      if (!sala.ok) return;
      const { camas } = await sala.json();
      if (!camas.length) return;
      const capturas = emulador ? {} : JSON.parse(await readFile(archivoUci, 'utf8'));
      for (const { dispositivoId, ingresoId, muestra } of camas) {
        const lectura = emulador ? muestra : capturas[dispositivoId];
        if (!lectura || (!emulador && lectura.ingresoId !== ingresoId)) continue;
        const clave = ingresoId + ':' + lectura.timestamp;
        if (enviadas.get(dispositivoId) === clave) continue;
        const res = await fetch(API_URL, {
          method: 'POST', headers, signal: AbortSignal.timeout(3000),
          body: JSON.stringify({ ...lectura, dispositivoId, ingresoId }),
        });
        if (res.ok) enviadas.set(dispositivoId, clave);
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') console.warn('Dispositivos UCI: lecturas aún no disponibles.');
    } finally {
      setTimeout(ciclo, 2000);
    }
  }
  await ciclo();
}

if (tokenUci && (archivoUci || emulador)) void conectarUci();