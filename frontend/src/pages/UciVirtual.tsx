import { useEffect, useState } from 'react';
import { uci, type SalaUci } from '../services/uciApi';

export default function UciVirtual() {
  const [sala, setSala] = useState<SalaUci>();
  useEffect(() => {
    const abort = new AbortController();
    let siguiente = 0;
    async function leer() {
      try {
        const datos = await uci<SalaUci>('/sala', { signal: abort.signal });
        if (!abort.signal.aborted) setSala(datos);
      } catch {
        if (!abort.signal.aborted) setSala(undefined);
      } finally {
        if (!abort.signal.aborted) siguiente = window.setTimeout(leer, 1500);
      }
    }
    void leer();
    return () => { abort.abort(); window.clearTimeout(siguiente); };
  }, []);
  return <main className="p-6"><h1 className="text-xl font-bold">UCI virtual</h1>
    {sala?.camas.map((cama) => <p key={cama.numero}>Cama {cama.numero} · {cama.ingreso?.triaje.nombreCompleto ?? 'Libre'} · {cama.senal}</p>)}
    <h2>Cola de ingreso</h2>
    {sala?.cola.map((ingreso) => <p key={ingreso.id}>{ingreso.triaje.nombreCompleto}</p>)}
  </main>;
}
