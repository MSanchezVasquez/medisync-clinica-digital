import { useBipUci } from '../hooks/useBipUci';
import { faseTexto } from '../services/remedicionUci';
import { useRemedicionUci } from '../hooks/useRemedicionUci';
import { MedicionUciPanel } from '../components/uci/MedicionUciPanel';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CamaraUci } from '../components/uci/CamaraUci';
import type {
  MedicionEscenaUci,
  TrasladoUci,
  VistaEscenaUci,
} from '../components/uci/tiposEscenaUci';
import { tiemposTraslado } from '../components/uci/navegacionUci';
import { iniciarRelojUci, useAnimatedTraslado, useRelojUci } from '../hooks/useAnimatedTraslado';
import { tiemposUci } from '../services/remedicionUci';
import { EscenaUci } from '../components/uci/EscenaUci';
import { ColaUci, PacienteUciPanel, SignosUciPanel, SintomasUci } from '../components/uci/PanelUci';
import { pestanasUci, type PestanaUci } from '../components/uci/pestanasUci';
import { useHistorialUci, useMovimientoReducido, useSalaUci } from '../hooks/useSalaUci';
import { perfilUci, permiteGestionarUci, uci, type IngresoUci } from '../services/uciApi';
import '../uci.css';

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
  const { sala, avisoRed, revisar, manejarError } = useSalaUci();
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
  const [confirmarEgreso, setConfirmarEgreso] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const vinculada = triaje ? sala?.camas.find((c) => c.ingreso?.triajeId === triaje) : undefined;
  const pendiente = triaje ? sala?.cola.some((i) => i.triajeId === triaje) : false;
  const cama = vinculada ?? sala?.camas.find((c) => c.numero === numero) ?? sala?.camas[0];
  const ingreso = cama?.ingreso ?? null;
  const pestana = vista ?? (triaje && !vinculada ? 'Cola de ingreso' : 'Paciente');
  const { historial, errorLecturas } = useHistorialUci(ingreso);
  const perfil = perfilUci();
  const puedeGestionar = permiteGestionarUci(perfil.rol);
  const medicion = useRemedicionUci(ingreso, historial, perfil.id, revisar, manejarError);
  useBipUci(medicion.fase, medicion.transcurrido);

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
    if (ocupado || medicion.pendiente) return;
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
    setConfirmarEgreso(false);
    setAviso('');
  }

  async function aceptar(ingresar: IngresoUci) {
    if (ocupado || enTraslado) return;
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

  async function egresar() {
    if (!ingreso || ocupado) return;
    if (!(await medicion.cancelar())) return;
    setOcupado(true);
    setAviso('');
    try {
      await uci('/ingresos/' + ingreso.id + '/egresar', { method: 'PATCH' });
      if (cama) {
        elegir(cama.numero);
        if (!reducido) {
          setTraslado({ cama: cama.numero, ingreso, tipo: 'egreso', inicio: iniciarRelojUci() });
          setCamara('general');
        }
      }
      setAviso('Egreso registrado. La cama está disponible.');
      revisar();
    } catch (error) {
      setAviso(manejarError(error));
      revisar();
    } finally {
      setOcupado(false);
      setConfirmarEgreso(false);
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
          {sala
            ? sala.camas.filter((c) => c.ingreso).length + '/' + sala.capacidad + ' camas ocupadas'
            : 'Consultando sala…'}
          {sala ? ' · ' + sala.cola.length + ' en cola' : ''}
        </p>
      </div>
      <div className="uci-cabina">
        <section className="uci-escena" aria-label="Sala de cuidados intensivos">
          <EscenaUci
            camas={sala?.camas ?? []}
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
            {sala?.camas.map((c) => (
              <button
                type="button"
                key={c.numero}
                data-estado={c.ingreso ? 'ocupada' : 'libre'}
                disabled={ocupado}
                aria-pressed={pestana !== 'Cola de ingreso' && cama?.numero === c.numero}
                onClick={() => void cambiarCama(c.numero)}
              >
                <strong>Cama {c.numero}</strong>
                <small>
                  {c.ingreso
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
          <div className="uci-tabs" role="tablist" aria-label="Vista del panel">
            {pestanasUci.map((p, i) => (
              <button
                type="button"
                key={p}
                id={'uci-tab-' + i}
                role="tab"
                tabIndex={pestana === p ? 0 : -1}
                onKeyDown={(e) => {
                  const tecla = e.key;
                  const total = pestanasUci.length;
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
                  setVista(pestanasUci[siguiente]);
                  setConfirmarEgreso(false);
                  document.getElementById('uci-tab-' + siguiente)?.focus();
                }}
                aria-selected={pestana === p}
                aria-controls="uci-tab-panel"
                onClick={() => {
                  setVista(p);
                  setConfirmarEgreso(false);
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
            aria-labelledby={'uci-tab-' + pestanasUci.indexOf(pestana)}
          >
            {avisoRed && (
              <p className="uci-aviso" role="status">
                Conexión con la UCI: {avisoRed}
              </p>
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
                  puedeGestionar={puedeGestionar}
                  ocupado={ocupado || enTraslado}
                  seleccionar={(i) => void aceptar(i)}
                />
              </>
            )}
            {pestana !== 'Cola de ingreso' && cama && !ingreso && (
              <div className="uci-vacia">
                <span>CAMA {cama.numero}</span>
                <h2>Cama libre</h2>
                {sala && !sala.cola.length && sala.camas.every((c) => !c.ingreso) && (
                  <>
                    <p>Aún no hay pacientes en la UCI. Los triajes de urgencia ALTA llegan aquí.</p>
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
                cama={cama}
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
            {pestana !== 'Cola de ingreso' && ingreso && puedeGestionar && !confirmarEgreso && (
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
              puedeGestionar &&
              (confirmarEgreso ? (
                <div>
                  <p>¿Confirmas el egreso y la liberación de la cama {cama?.numero}?</p>
                  <div className="uci-fila">
                    <button
                      className="uci-boton"
                      type="button"
                      disabled={ocupado}
                      onClick={() => setConfirmarEgreso(false)}
                    >
                      Cancelar
                    </button>
                    <button
                      className="uci-boton uci-peligro"
                      type="button"
                      disabled={ocupado}
                      onClick={() => void egresar()}
                    >
                      Confirmar egreso
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="uci-boton"
                  type="button"
                  disabled={ocupado || enTraslado || medicion.fase !== 'LISTO'}
                  onClick={() => {
                    if (!enTraslado) setConfirmarEgreso(true);
                  }}
                >
                  Egresar de la UCI
                </button>
              ))}
          </footer>
        </section>
      </div>
    </main>
  );
}
