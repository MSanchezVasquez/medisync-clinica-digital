import { lazy, Suspense, useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { HojaTriaje } from '../components/HojaTriaje';
import { useDictadoTriaje } from '../hooks/useDictadoTriaje';
import { useSonidoTriaje } from '../hooks/useSonidoTriaje';
import { rutaUciDePractica } from '../services/flujoTriajeUci';
import {
  evaluarConsulta,
  identificar,
  persistirResultado,
  retirarRegistro,
} from '../services/triajeApi';
import {
  consultaNueva,
  desdeEdicion,
  entrevistaCompleta,
  etapas,
  guardarCheckpoint,
  guardarIngresoUci,
  leerConsulta,
  nombresEtapas,
  plazos,
  reductorConsulta,
  type Modo,
  type Registro,
} from '../services/triajeEstado';
import { descargarInformeTriaje } from '../utils/informeTriaje';

const Estacion = lazy(() => import('../components/uci/EstacionTriaje3D'));
const control =
  'rounded-lg border border-slate-400 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-teal-500';

export function Triaje() {
  const [parametros] = useSearchParams();
  const location = useLocation();
  const registro = (location.state as { triajeEditar?: Registro } | null)?.triajeEditar;
  const modo = parametros.get('modo') === 'demo' ? 'demo' : undefined;
  const dni = (parametros.get('dni') ?? '').replace(/\D/g, '').slice(0, 8);

  if (parametros.get('practica') === 'uci') {
    const destino = new URLSearchParams(parametros);
    destino.delete('practica');
    destino.set('modo', 'demo');
    return <Navigate to={'/triaje?' + destino.toString()} replace />;
  }

  return (
    <ConsultaActiva
      key={registro ? location.key : (modo || 'triaje') + dni}
      modo={modo}
      dni={dni}
      registro={registro}
      claveRuta={location.key}
    />
  );
}

function consultaInicial({
  modo,
  dni,
  registro,
  claveRuta,
}: {
  modo?: Modo;
  dni: string;
  registro?: Registro;
  claveRuta: string;
}) {
  const guardada = leerConsulta();
  if (registro) {
    const edicion = desdeEdicion(registro, claveRuta);
    return guardada?.id === edicion.id ? guardada : edicion;
  }
  if (guardada && (!modo || guardada.modo === modo) && (!dni || guardada.dni === dni))
    return guardada;
  return consultaNueva(modo ?? 'real', dni);
}

function mensaje(error: unknown) {
  return error instanceof TypeError
    ? 'No se pudo conectar con el servidor.'
    : error instanceof Error
      ? error.message
      : 'La solicitud no se pudo completar.';
}

function ConsultaActiva({
  modo,
  dni,
  registro,
  claveRuta,
}: {
  modo?: Modo;
  dni: string;
  registro?: Registro;
  claveRuta: string;
}) {
  const navigate = useNavigate();
  const [consulta, dispatch] = useReducer(
    reductorConsulta,
    { modo, dni, registro, claveRuta },
    consultaInicial
  );
  const [ocupado, setOcupado] = useState(false);
  const [pausado, setPausado] = useState(false);
  const [velocidad, setVelocidad] = useState<1 | 2>(1);
  const [camaraLibre, setCamaraLibre] = useState(false);
  const [repeticiones, setRepeticiones] = useState(0);
  const solicitud = useRef<AbortController | null>(null);
  const escenaRef = useRef<HTMLDivElement>(null);
  const reloj = useRef(consulta.transcurrido);
  const voz = useDictadoTriaje();
  const sonido = useSonidoTriaje(consulta, pausado);

  const persistir = useEffectEvent(() => guardarCheckpoint(consulta));
  const fichaLista = Boolean(
    consulta.paciente &&
    (consulta.modo === 'demo' || (consulta.paciente.edad !== undefined && consulta.paciente.sexo))
  );
  const sensorEstable = Boolean(consulta.estables.frecuenciaCardiaca);
  const confirmado = consulta.dictado === 'confirmado';
  const errorDni = consulta.errorDni;
  const { etapa, idGuardado, resultado } = consulta;
  useEffect(
    () => persistir(),
    [etapa, idGuardado, resultado, fichaLista, confirmado, sensorEstable, errorDni]
  );
  useEffect(() => () => solicitud.current?.abort(), []);

  const tramo =
    etapa === 'entrevista'
      ? Math.max(
          plazos.entrevista,
          consulta.autoDictado
            ? (consulta.paciente?.sintomasEjemplo?.split(/\s+/).length ?? 0) * 400
            : 0
        )
      : etapa in plazos
        ? plazos[etapa as keyof typeof plazos]
        : 0;
  const relojActivo =
    tramo > 0 && !(etapa === 'identificacion' && !fichaLista) && consulta.transcurrido < tramo;
  const tiempoActual = useEffectEvent(() => consulta.transcurrido);
  useEffect(() => {
    if (!relojActivo || pausado) return;
    let previo: number | undefined;
    let cuadro = 0;
    let publicado = tiempoActual();
    reloj.current = publicado;
    const actualizar = (ahora: number) => {
      if (previo !== undefined)
        reloj.current = Math.min(tramo, reloj.current + Math.min(250, ahora - previo) * velocidad);
      previo = ahora;
      if (reloj.current - publicado >= 50 || reloj.current >= tramo) {
        publicado = reloj.current;
        dispatch({ tipo: 'tick', tiempo: publicado, fecha: Date.now() });
      }
      if (reloj.current < tramo) cuadro = window.requestAnimationFrame(actualizar);
    };
    cuadro = window.requestAnimationFrame(actualizar);
    return () => window.cancelAnimationFrame(cuadro);
  }, [etapa, pausado, relojActivo, tramo, velocidad]);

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
      solicitud.current = null;
      if (!controller.signal.aborted) setOcupado(false);
    }
  }

  function nuevaLlegada() {
    const id = crypto.randomUUID();
    const turno = 'T-' + String(Math.floor(Math.random() * 900) + 100);
    return { tipo: 'iniciar', id, turno } as const;
  }

  function iniciar() {
    dispatch(nuevaLlegada());
  }

  function consultar() {
    if (!/^\d{8}$/.test(consulta.dni)) return;
    void operacion(
      async (signal) => {
        const paciente = await identificar(consulta, signal);
        dispatch({ tipo: 'paciente', paciente });
      },
      (error) => dispatch({ tipo: 'errorDni', mensaje: mensaje(error) })
    );
  }

  function evaluar() {
    if (solicitud.current || consulta.etapa !== 'entrevista' || !entrevistaCompleta(consulta))
      return;
    dispatch({ tipo: 'evaluar' });
    void operacion(
      async (signal) => {
        const clasificacion = await evaluarConsulta(consulta, signal);
        dispatch({
          tipo: 'resultado',
          resultado: clasificacion,
          pendiente: clasificacion.urgencia !== 'NULA',
        });
        if (clasificacion.urgencia === 'NULA') return;
        try {
          const id = await persistirResultado(consulta, clasificacion, signal);
          if (id) dispatch({ tipo: 'guardado', id });
        } catch (error) {
          if (!signal.aborted) dispatch({ tipo: 'falloGuardado', mensaje: mensaje(error) });
        }
      },
      (error) => dispatch({ tipo: 'errorEvaluacion', mensaje: mensaje(error) })
    );
  }

  function nuevo(repetir = false) {
    if (ocupado) return;
    voz.detener();
    const dniInicial = repetir ? consulta.dni : '';
    if (registro) {
      const nueva = consultaNueva(consulta.modo, dniInicial);
      guardarCheckpoint(repetir ? reductorConsulta(nueva, nuevaLlegada()) : nueva);
      navigate('/triaje', { replace: true, state: null });
      return;
    }
    dispatch({ tipo: 'reiniciar', modo: consulta.modo, dni: dniInicial });
    setPausado(false);
    setCamaraLibre(false);
    setRepeticiones((actual) => actual + 1);
    if (repetir) iniciar();
  }

  function seleccionarModo(opcion: Modo) {
    if (opcion === consulta.modo) return;
    dispatch({ tipo: 'reiniciar', modo: opcion });
    navigate(opcion === 'demo' ? '/triaje?modo=demo' : '/triaje', { replace: true });
  }

  function pdf() {
    if (!consulta.paciente || !resultado || resultado.urgencia === 'NULA') return;
    descargarInformeTriaje({
      nombreCompleto: consulta.paciente.nombreCompleto,
      dni: consulta.dni,
      edad: consulta.paciente.edad ?? 0,
      peso: consulta.paciente.peso,
      altura: consulta.paciente.altura,
      sintomas: consulta.sintomas,
      urgencia: resultado.urgencia,
      especialidad: resultado.especialidad,
      recomendacion: resultado.recomendacion,
      creadoEn: new Date().toISOString(),
    });
  }

  const salto = () => dispatch({ tipo: 'omitir', fecha: Date.now() });
  return (
    <main className="mx-auto max-w-7xl px-4 pb-14 pt-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Sala de triaje</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Recepción, entrevista y derivación en una sola consulta.
          </p>
        </div>
        <p className="rounded-md bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-950 dark:bg-teal-950 dark:text-teal-100">
          {consulta.modo === 'demo' ? 'Demostración' : 'Paciente real · sensores simulados'}
        </p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="space-y-3" ref={escenaRef}>
          <div className="overflow-hidden rounded-2xl border border-slate-300 dark:border-slate-700">
            <Suspense
              fallback={
                <div role="status" className="grid h-64 place-items-center bg-slate-800 text-white">
                  Cargando escena de triaje…
                </div>
              }
            >
              <Estacion
                key={repeticiones}
                consulta={consulta}
                pausa={pausado}
                ritmo={velocidad}
                camaraLibre={camaraLibre}
                voz={voz.voz}
                ocupado={ocupado}
              />
            </Suspense>
          </div>
          <div role="group" aria-label="Controles de escena" className="flex flex-wrap gap-2">
            <button
              type="button"
              className={control}
              aria-pressed={pausado}
              onClick={() => {
                if (!pausado) voz.detener();
                setPausado(!pausado);
              }}
            >
              {pausado ? 'Reanudar' : 'Pausar'}
            </button>
            <button
              type="button"
              className={control}
              aria-label={'Velocidad ' + velocidad + '×'}
              onClick={() => setVelocidad(velocidad === 1 ? 2 : 1)}
            >
              Velocidad {velocidad}×
            </button>
            <button
              type="button"
              className={control}
              onClick={salto}
              disabled={!tramo || (etapa === 'identificacion' && !fichaLista)}
            >
              Omitir animación
            </button>
            <button
              type="button"
              className={control}
              onClick={() => nuevo(true)}
              disabled={ocupado || etapa === 'espera'}
            >
              Repetir recepción
            </button>
            <button
              type="button"
              className={control}
              aria-pressed={camaraLibre}
              onClick={() => setCamaraLibre(!camaraLibre)}
            >
              {camaraLibre ? 'Seguir cámara' : 'Cámara libre'}
            </button>
            <button
              type="button"
              className={control}
              aria-pressed={sonido.activo}
              onClick={sonido.alternar}
            >
              Sonido {sonido.activo ? 'activado' : 'silenciado'}
            </button>
          </div>
          <ol
            aria-label="Etapas de triaje"
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 xl:grid-cols-7"
          >
            {etapas.map((paso, i) => (
              <li key={paso}>
                <button
                  type="button"
                  aria-current={paso === etapa ? 'step' : undefined}
                  className={
                    'w-full rounded-lg px-2 py-2 text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-teal-500 ' +
                    (paso === etapa
                      ? 'bg-teal-800 text-white dark:bg-teal-200 dark:text-teal-950'
                      : 'bg-slate-100 dark:bg-slate-800')
                  }
                  onClick={() => {
                    (
                      document.getElementById(
                        paso === 'entrevista'
                          ? 'entrevista-triaje'
                          : paso === 'resultado' || paso === 'derivacion'
                            ? 'resultado-triaje'
                            : 'hoja-triaje'
                      ) ?? document.getElementById('hoja-triaje')
                    )?.focus();
                  }}
                >
                  <span className="block opacity-90">{i + 1}</span>
                  {nombresEtapas[paso]}
                </button>
              </li>
            ))}
          </ol>
        </div>
        <HojaTriaje
          consulta={consulta}
          ocupado={ocupado}
          voz={voz.voz}
          avisoVoz={voz.aviso}
          pausado={pausado}
          onDni={(valor) => dispatch({ tipo: 'dni', dni: valor })}
          onModo={seleccionarModo}
          onIniciar={iniciar}
          onIdentificar={consultar}
          onFicha={(edad, sexo) => dispatch({ tipo: 'ficha', edad, sexo })}
          onTexto={(texto) => dispatch({ tipo: 'texto', texto })}
          onDictar={() => {
            if (voz.voz) {
              voz.detener();
              return;
            }
            voz.dictar(consulta.sintomas, {
              iniciar: () => dispatch({ tipo: 'dictado', fase: 'escuchando' }),
              texto: (texto) => dispatch({ tipo: 'texto', texto }),
              terminar: () => dispatch({ tipo: 'dictado', fase: 'transcribiendo' }),
            });
          }}
          onEjemplo={() => {
            voz.detener();
            dispatch({ tipo: 'texto', texto: consulta.paciente?.sintomasEjemplo ?? '' });
          }}
          onConfirmar={() => dispatch({ tipo: 'confirmar' })}
          onEvaluar={evaluar}
          onDerivar={() => dispatch({ tipo: 'derivar' })}
          onNuevo={() => nuevo()}
          onUci={() => {
            const ingreso = guardarIngresoUci(consulta);
            if (ingreso) navigate(rutaUciDePractica, { state: { ingreso } });
          }}
          onPdf={pdf}
          onRetry={() => {
            if (resultado)
              void operacion(
                async (signal) => {
                  const id = await persistirResultado(consulta, resultado, signal);
                  if (id) dispatch({ tipo: 'guardado', id });
                },
                (error) => dispatch({ tipo: 'falloGuardado', mensaje: mensaje(error) })
              );
          }}
          onRetirar={() => {
            const id = consulta.edicion?.id;
            if (id && window.confirm('¿Retirar la evaluación anterior del historial?')) {
              void operacion(
                async (signal) => {
                  await retirarRegistro(id, signal);
                  dispatch({ tipo: 'guardado', id: '' });
                },
                (error) => dispatch({ tipo: 'falloGuardado', mensaje: mensaje(error) })
              );
            }
          }}
        />
      </div>
    </main>
  );
}
