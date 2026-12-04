import { faseTexto } from '../services/remedicionUci';
import { useRemedicionUci } from '../hooks/useRemedicionUci';
import { MedicionUciPanel } from '../components/uci/MedicionUciPanel';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EscenaUci } from '../components/uci/EscenaUci';
import { ColaUci, PacienteUciPanel, SignosUciPanel, SintomasUci } from '../components/uci/PanelUci';
import { pestanasUci, type PestanaUci } from '../components/uci/pestanasUci';
import { useHistorialUci, useSalaUci } from '../hooks/useSalaUci';
import { perfilUci, permiteGestionarUci, uci, type IngresoUci } from '../services/uciApi';
import '../uci.css';

export default function UciVirtual() {
  const [params, setParams] = useSearchParams();
  const triaje = params.get('triaje');
  const { sala, avisoRed, revisar, manejarError } = useSalaUci();
  const [numero, setNumero] = useState(1);
  const [vista, setVista] = useState<PestanaUci>();
  const [ingresar, setIngresar] = useState<IngresoUci>();
  const [camaPropuesta, setCamaPropuesta] = useState<number>();
  const [confirmarEgreso, setConfirmarEgreso] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const vinculada = triaje ? sala?.camas.find((c) => c.ingreso?.triajeId === triaje) : undefined;
  const pendiente = triaje ? sala?.cola.some((i) => i.triajeId === triaje) : false;
  const cama = vinculada ?? sala?.camas.find((c) => c.numero === numero) ?? sala?.camas[0];
  const ingreso = cama?.ingreso ?? null;
  const pestana = vista ?? (triaje && !vinculada ? 'Cola de ingreso' : 'Paciente');
  const libres = sala?.camas.filter((c) => !c.ingreso) ?? [];
  const destino = libres.find((c) => c.numero === camaPropuesta)?.numero ?? libres[0]?.numero;
  const { historial, errorLecturas } = useHistorialUci(ingreso);
  const perfil = perfilUci();
  const puedeGestionar = permiteGestionarUci(perfil.rol);
  const medicion = useRemedicionUci(ingreso, historial, perfil.id, revisar, manejarError);

  async function cambiarCama(n: number) {
    if (ocupado || medicion.pendiente || n === cama?.numero) return;
    if (await medicion.cancelar()) elegir(n);
  }

  function elegir(n: number) {
    setParams({}, { replace: true });
    setNumero(n);
    setVista('Paciente');
    medicion.limpiarAviso();
    setIngresar(undefined);
    setConfirmarEgreso(false);
    setAviso('');
  }

  async function aceptar() {
    if (!ingresar || !destino || ocupado) return;
    setOcupado(true);
    setAviso('');
    try {
      await uci('/ingresos/' + ingresar.id + '/aceptar', {
        method: 'PATCH',
        body: JSON.stringify({ cama: destino }),
      });
      elegir(destino);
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
      if (cama) elegir(cama.numero);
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
        <h1>UCI virtual</h1>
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
            alElegir={(n) => void cambiarCama(n)}
          />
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
                <small>{c.ingreso ? 'Ocupada' : 'Libre'}</small>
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
                aria-selected={pestana === p}
                aria-controls="uci-tab-panel"
                onClick={() => {
                  setVista(p);
                  setIngresar(undefined);
                  setConfirmarEgreso(false);
                }}
              >
                {p}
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
                  seleccionar={(i) => {
                    setIngresar(i);
                    setCamaPropuesta(libres[0]?.numero);
                    setAviso('');
                  }}
                />
              </>
            )}
            {pestana !== 'Cola de ingreso' && cama && !ingreso && (
              <div className="uci-vacia">
                <span>CAMA {cama.numero}</span>
                <h2>Cama libre</h2>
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
              <SignosUciPanel cama={cama} historial={historial} errorLecturas={errorLecturas} />
            )}
          </div>
          <footer className="uci-acciones">
            {(aviso || medicion.aviso) && <p role="status">{aviso || medicion.aviso}</p>}
            {ingresar && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void aceptar();
                }}
              >
                <label>
                  Asignar cama a {ingresar.triaje.nombreCompleto || 'paciente'}
                  <select
                    disabled={ocupado || !libres.length}
                    value={destino ?? ''}
                    onChange={(e) => setCamaPropuesta(Number(e.target.value))}
                  >
                    {!libres.length && <option value="">Esperando cama</option>}
                    {libres.map((c) => (
                      <option key={c.numero} value={c.numero}>
                        Cama {c.numero}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="uci-fila">
                  <button
                    className="uci-boton"
                    disabled={ocupado}
                    type="button"
                    onClick={() => setIngresar(undefined)}
                  >
                    Cancelar
                  </button>
                  <button
                    className="uci-boton uci-primario"
                    type="submit"
                    disabled={ocupado || !destino}
                  >
                    Confirmar ingreso
                  </button>
                </div>
              </form>
            )}
            {pestana !== 'Cola de ingreso' && ingreso && puedeGestionar && !confirmarEgreso && (
              <MedicionUciPanel
                key={ingreso.id + ':' + (medicion.fase === 'LISTO')}
                medicion={medicion}
                ocupada={ocupado}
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
                  disabled={ocupado}
                  onClick={() => setConfirmarEgreso(true)}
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
