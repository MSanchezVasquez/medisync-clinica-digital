import { useBipUci } from '../hooks/useBipUci';
import { faseTexto } from '../services/remedicionUci';
import { useRemedicionUci } from '../hooks/useRemedicionUci';
import { MedicionUciPanel } from '../components/uci/MedicionUciPanel';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CamaraUci } from '../components/uci/CamaraUci';
import type {
  CamaEscenaUci,
  MedicionEscenaUci,
  TrasladoUci,
  VistaEscenaUci,
} from '../components/uci/tiposEscenaUci';
import { tiemposTraslado } from '../components/uci/navegacionUci';
import { iniciarRelojUci, useAnimatedTraslado, useRelojUci } from '../hooks/useAnimatedTraslado';
import { tiemposUci } from '../services/remedicionUci';
import { SalaUci3D } from '../components/uci/SalaUci3D';
import {
  AltaUciPanel,
  ColaUci,
  PacienteUciPanel,
  SignosUciPanel,
  SintomasUci,
} from '../components/uci/PanelUci';
import { pestanasUci, type PestanaUci } from '../components/uci/pestanasUci';
import { useHistorialUci, useMovimientoReducido, useSalaUci } from '../hooks/useSalaUci';
import {
  perfilUci,
  permiteGestionarCamasUci,
  permiteGestionarUci,
  uci,
  type IngresoUci,
} from '../services/uciApi';
import '../uci.css';

const pestanasAlta = ['Paciente', 'Cola de ingreso'] as const;
const camasSinDatos: CamaEscenaUci[] = [1, 2, 3, 4].map((numero) => ({
  numero,
  ingreso: null,
  lectura: null,
  senal: 'EN_ESPERA',
}));

