import { useEffect, useState } from 'react';
import { esperaManual, faseEn, tiemposUci, type FaseUci } from '../services/remedicionUci';
import { uci, type IngresoUci, type MedicionUci, type SignosUci } from '../services/uciApi';

type Peticion = { solicitudId: string; solicitadaEn: string; solicitadaPorId: string | null };
type Sesion = Peticion & {
  ingresoId: string;
  cancelada?: number;
  resultado?: MedicionUci;
  confirmadaEn?: number;
};

function peticionActiva(i: IngresoUci | null): Sesion | undefined {
  if (!i?.solicitudId || !i.solicitadaEn) return;
  return {
    ingresoId: i.id,
    solicitudId: i.solicitudId,
    solicitadaEn: i.solicitadaEn,
    solicitadaPorId: i.solicitadaPorId,
  };
}

export function useRemedicionUci(
  ingreso: IngresoUci | null,
  historial: MedicionUci[],
  usuario: string | undefined,
  revisar: () => void,
  manejarError: (error: unknown) => string
) {
  const [sesionLocal, setSesion] = useState<Sesion>();
  const [ahora, setAhora] = useState(0);
  const [pendiente, setPendiente] = useState(false);
  const [aviso, setAviso] = useState('');
  const remota = peticionActiva(ingreso);
  const sesion =
    remota && remota.solicitudId !== sesionLocal?.solicitudId
      ? remota
      : sesionLocal?.ingresoId === ingreso?.id
        ? sesionLocal
        : remota;
  const activaId = remota?.solicitudId;
  const solicitadaEn = remota?.solicitadaEn;
  const solicitadaPorId = remota?.solicitadaPorId;
  const ingresoId = ingreso?.id;
  const sesionId = sesion?.solicitudId;
  const resultado =
    sesion?.resultado ?? (sesionId ? historial.find((m) => m.solicitudId === sesionId) : undefined);
  const desde = sesion ? Date.parse(sesion.solicitadaEn) : 0;
  const transcurrido = sesion ? Math.max(0, ahora - desde) : 0;
  const cancelada = sesion?.cancelada;
  const resultadoEn = resultado ? Date.parse(resultado.tomadaEn) - desde : undefined;
  const regresoDesde =
    cancelada === undefined
      ? resultadoEn === undefined
        ? undefined
        : Math.max(resultadoEn, tiemposUci.oxigenoPulso) + tiemposUci.resultado
      : cancelada - desde;
  const avanceRegreso =
    cancelada === undefined
      ? 1
      : Math.min(
          1,
          Math.max(
            0,
            (cancelada - desde - tiemposUci.salida) / (tiemposUci.llegada - tiemposUci.salida)
          )
        );
  const sinSolicitud =
    !activaId &&
    !resultado &&
    !cancelada &&
    !!sesion?.confirmadaEn &&
    ahora - sesion.confirmadaEn > 4000;
  const fase: FaseUci =
    sesion && !sinSolicitud
      ? faseEn(transcurrido, resultadoEn, cancelada === undefined ? undefined : cancelada - desde)
      : 'LISTO';

  useEffect(() => {
    if (!activaId || !solicitadaEn || !ingresoId) return;
    const timer = window.setTimeout(
      () =>
        setSesion((local) =>
          local?.solicitudId === activaId && local.confirmadaEn
            ? local
            : {
                ingresoId,
                solicitudId: activaId,
                solicitadaEn,
                solicitadaPorId: solicitadaPorId ?? null,
                confirmadaEn: Date.now(),
              }
        ),
      0
    );
    return () => window.clearTimeout(timer);
  }, [activaId, solicitadaEn, solicitadaPorId, ingresoId]);

  const animando = fase !== 'LISTO' || !!activaId;
  useEffect(() => {
    if (!sesionId || !animando) return;
    const timer = window.setInterval(() => setAhora(Date.now()), 140);
    return () => window.clearInterval(timer);
  }, [sesionId, animando]);

  async function solicitar() {
    if (!ingreso || pendiente || fase !== 'LISTO') return;
    setPendiente(true);
    setAviso('');
    try {
      const respuesta = await uci<Peticion>('/ingresos/' + ingreso.id + '/mediciones/solicitar', {
        method: 'POST',
        body: JSON.stringify({ solicitudId: crypto.randomUUID() }),
      });
      setAhora(Date.now());
      setSesion({ ...respuesta, ingresoId: ingreso.id, confirmadaEn: Date.now() });
      revisar();
    } catch (error) {
      setAviso(manejarError(error));
    } finally {
      setPendiente(false);
    }
  }

  async function cancelar() {
    if (!sesion || sesion.solicitadaPorId !== usuario || resultado || cancelada || fase === 'LISTO')
      return true;
    if (pendiente) return false;
    setPendiente(true);
    try {
      const respuesta = await uci<{ cancelada: boolean }>(
        '/ingresos/' +
          sesion.ingresoId +
          '/mediciones/solicitud?id=' +
          encodeURIComponent(sesion.solicitudId),
        { method: 'DELETE' }
      );
      if (respuesta.cancelada) {
        setSesion({ ...sesion, cancelada: Date.now() });
        setAviso('Medición cancelada.');
      }
      revisar();
      return true;
    } catch (error) {
      setAviso(manejarError(error));
      return false;
    } finally {
      setPendiente(false);
    }
  }

  async function guardar(signos: SignosUci) {
    if (!sesion || pendiente) return;
    setPendiente(true);
    setAviso('');
    try {
      const medicion = await uci<MedicionUci>('/ingresos/' + sesion.ingresoId + '/mediciones', {
        method: 'POST',
        body: JSON.stringify({ ...signos, solicitudId: sesion.solicitudId }),
      });
      setSesion({ ...sesion, resultado: medicion });
      revisar();
    } catch (error) {
      setAviso(manejarError(error));
      revisar();
    } finally {
      setPendiente(false);
    }
  }

  return {
    fase,
    regresoDesde,
    avanceRegreso,
    transcurrido,
    resultado,
    pendiente,
    aviso,
    solicitar,
    cancelar,
    guardar,
    limpiarAviso: () => setAviso(''),
    propio: !!sesion && sesion.solicitadaPorId === usuario,
    manual: fase === 'MIDIENDO' && transcurrido >= esperaManual && !resultado,
    cancelable: fase !== 'LISTO' && fase !== 'REGRESANDO' && !resultado,
  };
}
