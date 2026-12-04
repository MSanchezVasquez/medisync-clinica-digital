const API_URL =
  process.env.IOT_API_URL || 'http://127.0.0.1:3000/api/sensores';
const archivoTriaje = process.env.IOT_TRIAJE_INPUT;
const tokenTriaje = process.env.IOT_TRIAJE_TOKEN;

async function conectarEstacion() {
  const { readFile } = await import('node:fs/promises');
  let publicada;
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokenTriaje };
  const enviar = async () => {
    try {
      const res = await fetch(API_URL + '/estacion', { headers, signal: AbortSignal.timeout(3000) });
      if (!res.ok) return;
      const sesion = await res.json();
      if (!sesion) return;
      const lectura = JSON.parse(await readFile(archivoTriaje, 'utf8'));
      const fecha = Date.parse(lectura.timestamp);
      if (!Number.isFinite(fecha) || fecha < sesion.inicio || publicada === sesion.sesion + lectura.timestamp) return;
      const respuesta = await fetch(API_URL, {
        method: 'POST', headers, signal: AbortSignal.timeout(3000),
        body: JSON.stringify({ ...lectura, dispositivoId: 'DISP-TRIAJE-01', sesion: sesion.sesion }),
      });
      if (respuesta.ok) publicada = sesion.sesion + lectura.timestamp;
    } catch (error) {
      if (error?.code !== 'ENOENT') console.warn('Estación de triaje: lectura aún no disponible.');
    } finally {
      setTimeout(enviar, 1500);
    }
  };
  await enviar();
}

const archivoUci = process.env.IOT_UCI_INPUT;
const emulador = process.env.UCI_PERMITIR_EMULADOR === '1' &&
  process.env.NODE_ENV === 'test' && ['127.0.0.1', '[::1]', 'localhost'].includes(new URL(API_URL).hostname);
const tokenUci = emulador ? process.env.UCI_EMULADOR_TOKEN : process.env.IOT_UCI_TOKEN;

function variar({ pulso, temperatura, spo2 }, paso) {
  const onda = Math.sin(paso / 2);
  return {
    pulso: Math.min(300, Math.max(1, Math.round(pulso + 2 * onda))),
    temperatura: Number(Math.min(50, Math.max(20, temperatura + 0.1 * onda)).toFixed(1)),
    spo2: Math.min(100, Math.max(0, Math.round(spo2 + onda))),
    timestamp: new Date().toISOString(),
  };
}

async function conectarUci() {
  const { readFile } = await import('node:fs/promises');
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokenUci };
  const salaUrl = API_URL.replace(/\/sensores\/?$/, '/uci/sala');
  const enviadas = new Map();
  let paso = 0;
  async function ciclo() {
    try {
      const sala = await fetch(salaUrl, { headers, signal: AbortSignal.timeout(3000) });
      if (!sala.ok) return;
      const { camas } = await sala.json();
      if (!camas.length) return;
      const capturas = emulador ? {} : JSON.parse(await readFile(archivoUci, 'utf8'));
      paso += 1;
      for (const { dispositivoId, ingresoId, ultimaMedicion } of camas) {
        const lectura = emulador && ultimaMedicion ? variar(ultimaMedicion, paso) : capturas[dispositivoId];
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

if (archivoTriaje && tokenTriaje) void conectarEstacion();
if (tokenUci && (archivoUci || emulador)) void conectarUci();