export default function UciVirtual() {
  const location = useLocation();
  const navegar = useNavigate();
  const [llegada] = useState(() => {
    const dato = (location.state as { trasladoUci?: { ingresoId: string; cama: number } } | null)
      ?.trasladoUci;
    return dato ? { ...dato, inicio: iniciarRelojUci() } : undefined;
  });
  useEffect(() => {
    if (location.state?.trasladoUci) {
      void navegar(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location.pathname, location.search, location.state, navegar]);
  const [params, setParams] = useSearchParams();
  const triaje = params.get('triaje');
  const altaId = params.get('alta');
  const { sala, avisoRed, revisar, manejarError } = useSalaUci();
  const estadoSala = !sala ? 'sin-datos' : avisoRed ? 'desactualizada' : 'vigente';
  const salaDisponible = estadoSala === 'vigente';
  const camasEscena = sala?.camas ?? camasSinDatos;
  const reducido = useMovimientoReducido();
  const [trasladoLocal, setTraslado] = useState<TrasladoUci>();
  const ingresoLlegada = sala?.camas.find((c) => c.ingreso?.id === llegada?.ingresoId)?.ingreso;
  const traslado: TrasladoUci | undefined =
    trasladoLocal ??
    (llegada && ingresoLlegada
      ? { ingreso: ingresoLlegada, cama: llegada.cama, tipo: 'ingreso', inicio: llegada.inicio }
      : undefined);
  const [camara, setCamara] = useState<VistaEscenaUci>();
  const [regreso, setRegreso] = useState<{ cama: number; inicio: number; avance: number }>();
  const tiempoRegreso = useRelojUci(regreso?.inicio, tiemposUci.regreso);
  const tiempoTraslado = useAnimatedTraslado(traslado);
  const enTraslado = !reducido && tiempoTraslado < tiemposTraslado.fin;
  const [numero, setNumero] = useState(1);
  const [vista, setVista] = useState<PestanaUci>();
  const [porLiberar, setPorLiberar] = useState<string>();
  const [fichaAlta, setFichaAlta] = useState<{
    id: string;
    ingreso?: IngresoUci;
    error?: string;
  }>();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const ficha = fichaAlta?.id === altaId ? fichaAlta : undefined;
  const alta = ficha?.ingreso?.estado === 'EGRESADO' ? ficha.ingreso : undefined;
  const lecturaAlta = alta?.mediciones.find((m) => m.detalle?.tipo === 'ALTA_SIMULADA');
  const numeroSeleccionado = lecturaAlta?.detalle?.cama ?? numero;
  const vinculada = triaje ? sala?.camas.find((c) => c.ingreso?.triajeId === triaje) : undefined;
  const pendiente = triaje ? sala?.cola.some((i) => i.triajeId === triaje) : false;
  const cama =
    vinculada ?? sala?.camas.find((c) => c.numero === numeroSeleccionado) ?? sala?.camas[0];
  const ingreso = altaId ? null : (cama?.ingreso ?? null);
  const confirmarEgreso = !!ingreso && porLiberar === ingreso.id;
  const pestanas: readonly PestanaUci[] = altaId ? pestanasAlta : pestanasUci;
  const pestana =
    vista && pestanas.includes(vista)
      ? vista
      : triaje && !vinculada
        ? 'Cola de ingreso'
        : 'Paciente';
  const { historial, errorLecturas } = useHistorialUci(ingreso);
  const perfil = perfilUci();
  const puedeGestionar = permiteGestionarUci(perfil.rol);
  const puedeGestionarCamas = permiteGestionarCamasUci(perfil.rol);
  const medicion = useRemedicionUci(ingreso, historial, perfil.id, revisar, manejarError);
  const liberacionOcupada =
    !salaDisponible || ocupado || enTraslado || medicion.pendiente || medicion.fase !== 'LISTO';
  useBipUci(medicion.fase, medicion.transcurrido);

  useEffect(() => {
    if (!altaId || fichaAlta?.id === altaId) return;
    const aborto = new AbortController();
    void uci<IngresoUci>('/ingresos/' + encodeURIComponent(altaId), { signal: aborto.signal })
      .then((registro) => {
        if (!aborto.signal.aborted) setFichaAlta({ id: altaId, ingreso: registro });
      })
      .catch((error) => {
        if (!aborto.signal.aborted) setFichaAlta({ id: altaId, error: manejarError(error) });
      });
    return () => aborto.abort();
  }, [altaId, fichaAlta?.id, manejarError]);

  useEffect(() => {
    if (!regreso) return;
    const limpiar = window.setTimeout(() => setRegreso(undefined), tiemposUci.regreso);
    return () => window.clearTimeout(limpiar);
  }, [regreso]);

  const renderMedicion: MedicionEscenaUci | undefined = regreso
    ? {
        cama: regreso.cama,
        fase: 'REGRESANDO',
        transcurrido: tiempoRegreso,
        regresoDesde: 0,
        avanceRegreso: regreso.avance,
      }
    : cama
      ? { ...medicion, cama: cama.numero }
      : undefined;
  const vistaEscena = camara ?? (vinculada && !enTraslado ? 'cama' : 'general');
  const tramo = !enTraslado
    ? ''
    : traslado?.tipo === 'egreso'
      ? 'Traslado de egreso'
      : tiempoTraslado < tiemposTraslado.colchón
        ? 'Traslado a la cama'
        : 'Conectando los sensores';

  async function cambiarCama(n: number) {
    if (!salaDisponible || ocupado || medicion.pendiente) return;
    if (altaId) {
      elegir(n);
      return;
    }
    if (n === cama?.numero) {
      setVista('Paciente');
      setCamara('cama');
      return;
    }
    if (await medicion.cancelar()) {
      if (cama && medicion.cancelable && medicion.propio && !reducido)
        setRegreso({
          cama: cama.numero,
          inicio: iniciarRelojUci(),
          avance: Math.max(
            0,
            Math.min(
              1,
              (medicion.transcurrido - tiemposUci.salida) / (tiemposUci.llegada - tiemposUci.salida)
            )
          ),
        });
      elegir(n);
    }
  }

  function elegir(n: number) {
    setParams({}, { replace: true });
    setNumero(n);
    setCamara('cama');
    setVista('Paciente');
    medicion.limpiarAviso();
    setPorLiberar(undefined);
    setAviso('');
  }

  async function aceptar(ingresar: IngresoUci) {
    if (!salaDisponible || ocupado || enTraslado) return;
    setOcupado(true);
    setAviso('');
    try {
      const aceptado = await uci<IngresoUci>('/ingresos/' + ingresar.id + '/aceptar', {
        method: 'PATCH',
      });
      const destino = aceptado.cama;
      if (destino === null) return;
      elegir(destino);
      if (!reducido) {
        setTraslado({
          cama: destino,
          ingreso: { ...ingresar, ...aceptado },
          tipo: 'ingreso',
          inicio: iniciarRelojUci(),
        });
        setCamara('general');
      }
      setAviso('Ingreso aceptado · Cama ' + destino);
      revisar();
    } catch (error) {
      setAviso(manejarError(error));
      revisar();
    } finally {
      setOcupado(false);
    }
  }

  async function liberarCama() {
    if (!ingreso || !cama || !confirmarEgreso || liberacionOcupada || !puedeGestionarCamas) return;
    setOcupado(true);
    setAviso('');
    try {
      const registro = await uci<IngresoUci>('/ingresos/' + ingreso.id + '/liberar', {
        method: 'PATCH',
      });
      setFichaAlta({ id: registro.id, ingreso: registro });
      setParams({ alta: registro.id }, { replace: true });
      setNumero(cama.numero);
      setVista('Paciente');
      if (!reducido) {
        setTraslado({
          cama: cama.numero,
          ingreso: registro,
          tipo: 'egreso',
          inicio: iniciarRelojUci(),
        });
        setCamara('general');
      }
      medicion.limpiarAviso();
      revisar();
    } catch (error) {
      setAviso(manejarError(error));
      revisar();
    } finally {
      setOcupado(false);
      setPorLiberar(undefined);
    }
  }

  return (
    <main className="uci-main">
      <div className="uci-cabecera">
        <div className="uci-fila">
          <h1>UCI virtual</h1>
          {triaje && (
            <Link className="uci-enlace" to="/triaje">
              ← Volver al triaje
            </Link>
          )}
        </div>
        <p role="status">
          {sala && salaDisponible
            ? sala.camas.filter((c) => c.ingreso).length +
              '/' +
              sala.capacidad +
              ' camas ocupadas · ' +
              sala.cola.length +
              ' en cola'
            : avisoRed
              ? sala
                ? 'Datos de sala desactualizados'
                : 'Estado de la sala no disponible'
              : 'Consultando sala…'}
        </p>
      </div>
      <div className="uci-cabina">
        <section className="uci-escena" aria-label="Sala de cuidados intensivos">
          <SalaUci3D
            camas={camasEscena}
            estadoSala={estadoSala}
            numero={cama?.numero ?? 1}
            vista={vistaEscena}
            suave={reducido}
            traslado={traslado}
            medicion={renderMedicion}
            alElegir={(n) => void cambiarCama(n)}
          />
          <CamaraUci vista={vistaEscena} seleccionar={setCamara} />
          {tramo && (
            <p className="uci-traslado" role="status">
              {tramo} · Cama {traslado?.cama}
            </p>
          )}
          <div className="uci-camas" aria-label="Camas de UCI">
            {camasEscena.map((c) => (
              <button
                type="button"
                key={c.numero}
                data-estado={salaDisponible ? (c.ingreso ? 'ocupada' : 'libre') : 'sin-confirmar'}
                disabled={!salaDisponible || ocupado}
                aria-pressed={pestana !== 'Cola de ingreso' && cama?.numero === c.numero}
                onClick={() => void cambiarCama(c.numero)}
              >
                <strong>Cama {c.numero}</strong>
                <small>
                  {!salaDisponible
                    ? 'Sin confirmar'
                    : c.ingreso
                      ? c.ingreso.triaje.nombreCompleto || 'Paciente'
                      : enTraslado && traslado?.cama === c.numero && traslado.tipo === 'egreso'
                        ? 'Egreso'
                        : 'Libre'}
                </small>
              </button>
            ))}
          </div>
        </section>
        <section className="uci-panel" aria-label="Información de UCI">
          <div
            className="uci-tabs"
            data-alta={!!altaId}
            role="tablist"
            aria-label="Vista del panel"
          >
            {pestanas.map((p, i) => (
              <button
                type="button"
                key={p}
                id={'uci-tab-' + i}
                role="tab"
                tabIndex={pestana === p ? 0 : -1}
                onKeyDown={(e) => {
                  const tecla = e.key;
                  const total = pestanas.length;
                  const siguiente =
                    tecla === 'ArrowRight'
                      ? (i + 1) % total
                      : tecla === 'ArrowLeft'
                        ? (i + total - 1) % total
                        : tecla === 'Home'
                          ? 0
                          : tecla === 'End'
                            ? total - 1
                            : -1;
                  if (siguiente < 0) return;
                  e.preventDefault();
                  setVista(pestanas[siguiente]);
                  setPorLiberar(undefined);
                  document.getElementById('uci-tab-' + siguiente)?.focus();
                }}
                aria-selected={pestana === p}
                aria-controls="uci-tab-panel"
                onClick={() => {
                  setVista(p);
                  setPorLiberar(undefined);
                }}
              >
                {p === 'Cola de ingreso' ? 'Cola' : p}
                {p === 'Cola de ingreso' && sala?.cola.length ? ' (' + sala.cola.length + ')' : ''}
              </button>
            ))}
          </div>
          <div
            className="uci-contenido"
            id="uci-tab-panel"
            role="tabpanel"
            tabIndex={0}
            aria-labelledby={'uci-tab-' + pestanas.indexOf(pestana)}
          >
            {avisoRed && (
              <div className="uci-aviso">
                <p role="status">
                  {avisoRed}
                  {sala && ' Se muestra la última información recibida.'}
                </p>
                <button type="button" className="uci-boton" onClick={revisar}>
                  Reintentar conexión
                </button>
              </div>
            )}
            {!sala && !avisoRed && !altaId && (
              <p>Cargando el estado de las camas y la cola de ingreso…</p>
            )}
            {pestana === 'Cola de ingreso' && sala && (
              <>
                {triaje && !pendiente && !vinculada && (
                  <p className="uci-secundario">
                    El triaje seleccionado no tiene un ingreso activo.
                  </p>
                )}
                <ColaUci
                  sala={sala}
                  destacado={triaje}
                  puedeConfirmarIngreso={puedeGestionarCamas}
                  ocupado={!salaDisponible || ocupado || enTraslado}
                  seleccionar={(i) => void aceptar(i)}
                />
              </>
            )}
            {pestana === 'Paciente' &&
              altaId &&
              (alta && lecturaAlta ? (
                <AltaUciPanel ingreso={alta} lectura={lecturaAlta} />
              ) : (
                <p role="status">
                  {ficha
                    ? (ficha.error ?? 'Alta simulada no disponible para este ingreso.')
                    : 'Consultando alta…'}
                </p>
              ))}
            {pestana !== 'Cola de ingreso' && !altaId && cama && !ingreso && (
              <div className="uci-vacia">
                <span>CAMA {cama.numero}</span>
                <h2>{salaDisponible ? 'Cama libre' : 'Último estado de la cama: libre'}</h2>
                {salaDisponible &&
                  sala &&
                  !sala.cola.length &&
                  sala.camas.every((c) => !c.ingreso) && (
                    <>
                      <p>
                        Aún no hay pacientes en la UCI. Los triajes de urgencia ALTA llegan aquí.
                      </p>
                      <Link to="/triaje" className="uci-enlace">
                        Ir a triaje
                      </Link>
                    </>
                  )}
                <button
                  className="uci-boton"
                  type="button"
                  onClick={() => setVista('Cola de ingreso')}
                >
                  Ver cola de ingreso
                </button>
              </div>
            )}
            {pestana === 'Paciente' && ingreso && <PacienteUciPanel ingreso={ingreso} />}
            {pestana === 'Síntomas' && ingreso && <SintomasUci ingreso={ingreso} />}
            {pestana === 'Signos vitales' && cama && ingreso && (
              <SignosUciPanel
                cama={salaDisponible ? cama : { ...cama, senal: 'DESACTUALIZADA' }}
                historial={historial}
                errorLecturas={errorLecturas}
                resultado={
                  medicion.fase === 'RESULTADO' || medicion.fase === 'REGRESANDO'
                    ? medicion.resultado
                    : undefined
                }
              />
            )}
          </div>
          <footer className="uci-acciones">
            {(aviso || medicion.aviso) && <p role="status">{aviso || medicion.aviso}</p>}
            {pestana === 'Paciente' && altaId && (
              <button
                type="button"
                className="uci-boton"
                onClick={() => elegir(numeroSeleccionado)}
              >
                Volver a las camas
              </button>
            )}
            {pestana !== 'Cola de ingreso' &&
              salaDisponible &&
              ingreso &&
              puedeGestionar &&
              !confirmarEgreso && (
                <MedicionUciPanel
                  key={ingreso.id + ':' + (medicion.fase === 'LISTO')}
                  medicion={medicion}
                  ocupada={ocupado || enTraslado}
                  suave={reducido}
                />
              )}
            {pestana !== 'Cola de ingreso' && !puedeGestionar && medicion.fase !== 'LISTO' && (
              <p role="status">{faseTexto[medicion.fase]}</p>
            )}
            {pestana !== 'Cola de ingreso' &&
              ingreso &&
              puedeGestionarCamas &&
              (confirmarEgreso ? (
                <div>
                  <p>
                    ¿Dar de alta a {ingreso.triaje.nombreCompleto || 'este paciente'} y liberar la
                    cama {cama?.numero}? Se registrarán signos normales y síntomas resueltos en la
                    simulación.
                  </p>
                  <div className="uci-fila">
                    <button
                      className="uci-boton"
                      type="button"
                      disabled={ocupado}
                      onClick={() => setPorLiberar(undefined)}
                    >
                      Cancelar
                    </button>
                    <button
                      className="uci-boton uci-peligro"
                      type="button"
                      disabled={liberacionOcupada}
                      onClick={() => void liberarCama()}
                    >
                      Confirmar alta simulada
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="uci-boton"
                  type="button"
                  disabled={liberacionOcupada}
                  onClick={() => {
                    if (!enTraslado) setPorLiberar(ingreso.id);
                  }}
                >
                  Liberar cama UCI
                </button>
              ))}
          </footer>
        </section>
      </div>
    </main>
  );
}
