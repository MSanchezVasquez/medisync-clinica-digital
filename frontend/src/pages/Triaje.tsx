import { lazy, Suspense, useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { HojaTriaje } from '../components/HojaTriaje';
import { ControlesTriaje } from '../components/ControlesTriaje';
import '../triaje.css';
import { useDictadoTriaje } from '../hooks/useDictadoTriaje';
import { useEstacionTriaje } from '../hooks/useEstacionTriaje';
import { useSonidoTriaje } from '../hooks/useSonidoTriaje';
import { rutaUciDesdeTriaje } from '../services/flujoTriajeUci';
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
  guardarCheckpoint,
  leerConsulta,
  plazos,
  quitarCheckpoint,
  reductorConsulta,
  type Registro,
} from '../services/triajeEstado';
import { descargarInformeTriaje } from '../utils/informeTriaje';

const Estacion = lazy(() => import('../components/uci/EstacionTriaje3D'));

export function Triaje() {
  const location = useLocation();
  const registro = (location.state as { triajeEditar?: Registro } | null)?.triajeEditar;
  return (
    <ConsultaActiva
      key={registro ? location.key : 'triaje'}
      registro={registro}
      claveRuta={location.key}
    />
  );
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

function ConsultaActiva({ registro, claveRuta }: { registro?: Registro; claveRuta: string }) {
  const navigate = useNavigate();
  const [consulta, dispatch] = useReducer(reductorConsulta, { registro, claveRuta }, abrirConsulta);
  const [ocupado, setOcupado] = useState(false);
  const [pausado, setPausado] = useState(false);
  const [velocidad, setVelocidad] = useState<1 | 2>(1);
  const [camaraLibre, setCamaraLibre] = useState(false);
  const solicitud = useRef<AbortController | null>(null);
  const voz = useDictadoTriaje();
  const sonido = useSonidoTriaje(consulta, pausado);
  const estacion = consulta.etapa === 'entrevista' ? consulta.sesionSensor : undefined;
  useEstacionTriaje(estacion, dispatch);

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
      errorDni,
      errorEvaluacion,
    ]
  );
  useEffect(() => () => solicitud.current?.abort(), []);

  const tramo =
    etapa in plazos && (etapa !== 'antropometria' || medir)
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
  }, [etapa, tramo, relojActivo, pausado, velocidad]);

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

  function consultar() {
    void operacion(
      async (signal) => {
        const ficha = await identificar(dni, signal);
        if (!signal.aborted) dispatch({ tipo: 'ficha', ficha });
      },
      (error) => dispatch({ tipo: 'errorDni', mensaje: mensaje(error) })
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
  function nuevo() {
    solicitud.current?.abort();
    solicitud.current = null;
    voz.detener();
    setOcupado(false);
    setPausado(false);
    setCamaraLibre(false);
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
      edad: paciente.edad ?? 0,
      peso: paciente.peso,
      altura: paciente.altura,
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
        />
      </div>
      <HojaTriaje
        consulta={consulta}
        dispatch={dispatch}
        ocupado={ocupado}
        voz={voz.voz}
        avisoVoz={voz.aviso}
        onBuscar={consultar}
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
        onUci={() => {
          if (idGuardado) navigate(rutaUciDesdeTriaje(idGuardado));
        }}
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
