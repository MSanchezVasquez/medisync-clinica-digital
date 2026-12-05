import { lazy, Suspense, useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { useBlocker, useLocation, useNavigate } from 'react-router-dom';
import { HojaTriaje } from '../components/HojaTriaje';
import { ControlesTriaje } from '../components/ControlesTriaje';
import '../triaje.css';
import { useDictadoTriaje } from '../hooks/useDictadoTriaje';
import { useSonidoTriaje } from '../hooks/useSonidoTriaje';
import { rutaUciDesdeTriaje } from '../services/flujoTriajeUci';
import {
  evaluarConsulta,
  identificar,
  obtenerCaptura,
  persistirResultado,
  retirarRegistro,
} from '../services/triajeApi';
import {
  consultaNueva,
  desdeEdicion,
  entrevistaCompleta,
  etapas,
  guardarCheckpoint,
  leerConsulta,
  paginaDe,
  plazos,
  quitarCheckpoint,
  reductorConsulta,
  retrocesoDescarta,
  type PaginaTriaje,
  type Registro,
} from '../services/triajeEstado';
import { descargarInformeTriaje } from '../utils/informeTriaje';
import {
  ErrorUci,
  uci,
  perfilUci,
  permiteGestionarCamasUci,
  permiteGestionarUci,
  type IngresoUci,
} from '../services/uciApi';

const Estacion = lazy(() => import('../components/uci/EstacionTriaje3D'));

export function Triaje() {
  const location = useLocation();
  const state = location.state as { triajeEditar?: Registro; entrada?: string } | null;
  const registro = state?.triajeEditar;
  const entrada = state?.entrada ?? registro?.id ?? 'triaje';
  return <ConsultaActiva key={entrada} registro={registro} claveRuta={entrada} />;
}

function abrirConsulta({ registro, claveRuta }: { registro?: Registro; claveRuta: string }) {
  const guardada = leerConsulta();
  if (registro) {
    const nueva = desdeEdicion(registro, claveRuta);
    return guardada?.id === nueva.id ? guardada : nueva;
  }
  return guardada ?? consultaNueva();
}
function mensaje(error: unknown) {
  return error instanceof TypeError
    ? 'No se pudo conectar con el servidor.'
    : error instanceof Error
      ? error.message
      : 'La solicitud no se pudo completar.';
}

function paginaDeUrl(search: string): PaginaTriaje {
  const paso = new URLSearchParams(search).get('etapa') as PaginaTriaje | null;
  return paso && etapas.includes(paso) ? paso : 'llegada';
}

function ConsultaActiva({ registro, claveRuta }: { registro?: Registro; claveRuta: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [consulta, dispatch] = useReducer(reductorConsulta, { registro, claveRuta }, abrirConsulta);
  const [ocupado, setOcupado] = useState(false);
  const [pausado, setPausado] = useState(false);
  const [velocidad, setVelocidad] = useState<1 | 2>(1);
  const [camaraLibre, setCamaraLibre] = useState(false);
  const solicitud = useRef<AbortController | null>(null);
  const ajustarHistoria = useRef(false);
  const indiceHistorial = useRef<number | undefined>(undefined);
  const retrocesoNavegador = useRef(false);
  const voz = useDictadoTriaje();
  const sonido = useSonidoTriaje(consulta, pausado);

  const persistir = useEffectEvent(() => guardarCheckpoint(consulta));
  const {
    etapa,
    resultado,
    paciente,
    lecturas,
    sintomas,
    dictado,
    dni,
    medir,
    idGuardado,
    errorDni,
    errorEvaluacion,
  } = consulta;
  const pagina = paginaDe(etapa);
  const indice = etapas.indexOf(pagina);
  const sinGuardar =
    indice < etapas.indexOf('derivacion') &&
    !consulta.propuestaUci &&
    Boolean(dni || sintomas || resultado);
  const { rol } = perfilUci();
  const gestionaUci = permiteGestionarUci(rol);
  const puedeIngresarUci = permiteGestionarCamasUci(rol);
  const blocker = useBlocker(({ currentLocation, nextLocation, historyAction }) => {
    if (nextLocation.pathname !== currentLocation.pathname) return sinGuardar;
    if (historyAction !== 'POP') return false;
    const siguiente = window.history.state?.idx;
    retrocesoNavegador.current =
      typeof siguiente === 'number' &&
      indiceHistorial.current !== undefined &&
      siguiente < indiceHistorial.current;
    return nextLocation.search !== currentLocation.search || retrocesoNavegador.current;
  });
  useEffect(() => {
    indiceHistorial.current = window.history.state?.idx;
  }, [location.key]);
  useEffect(() => {
    if (blocker.state !== 'unblocked') return;
    const anterior = new URLSearchParams(location.search);
    const parametros = new URLSearchParams({ etapa: pagina });
    const debug = anterior.get('debug');
    if (debug === 'colisiones' || debug === 'escena') parametros.set('debug', debug);
    const search = '?' + parametros.toString();
    if (location.search === search) {
      ajustarHistoria.current = false;
      return;
    }
    const reemplazar =
      ajustarHistoria.current || !anterior.has('etapa') || anterior.get('etapa') === pagina;
    ajustarHistoria.current = false;
    void navigate(
      { pathname: '/triaje', search },
      {
        replace: reemplazar,
        state: location.state,
        preventScrollReset: true,
      }
    );
  }, [blocker.state, location.search, location.state, navigate, pagina]);
  useEffect(() => {
    if (!sinGuardar) return;
    const advertir = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', advertir);
    return () => window.removeEventListener('beforeunload', advertir);
  }, [sinGuardar]);
  const fijada = etapa === 'antropometria' && consulta.transcurrido >= plazos.antropometria;
  useEffect(
    () => persistir(),
    [
      etapa,
      resultado,
      paciente,
      lecturas,
      sintomas,
      dictado,
      dni,
      medir,
      fijada,
      idGuardado,
      consulta.propuestaUci,
      errorDni,
      errorEvaluacion,
      consulta.capturaId,
      consulta.errorCaptura,
    ]
  );
  useEffect(() => () => solicitud.current?.abort(), []);

  const tramo =
    etapa in plazos &&
    (etapa !== 'antropometria' || medir) &&
    (etapa !== 'entrevista' || consulta.captura)
      ? plazos[etapa as keyof typeof plazos]
      : 0;
  const relojActivo = tramo > consulta.transcurrido;
  const tiempoActual = useEffectEvent(() => consulta.transcurrido);
  useEffect(() => {
    if (!relojActivo || pausado) return;
    let previo: number | undefined;
    let cuadro = 0;
    let tiempo = tiempoActual();
    let publicado = tiempo;
    const actualizar = (ahora: number) => {
      if (previo !== undefined)
        tiempo = Math.min(tramo, tiempo + Math.min(250, ahora - previo) * velocidad);
      previo = ahora;
      if (tiempo - publicado >= 45 || tiempo === tramo) {
        publicado = tiempo;
        dispatch({ tipo: 'tick', tiempo });
      }
      if (tiempo < tramo) cuadro = requestAnimationFrame(actualizar);
    };
    cuadro = requestAnimationFrame(actualizar);
    return () => cancelAnimationFrame(cuadro);
  }, [etapa, tramo, relojActivo, pausado, velocidad, consulta.revision]);

  const tomarAlEntrar = useEffectEvent(() => tomarCaptura());
  useEffect(() => {
    if (
      (etapa !== 'antropometria' && etapa !== 'entrevista') ||
      consulta.captura ||
      consulta.errorCaptura ||
      ocupado
    )
      return;
    const tarea = window.setTimeout(() => tomarAlEntrar(), 0);
    return () => window.clearTimeout(tarea);
  }, [etapa, consulta.captura, consulta.errorCaptura, ocupado]);

  async function operacion(
    tarea: (signal: AbortSignal) => Promise<void>,
    fallo: (error: unknown) => void
  ) {
    if (solicitud.current) return;
    const controller = new AbortController();
    solicitud.current = controller;
    setOcupado(true);
    try {
      await tarea(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) fallo(error);
    } finally {
      if (solicitud.current === controller) {
        solicitud.current = null;
        if (!controller.signal.aborted) setOcupado(false);
      }
    }
  }

  function consultar(valor = dni) {
    void operacion(
      async (signal) => {
        const ficha = await identificar(valor, signal);
        if (!signal.aborted) {
          dispatch({ tipo: 'ficha', ficha });
          dispatch({ tipo: 'errorDni', mensaje: '' });
        }
      },
      (error) => dispatch({ tipo: 'errorDni', mensaje: mensaje(error) })
    );
  }
  function tomarCaptura() {
    if (paciente.edad === undefined || solicitud.current || consulta.captura) return;
    const id = consulta.capturaId ?? crypto.randomUUID();
    dispatch({ tipo: 'prepararCaptura', id });
    void operacion(
      async (signal) => {
        const captura = await obtenerCaptura(paciente, id, signal);
        if (!signal.aborted) dispatch({ tipo: 'captura', captura });
      },
      (error) => dispatch({ tipo: 'errorCaptura', mensaje: mensaje(error) })
    );
  }
  function evaluar() {
    if (solicitud.current || !entrevistaCompleta(consulta)) return;
    dispatch({ tipo: 'evaluar' });
    void operacion(
      async (signal) => {
        const salida = await evaluarConsulta(consulta, signal);
        if (!signal.aborted) dispatch({ tipo: 'resultado', resultado: salida });
      },
      (error) => dispatch({ tipo: 'errorEvaluacion', mensaje: mensaje(error) })
    );
  }
  function derivar() {
    if (!resultado) return;
    void operacion(
      async (signal) => {
        const id = await persistirResultado(consulta, resultado, signal);
        if (!signal.aborted) dispatch({ tipo: 'derivar', id });
      },
      (error) => dispatch({ tipo: 'errorEvaluacion', mensaje: mensaje(error) })
    );
  }

  function proponerUci() {
    if (resultado?.urgencia !== 'MEDIA' || !gestionaUci) return;
    void operacion(
      async (signal) => {
        const id =
          etapa === 'resultado'
            ? await persistirResultado(consulta, resultado, signal)
            : idGuardado;
        if (!id || signal.aborted) return;
        dispatch({ tipo: 'guardado', id });
        await uci('/ingresos', { method: 'POST', signal, body: JSON.stringify({ triajeId: id }) });
        if (!signal.aborted) dispatch({ tipo: 'guardado', id, propuesta: true });
      },
      (error) => dispatch({ tipo: 'errorEvaluacion', mensaje: mensaje(error) })
    );
  }

  function continuarEnUci() {
    if (!idGuardado) return;
    const ruta = rutaUciDesdeTriaje(idGuardado);
    if (!puedeIngresarUci || resultado?.urgencia !== 'ALTA') {
      navigate(ruta);
      return;
    }
    void operacion(
      async (signal) => {
        try {
          const ingreso = await uci<IngresoUci>(
            '/ingresos/desde-triaje/' + encodeURIComponent(idGuardado),
            { method: 'PATCH', signal }
          );
          if (!signal.aborted && ingreso.cama !== null)
            navigate(ruta, {
              state: { trasladoUci: { ingresoId: ingreso.id, cama: ingreso.cama } },
            });
        } catch (error) {
          if (error instanceof ErrorUci && error.status === 409) {
            navigate(ruta);
            return;
          }
          throw error;
        }
      },
      (error) => dispatch({ tipo: 'errorEvaluacion', mensaje: mensaje(error) })
    );
  }
  function detenerEtapa() {
    solicitud.current?.abort();
    solicitud.current = null;
    voz.cancelar();
    setOcupado(false);
    setPausado(false);
    setCamaraLibre(false);
  }
  function restaurar(destino: PaginaTriaje, repetir = false) {
    if (
      retrocesoDescarta(consulta, destino, repetir) &&
      !window.confirm('Se borrarán los datos posteriores de la consulta. ¿Continuar?')
    )
      return false;
    detenerEtapa();
    ajustarHistoria.current = true;
    dispatch({ tipo: 'restaurar', pagina: destino, repetir, sesion: crypto.randomUUID() });
    return true;
  }
  const resolverNavegacion = useEffectEvent(() => {
    if (blocker.state !== 'blocked') return;
    if (blocker.location.pathname !== '/triaje') {
      if (window.confirm('Hay datos sin guardar. ¿Salir del triaje?')) {
        detenerEtapa();
        blocker.proceed();
      } else blocker.reset();
      return;
    }
    const destino = paginaDeUrl(blocker.location.search);
    const anterior = etapas.indexOf(destino);
    const paso = retrocesoNavegador.current && indice > 0 ? etapas[indice - 1] : destino;
    if (
      (anterior === indice && paso === pagina) ||
      (etapas.indexOf(paso) < indice && restaurar(paso))
    )
      blocker.proceed();
    else blocker.reset();
  });
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const timer = window.setTimeout(() => resolverNavegacion(), 0);
    return () => window.clearTimeout(timer);
  }, [blocker.state]);
  function nuevo() {
    if (
      retrocesoDescarta(consulta, 'llegada', true) &&
      !window.confirm('Se borrarán los datos de esta consulta. ¿Reiniciar?')
    )
      return;
    detenerEtapa();
    ajustarHistoria.current = true;
    quitarCheckpoint();
    dispatch({ tipo: 'reiniciar' });
    if (registro) navigate('/triaje', { replace: true });
  }
  function pdf() {
    if (
      !resultado ||
      resultado.urgencia === 'NULA' ||
      paciente.peso === undefined ||
      paciente.altura === undefined
    )
      return;
    descargarInformeTriaje({
      nombreCompleto: paciente.nombreCompleto,
      dni,
      edad: paciente.edad ?? null,
      peso: paciente.peso ?? null,
      altura: paciente.altura ?? null,
      sintomas,
      urgencia: resultado.urgencia,
      especialidad: resultado.especialidad,
      recomendacion: resultado.recomendacion,
      creadoEn: new Date().toISOString(),
    });
  }

  return (
    <main className="cabina-triaje mx-auto min-h-0 w-full max-w-[1600px] flex-1 overflow-hidden p-2 lg:p-4">
      <h1 className="sr-only">Sala de triaje</h1>
      <div className="escena-triaje relative min-h-0 overflow-hidden rounded-2xl border border-slate-300 bg-slate-800 dark:border-slate-700">
        <Suspense
          fallback={
            <div className="grid h-full place-items-center text-white" role="status">
              Cargando escena…
            </div>
          }
        >
          <Estacion
            consulta={consulta}
            pausa={pausado}
            ritmo={velocidad}
            camaraLibre={camaraLibre}
            voz={voz.voz}
            ocupado={ocupado}
            depurar={new URLSearchParams(location.search).get('debug') === 'colisiones'}
          />
        </Suspense>
        <ControlesTriaje
          etapa={etapa}
          pausado={pausado}
          velocidad={velocidad}
          camaraLibre={camaraLibre}
          sonido={sonido.activo}
          omisible={Boolean(tramo && relojActivo)}
          onPausa={() => setPausado(!pausado)}
          onVelocidad={() => setVelocidad(velocidad === 1 ? 2 : 1)}
          onOmitir={() => dispatch({ tipo: 'omitir' })}
          onCamara={() => setCamaraLibre(!camaraLibre)}
          onSonido={sonido.alternar}
          onReiniciar={nuevo}
          onEtapa={restaurar}
        />
      </div>
      <HojaTriaje
        consulta={consulta}
        dispatch={dispatch}
        ocupado={ocupado}
        voz={voz.voz}
        avisoVoz={voz.aviso}
        onBuscar={() => consultar()}
        onCaptura={tomarCaptura}
        onDni={(valor) => {
          const limpio = valor.replace(/\D/g, '').slice(0, 8);
          dispatch({ tipo: 'dni', dni: limpio });
          if (/^\d{8}$/.test(limpio)) consultar(limpio);
        }}
        onAtras={indice > 0 ? () => restaurar(etapas[indice - 1]) : undefined}
        onRepetir={etapa !== 'espera' ? () => restaurar(pagina, true) : undefined}
        onRecibir={() =>
          dispatch({
            tipo: 'iniciar',
            id: crypto.randomUUID(),
            turno: 'T-' + String(Math.floor(Math.random() * 900) + 100),
          })
        }
        onSiguiente={() => dispatch({ tipo: 'siguiente', id: crypto.randomUUID() })}
        onDictar={() => {
          if (voz.voz) return voz.detener();
          voz.dictar(sintomas, {
            iniciar: () => dispatch({ tipo: 'dictado', fase: 'escuchando' }),
            texto: (texto) => dispatch({ tipo: 'texto', texto }),
            terminar: () => dispatch({ tipo: 'dictado', fase: 'transcribiendo' }),
          });
        }}
        onEvaluar={evaluar}
        onDerivar={derivar}
        onNuevo={nuevo}
        onPdf={pdf}
        onUci={continuarEnUci}
        puedeIngresarUci={puedeIngresarUci}
        onProponerUci={gestionaUci ? proponerUci : undefined}
        onRetirar={() => {
          if (idGuardado && window.confirm('¿Eliminar el registro de evaluación anterior?'))
            void operacion(
              async (signal) => {
                await retirarRegistro(idGuardado, signal);
                if (!signal.aborted) dispatch({ tipo: 'retirado' });
              },
              (error) => dispatch({ tipo: 'errorEvaluacion', mensaje: mensaje(error) })
            );
        }}
      />
    </main>
  );
}
