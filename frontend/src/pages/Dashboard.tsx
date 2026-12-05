import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { leerConsulta, nombresEtapas, quitarCheckpoint } from '../services/triajeEstado';
import { API } from '../services/api';
import { rutaUciDesdeTriaje } from '../services/flujoTriajeUci';
import {
  mensajeUci,
  obtenerSalaUci,
  perfilUci,
  permiteGestionarUci,
  uci,
  type SalaUci,
} from '../services/uciApi';
import { descargarInformeTriaje } from '../utils/informeTriaje';

type Triaje = {
  id: string;
  simulado?: boolean;
  nombreCompleto?: string;
  telefono?: string;
  dni?: string;
  edad?: number;
  peso?: number;
  altura?: number;
  sintomas: string;
  urgencia: 'ALTA' | 'MEDIA' | 'BAJA' | string;
  especialidad: string;
  recomendacion: string;
  creadoEn?: string;
  fecha?: string;
};

type Metricas = { pacientesHoy: number; urgenciasAltas: number };

export const Dashboard = () => {
  const navigate = useNavigate();
  const [metricas, setMetricas] = useState<Metricas>();
  const [sala, setSala] = useState<SalaUci>();
  const [proponiendo, setProponiendo] = useState<string>();
  const [historial, setHistorial] = useState<Triaje[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorHistorial, setErrorHistorial] = useState(false);
  const [estadoIA, setEstadoIA] = useState<'Comprobando' | 'Activo' | 'No disponible'>(
    'Comprobando'
  );
  const [motivoIA, setMotivoIA] = useState<string>();
  const [checkpoint] = useState(leerConsulta);
  const consulta = checkpoint?.etapa === 'fin' ? null : checkpoint;

  const cargar = useCallback(async () => {
    const token = localStorage.getItem('medisync_token');

    if (!token) {
      navigate('/login');
      return;
    }

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    setCargando(true);
    setErrorHistorial(false);
    try {
      const [resultadoHistorial, resultadoMetricas] = await Promise.allSettled([
        fetch(`${API}/triajes`, { headers: authHeaders, cache: 'no-store' }),
        fetch(`${API}/triajes/dashboard`, { headers: authHeaders, cache: 'no-store' }),
      ]);
      const rh = resultadoHistorial.status === 'fulfilled' ? resultadoHistorial.value : undefined;
      const rm = resultadoMetricas.status === 'fulfilled' ? resultadoMetricas.value : undefined;

      if (rh?.status === 401 || rh?.status === 403) {
        localStorage.removeItem('medisync_token');
        localStorage.removeItem('medisync_user');
        toast.error('Sesión vencida. Ingrese nuevamente.');
        navigate('/login');
        return;
      }

      const [triajes, resumen] = await Promise.all([
        rh?.ok ? rh.json().catch(() => null) : null,
        rm?.ok ? rm.json().catch(() => null) : null,
      ]);
      if (Array.isArray(triajes)) setHistorial(triajes);
      else setErrorHistorial(true);

      setMetricas(
        Number.isFinite(resumen?.pacientesHoy) && Number.isFinite(resumen?.urgenciasAltas)
          ? resumen
          : undefined
      );
    } finally {
      setCargando(false);
    }
  }, [navigate]);

  useEffect(() => {
    const tareaInicial = window.setTimeout(() => void cargar(), 0);
    fetch(`${API}/estado-ia`)
      .then(async (r) => {
        const datos = await r.json();
        setEstadoIA(datos.estado === 'activo' || datos.activo ? 'Activo' : 'No disponible');
        setMotivoIA(typeof datos.motivo === 'string' ? datos.motivo : undefined);
      })
      .catch(() => {
        setEstadoIA('No disponible');
        setMotivoIA('red');
      });
    return () => window.clearTimeout(tareaInicial);
  }, [cargar]);

  useEffect(() => {
    const abort = new AbortController();
    let siguiente = 0;
    async function consultar() {
      try {
        const datos = await obtenerSalaUci(abort.signal);
        if (!abort.signal.aborted) setSala(datos);
      } catch {
        if (!abort.signal.aborted) setSala(undefined);
      } finally {
        if (!abort.signal.aborted) siguiente = window.setTimeout(consultar, 5000);
      }
    }
    void consultar();
    return () => {
      abort.abort();
      window.clearTimeout(siguiente);
    };
  }, []);

  const ocupadas = sala?.camas.flatMap(({ ingreso }) => (ingreso ? [ingreso] : [])) ?? [];
  const activosUci = new Set([...ocupadas, ...(sala?.cola ?? [])].map(({ triajeId }) => triajeId));
  const puedeProponer = permiteGestionarUci(perfilUci().rol);

  async function proponer(triajeId: string) {
    setProponiendo(triajeId);
    try {
      await uci('/ingresos', { method: 'POST', body: JSON.stringify({ triajeId }) });
      navigate(rutaUciDesdeTriaje(triajeId));
    } catch (error) {
      toast.error(mensajeUci(error));
    } finally {
      setProponiendo(undefined);
    }
  }

  const eliminarTriaje = async (id: string) => {
    if (!confirm('¿Está seguro de eliminar este registro de triaje?')) return;

    try {
      const token = localStorage.getItem('medisync_token');
      const res = await fetch(`${API}/triajes/${id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || 'No se pudo eliminar el triaje.');
      }

      toast.success('Triaje eliminado correctamente.');
      cargar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error al eliminar');
    }
  };

  const tarjeta =
    'bg-white/90 dark:bg-slate-900/90 backdrop-blur p-6 rounded-2xl border border-white dark:border-slate-800 shadow-xl shadow-slate-900/5';

  return (
    <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      {/* Encabezado Principal */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Panel de control</h2>
          <p className="text-sm text-slate-500 mt-1">Resumen operativo e historial de pacientes.</p>
        </div>
        <button
          onClick={() => {
            quitarCheckpoint();
            navigate('/triaje');
          }}
          className="bg-linear-to-r from-teal-600 to-cyan-600 text-white font-semibold px-5 py-3 rounded-xl shadow-lg cursor-pointer"
        >
          Nueva consulta
        </button>
      </div>

      {/* Tarjetas de Métricas Globales */}
      <div className="grid md:grid-cols-3 gap-6">
        <div className={tarjeta}>
          <p className="text-sm text-slate-500">Pacientes hoy</p>
          <p className="text-3xl font-bold mt-2">{metricas?.pacientesHoy ?? '—'}</p>
        </div>
        <div className={tarjeta}>
          <p className="text-sm text-slate-500">Urgencias altas</p>
          <p className="text-3xl font-bold mt-2 text-red-600">{metricas?.urgenciasAltas ?? '—'}</p>
        </div>
        <div className={tarjeta}>
          <p className="text-sm text-slate-500">Estado de IA</p>
          <p
            className={`text-2xl font-bold mt-2 ${
              estadoIA === 'Activo'
                ? 'text-emerald-600'
                : estadoIA === 'Comprobando'
                  ? 'text-amber-600'
                  : 'text-red-600'
            }`}
          >
            {estadoIA}
          </p>
          {motivoIA && (
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {(
                {
                  sin_clave: 'Falta configurar la clave de Gemini.',
                  clave_invalida: 'Gemini rechazó el acceso.',
                  modelo_no_disponible: 'El modelo no está disponible.',
                  cuota_excedida: 'Se alcanzó la cuota de Gemini.',
                  red: 'No se pudo conectar con Gemini.',
                  respuesta_invalida: 'Gemini devolvió una respuesta inválida.',
                } as Record<string, string>
              )[motivoIA] ?? 'Gemini no está disponible.'}
            </p>
          )}
        </div>
      </div>

      <section aria-labelledby="sala-triaje" className={tarjeta}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 id="sala-triaje" className="text-xl font-bold">
              Sala de triaje
            </h3>
            <p role="status" className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {consulta
                ? 'Paciente en curso — ' + nombresEtapas[consulta.etapa]
                : 'Sin paciente en curso'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {consulta && (
              <Link
                to="/triaje"
                className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-600"
              >
                Continuar consulta
              </Link>
            )}
            <Link
              to="/uci-virtual"
              className="rounded-lg border border-teal-600 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 dark:text-teal-100 dark:hover:bg-teal-950"
            >
              {sala
                ? 'UCI: ' +
                  ocupadas.length +
                  '/' +
                  sala.capacidad +
                  ' camas · ' +
                  sala.cola.length +
                  ' en cola'
                : 'Entrar a la UCI virtual'}
            </Link>
          </div>
        </div>
      </section>

      {/* BLOQUE INDEPENDIENTE 2: Historial de Triajes */}
      <section className="bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-white dark:border-slate-800 shadow-xl overflow-hidden">
        <header className="p-6 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-xl font-bold">Historial de triajes</h3>
          <p className="text-sm text-slate-500 mt-1">
            Consulta los registros o continúa un caso en la UCI virtual.
          </p>
        </header>

        {errorHistorial && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-6 dark:border-slate-800">
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              No se pudo cargar el historial de triajes.
            </p>
            <button
              type="button"
              onClick={() => void cargar()}
              className="rounded-lg border border-teal-600 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 dark:text-teal-100 dark:hover:bg-teal-950"
            >
              Volver a intentar
            </button>
          </div>
        )}

        {cargando && historial.length === 0 ? (
          <p className="p-6 text-slate-500">Cargando...</p>
        ) : historial.length === 0 ? (
          !errorHistorial && (
            <p className="p-8 text-center text-slate-500">Aún no hay triajes guardados.</p>
          )
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {historial.map((t) => {
              const tituloPaciente =
                t.nombreCompleto ||
                (t.telefono ? `WhatsApp: ${t.telefono.replace('@lid', '')}` : 'Paciente');
              const fechaRegistro = t.creadoEn || t.fecha || new Date().toISOString();

              return (
                <article key={t.id} className="p-6">
                  <div className="flex flex-col lg:flex-row justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap gap-2 items-center">
                        <h4 className="text-lg font-bold">{tituloPaciente}</h4>
                        <span
                          className={`text-xs font-bold px-2 py-1 rounded-lg ${
                            t.urgencia === 'ALTA'
                              ? 'bg-red-100 text-red-700'
                              : t.urgencia === 'MEDIA'
                                ? 'bg-yellow-100 text-yellow-700'
                                : 'bg-green-100 text-green-700'
                          }`}
                        >
                          {t.urgencia}
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 mt-1">
                        DNI {t.dni || 'sin registrar'} ·{' '}
                        {t.edad != null ? `${t.edad} años` : 'Edad no reg.'} ·{' '}
                        {t.peso ? `${t.peso} kg` : 'Peso no reg.'}
                      </p>
                      <p className="text-sm text-slate-500">
                        {new Date(fechaRegistro).toLocaleString('es-PE')}
                      </p>
                      <p className="text-sm mt-3">
                        <strong>Síntomas:</strong> {t.sintomas}
                      </p>
                      <p className="text-sm mt-1">
                        <strong>Especialidad:</strong> {t.especialidad}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0 items-start">
                      {!t.simulado && (t.urgencia === 'ALTA' || activosUci.has(t.id)) && (
                        <Link
                          to={rutaUciDesdeTriaje(t.id)}
                          className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-300 dark:hover:bg-teal-950"
                        >
                          Abrir en UCI
                        </Link>
                      )}
                      {!t.simulado &&
                        t.urgencia === 'MEDIA' &&
                        puedeProponer &&
                        sala &&
                        !activosUci.has(t.id) && (
                          <button
                            type="button"
                            disabled={!!proponiendo}
                            onClick={() => void proponer(t.id)}
                            className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50 dark:border-teal-800 dark:text-teal-300"
                          >
                            {proponiendo === t.id ? 'Enviando…' : 'Proponer ingreso a UCI'}
                          </button>
                        )}
                      <button
                        onClick={() =>
                          descargarInformeTriaje({
                            nombreCompleto:
                              t.nombreCompleto ||
                              (t.telefono
                                ? `WhatsApp: ${t.telefono.replace('@lid', '')}`
                                : 'Paciente'),
                            dni: t.dni || 'Sin registrar',
                            edad: t.edad ?? null,
                            peso: t.peso ?? null,
                            altura: t.altura ?? null,
                            sintomas: t.sintomas,
                            urgencia:
                              t.urgencia === 'ALTA' ||
                              t.urgencia === 'MEDIA' ||
                              t.urgencia === 'BAJA'
                                ? t.urgencia
                                : 'MEDIA',
                            especialidad: t.especialidad,
                            recomendacion: t.recomendacion,
                            creadoEn: t.creadoEn || t.fecha || new Date().toISOString(),
                          })
                        }
                        className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
                      >
                        Descargar informe
                      </button>
                      <button
                        onClick={() =>
                          navigate('/triaje', {
                            state: { triajeEditar: t, entrada: crypto.randomUUID() },
                          })
                        }
                        className="px-3 py-2 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-700 text-sm font-semibold cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => void eliminarTriaje(t.id)}
                        className="px-3 py-2 rounded-lg bg-red-100 hover:bg-red-200 text-red-700 text-sm font-semibold cursor-pointer"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
};
