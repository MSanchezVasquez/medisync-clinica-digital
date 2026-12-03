import type { FormEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MedicionesTriaje } from './MedicionesTriaje';
import { ResumenTriaje } from './ResumenTriaje';
import {
  capturaDeConsulta,
  contextoDeConsulta,
  entrevistaCompleta,
  faseSensor,
  listaSensores,
  nombresEtapas,
  plazos,
  sensores,
  valorSensor,
  type Consulta,
  type Urgencia,
} from '../services/triajeEstado';

const principal =
  'rounded-lg bg-teal-700 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-teal-600 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500';
const secundario =
  'rounded-lg border border-slate-400 bg-transparent px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-teal-500';
const campo =
  'w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900 dark:bg-slate-950 dark:text-slate-100 focus-visible:outline-2 focus-visible:outline-teal-500 disabled:opacity-70';
const fases = {
  sin_sensor: 'Sin sensor',
  colocando: 'Colocando sensor…',
  midiendo: 'Midiendo…',
  estable: 'Estable ✓',
};
const destinos: Record<Urgencia, string> = {
  ALTA: 'Emergencia / UCI',
  MEDIA: 'Observación',
  BAJA: 'Consulta general',
  NULA: 'Orientación y salida',
};
const urgencias: Record<Urgencia, string> = {
  ALTA: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  MEDIA: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  BAJA: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  NULA: 'bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-100',
};
const terminos = [
  { patron: /fiebre|temperatura alta/i, nombre: 'Fiebre' },
  { patron: /malestar general/i, nombre: 'Malestar general' },
  { patron: /desde ayer/i, nombre: 'Desde ayer' },
  { patron: /dolor (?:en el pecho|tor[aá]cico)|dolor/i, nombre: 'Dolor' },
  {
    patron: /dificultad para respirar|falta de aire|no puedo respirar/i,
    nombre: 'Dificultad respiratoria',
  },
  { patron: /tos/i, nombre: 'Tos' },
];
const decimal = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
const hora = new Intl.DateTimeFormat('es-PE', { timeStyle: 'medium', hour12: false });

function chipsClinicos(texto: string) {
  return terminos.filter(({ patron }) => patron.test(texto)).map(({ nombre }) => nombre);
}

function Datos({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-600 dark:text-slate-300">{label}</dt>
      <dd className="mt-0.5 break-words font-semibold text-sm">
        {children ?? (
          <span className="inline-block rounded bg-slate-200 px-2 motion-safe:animate-[pulse_2s_ease-in-out_2] dark:bg-slate-800">
            —
          </span>
        )}
      </dd>
    </div>
  );
}

type Props = {
  consulta: Consulta;
  ocupado: boolean;
  voz: boolean;
  avisoVoz: string;
  pausado: boolean;
  onDni: (dni: string) => void;
  onModo: (modo: 'real' | 'demo') => void;
  onIniciar: () => void;
  onIdentificar: () => void;
  onFicha: (edad: number, sexo: string) => void;
  onTexto: (texto: string) => void;
  onDictar: () => void;
  onEjemplo: () => void;
  onConfirmar: () => void;
  onEvaluar: () => void;
  onDerivar: () => void;
  onNuevo: () => void;
  onUci: () => void;
  onPdf: () => void;
  onRetry: () => void;
  onRetirar: () => void;
};

export function HojaTriaje(props: Props) {
  const { consulta, ocupado, pausado } = props;
  const { etapa, paciente, resultado, dictado } = consulta;
  const captura = capturaDeConsulta(consulta);
  const contexto = contextoDeConsulta(consulta);
  const entrevistar = etapa === 'entrevista';
  const mostrarSignos = entrevistar || etapa === 'evaluando' || Boolean(resultado);
  const antropometria = etapa === 'antropometria' || mostrarSignos;
  const avance =
    etapa === 'antropometria' ? Math.min(1, consulta.transcurrido / plazos.antropometria) : 1;
  const peso =
    antropometria && paciente
      ? paciente.peso * (avance >= 1 ? 1 : 0.82 + avance * 0.18)
      : undefined;
  const talla =
    antropometria && paciente
      ? paciente.altura * (avance >= 1 ? 1 : 0.92 + avance * 0.08)
      : undefined;
  const chips = chipsClinicos(consulta.sintomas);
  const edadPendiente =
    etapa === 'identificacion' &&
    paciente &&
    consulta.modo === 'real' &&
    (paciente.edad === undefined || !paciente.sexo);
  const revelarFicha = (desde: number) =>
    etapa !== 'identificacion' || consulta.transcurrido >= desde || Boolean(edadPendiente);

  function completarFicha(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = new FormData(e.currentTarget);
    props.onFicha(Number(campos.get('edad')), String(campos.get('sexo') || ''));
  }

  return (
    <section
      aria-labelledby="hoja"
      id="hoja-triaje"
      tabIndex={-1}
      className="space-y-4 rounded-2xl border border-slate-300 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="hoja" className="text-xl font-bold">
            Hoja de triaje
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300" role="status">
            {nombresEtapas[etapa]}
          </p>
        </div>
        {consulta.turno && (
          <span className="rounded-lg bg-teal-100 px-2 py-1 font-mono text-xs text-teal-950 dark:bg-teal-950 dark:text-teal-100">
            {consulta.turno}
          </span>
        )}
      </div>
      {etapa === 'espera' && (
        <div className="space-y-2">
          <label htmlFor="modo-triaje" className="block text-sm font-semibold">
            Origen del paciente
          </label>
          <select
            id="modo-triaje"
            className={campo}
            value={consulta.modo}
            onChange={(e) => props.onModo(e.target.value === 'demo' ? 'demo' : 'real')}
          >
            <option value="real">Paciente real</option>
            <option value="demo">Demostración</option>
          </select>
          <button type="button" className={principal} onClick={props.onIniciar}>
            Iniciar recepción
          </button>
        </div>
      )}
      {(etapa === 'espera' || etapa === 'identificacion') && (
        <form
          id="identificacion-triaje"
          onSubmit={(e) => {
            e.preventDefault();
            if (etapa === 'identificacion') props.onIdentificar();
          }}
          className="space-y-2"
        >
          <label htmlFor="dni" className="block text-sm font-semibold">
            {consulta.modo === 'demo' ? 'DNI de demostración' : 'DNI del paciente'}
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="dni"
              type="text"
              inputMode="numeric"
              maxLength={8}
              value={consulta.dni}
              onChange={(e) => props.onDni(e.target.value)}
              disabled={ocupado}
              className={campo + ' min-w-24 flex-1'}
              aria-describedby={consulta.modo === 'demo' ? 'dnis-demo' : undefined}
              aria-invalid={Boolean(consulta.errorDni)}
            />
            {etapa === 'identificacion' && (
              <button
                type="submit"
                className={principal}
                disabled={ocupado || consulta.dni.length !== 8 || Boolean(paciente)}
              >
                {ocupado ? 'Escaneando…' : consulta.errorDni ? 'Reintentar DNI' : 'Escanear DNI'}
              </button>
            )}
          </div>
          {consulta.modo === 'demo' && (
            <p id="dnis-demo" className="text-xs text-slate-600 dark:text-slate-300">
              DNI disponibles: 00000001, 00000002 y 00000003.
            </p>
          )}
          {consulta.errorDni && (
            <p
              role="alert"
              className="rounded-lg bg-red-100 p-2 text-sm text-red-900 motion-safe:animate-pulse dark:bg-red-950 dark:text-red-200"
            >
              {consulta.errorDni}
            </p>
          )}
        </form>
      )}
      <dl className="grid grid-cols-2 gap-2 border-y border-slate-200 py-3 dark:border-slate-700">
        <Datos label="DNI">{paciente?.dni}</Datos>
        <Datos label="Paciente">{revelarFicha(300) ? paciente?.nombreCompleto : undefined}</Datos>
        <Datos label="Edad">
          {revelarFicha(560) && paciente?.edad != null ? paciente.edad + ' años' : undefined}
        </Datos>
        <Datos label="Sexo">{revelarFicha(800) ? paciente?.sexo : undefined}</Datos>
      </dl>
      {paciente?.identidadSimulada && (
        <p role="status" className="text-xs font-semibold text-amber-800 dark:text-amber-200">
          Identidad simulada · respuesta de respaldo
        </p>
      )}
      {edadPendiente && (
        <form onSubmit={completarFicha} className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold">
            Edad{' '}
            <input
              required
              name="edad"
              type="number"
              min="0"
              max="120"
              className={campo}
              defaultValue={paciente.edad}
            />
          </label>
          <label className="text-xs font-semibold">
            Sexo{' '}
            <select required name="sexo" className={campo} defaultValue={paciente.sexo ?? ''}>
              <option value="">Seleccionar</option>
              <option>Femenino</option>
              <option>Masculino</option>
              <option>No informado</option>
            </select>
          </label>
          <button type="submit" className={secundario + ' col-span-2'}>
            Confirmar ficha
          </button>
        </form>
      )}
      <dl className="grid grid-cols-2 gap-2 tabular-nums">
        <Datos label="Peso">{peso === undefined ? undefined : decimal.format(peso) + ' kg'}</Datos>
        <Datos label="Talla">
          {talla === undefined ? undefined : decimal.format(talla) + ' cm'}
        </Datos>
      </dl>
      {(entrevistar || etapa === 'evaluando' || resultado) && (
        <div id="entrevista-triaje" tabIndex={-1} className="space-y-2">
          <div className="flex justify-between gap-3">
            <h3 className="font-semibold">¿Qué siente?</h3>
            <p role="status" className="text-xs text-teal-800 dark:text-teal-100">
              {dictado === 'confirmado'
                ? 'Síntomas confirmados'
                : dictado === 'inactivo'
                  ? 'Listo para registrar'
                  : dictado === 'escuchando'
                    ? 'Escuchando…'
                    : 'Transcripción en curso'}
            </p>
          </div>
          <label className="block text-xs font-semibold" htmlFor="sintomas">
            {entrevistar ? 'Transcripción editable' : 'Síntomas registrados'}
          </label>
          <textarea
            id="sintomas"
            className={campo + ' caret-teal-700 dark:caret-teal-300'}
            rows={3}
            maxLength={3000}
            value={consulta.sintomas}
            onChange={(e) => props.onTexto(e.target.value)}
            readOnly={!entrevistar}
            placeholder="Escribe o dicta lo que siente el paciente."
          />
          {(consulta.autoDictado || props.voz) && (
            <div
              aria-hidden="true"
              className="flex h-4 items-center gap-1 text-teal-700 dark:text-teal-300"
            >
              {[4, 8, 13, 7, 11, 5, 10].map((tam, index) => (
                <span
                  key={index}
                  className="w-1 rounded-full bg-current motion-safe:animate-pulse"
                  style={{ height: tam, animationDelay: index * 70 + 'ms' }}
                />
              ))}
            </div>
          )}
          {entrevistar && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secundario}
                disabled={pausado}
                onClick={props.onDictar}
              >
                {props.voz ? 'Detener dictado' : 'Dictar con micrófono'}
              </button>
              {paciente?.sintomasEjemplo && (
                <button type="button" className={secundario} onClick={props.onEjemplo}>
                  Usar síntomas de ejemplo
                </button>
              )}
              <button
                type="button"
                className={principal}
                disabled={props.voz || !consulta.sintomas.trim() || dictado === 'confirmado'}
                onClick={props.onConfirmar}
              >
                Confirmar síntomas
              </button>
            </div>
          )}
          {props.avisoVoz && (
            <p role="status" className="text-xs">
              {props.avisoVoz}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-teal-100 px-2 py-1 text-xs text-teal-950 dark:bg-teal-950 dark:text-teal-100"
              >
                {chip}
                {chip === 'Fiebre' &&
                consulta.estables.temperatura &&
                (paciente?.temperatura ?? 0) >= 37.5
                  ? ' · confirmado por termómetro simulado'
                  : ''}
              </span>
            ))}
          </div>
        </div>
      )}
      <div aria-label="Signos vitales simulados">
        <h3 className="text-sm font-semibold">
          Signos vitales{' '}
          <span className="font-normal text-slate-600 dark:text-slate-300">· simulados</span>
        </h3>
        <dl className="mt-2 grid grid-cols-3 gap-1.5">
          {listaSensores.map((sensor) => {
            const fase = mostrarSignos ? faseSensor(consulta, sensor) : 'sin_sensor';
            const valor = mostrarSignos ? valorSensor(consulta, sensor) : undefined;
            return (
              <div
                key={sensor}
                className={
                  fase === 'estable'
                    ? 'rounded-lg bg-teal-100 p-2 text-teal-950 transition-colors dark:bg-teal-950 dark:text-teal-100'
                    : 'rounded-lg bg-slate-100 p-2 dark:bg-slate-800'
                }
              >
                <dt className="text-xs font-semibold">{sensores[sensor].etiqueta}</dt>
                <dd className="pt-0.5 text-sm font-bold tabular-nums">
                  <span aria-hidden="true">
                    {valor === undefined ? '—' : decimal.format(valor)}
                  </span>{' '}
                  {sensores[sensor].unidad}
                </dd>
                <dd aria-live="polite" className="text-[11px] leading-tight">
                  {fases[fase]}{' '}
                  {fase === 'estable' && (
                    <>
                      <span className="sr-only">{valor}</span>
                      <time className="block opacity-80" dateTime={consulta.estables[sensor]}>
                        {hora.format(new Date(consulta.estables[sensor]!))}
                      </time>
                    </>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
      {entrevistar && (
        <div className="space-y-2">
          <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
            {dictado === 'confirmado' && !captura
              ? 'Esperando mediciones…'
              : captura && dictado !== 'confirmado'
                ? 'Esperando que el paciente termine de contar sus síntomas…'
                : entrevistaCompleta(consulta)
                  ? 'Entrevista y mediciones listas.'
                  : 'Registra y confirma los síntomas durante la medición.'}
          </p>
          {consulta.errorEvaluacion && (
            <p role="alert" className="text-sm text-red-800 dark:text-red-200">
              {consulta.errorEvaluacion}
            </p>
          )}
          <button
            type="button"
            onClick={props.onEvaluar}
            disabled={ocupado || !entrevistaCompleta(consulta)}
            className={principal}
          >
            {consulta.errorEvaluacion ? 'Reintentar evaluación' : 'Evaluar'}
          </button>
        </div>
      )}
      {etapa === 'evaluando' && (
        <div role="status" className="rounded-lg bg-teal-50 p-3 dark:bg-teal-950">
          <p className="text-sm font-semibold">Analizando síntomas y signos vitales…</p>
          <div className="mt-2 h-2 w-3/4 rounded bg-teal-300 motion-safe:animate-pulse dark:bg-teal-700" />
        </div>
      )}
      {etapa !== 'evaluando' && resultado && contexto && (
        <div
          id="resultado-triaje"
          tabIndex={-1}
          className="space-y-3 rounded-xl border border-slate-300 p-3 dark:border-slate-700"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">Resultado del triaje</h3>
            <span
              className={'rounded-md px-2 py-1 text-xs font-bold ' + urgencias[resultado.urgencia]}
            >
              {resultado.urgencia}
            </span>
          </div>
          {resultado.origen === 'ejemplo' && (
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
              Resultado de demostración
            </p>
          )}
          <ResumenTriaje triaje={contexto} />
          <p className="text-sm">
            <strong>Motivo de clasificación:</strong>{' '}
            {resultado.motivo ||
              (resultado.origen === 'ejemplo'
                ? 'Clasificación predefinida para los síntomas y mediciones de este caso ficticio.'
                : 'La respuesta no informó un motivo adicional.')}
          </p>
          <MedicionesTriaje mediciones={captura} horizontal />
          <p
            className={'rounded-lg p-2 text-sm font-semibold ' + urgencias[resultado.urgencia]}
            role="status"
          >
            Destino: {destinos[resultado.urgencia]}
          </p>
          {consulta.guardadoPendiente && (
            <div className="space-y-1">
              <p role="alert" className="text-sm">
                {consulta.errorEvaluacion || 'El resultado está listo. Falta guardar el registro.'}
              </p>
              <button
                type="button"
                disabled={ocupado}
                className={secundario}
                onClick={props.onRetry}
              >
                Reintentar guardado
              </button>
            </div>
          )}
          {resultado.urgencia === 'NULA' && consulta.edicion && (
            <div>
              <p className="text-sm">
                La reevaluación de urgencia nula no se guarda. Puedes retirar la evaluación
                anterior.
              </p>
              <button
                type="button"
                className={secundario}
                disabled={ocupado}
                onClick={props.onRetirar}
              >
                Eliminar registro anterior
              </button>
            </div>
          )}
          {!consulta.guardadoPendiente && (
            <div className="flex flex-wrap gap-2">
              {etapa === 'resultado' && (
                <button
                  type="button"
                  className={principal}
                  onClick={props.onDerivar}
                  disabled={consulta.transcurrido < plazos.resultado}
                >
                  Iniciar derivación
                </button>
              )}
              {etapa === 'derivacion' && (
                <span role="status" className="text-sm">
                  Acompañando al paciente a {destinos[resultado.urgencia]}…
                </span>
              )}
              {etapa === 'fin' && resultado.urgencia === 'ALTA' && (
                <button type="button" onClick={props.onUci} className={principal}>
                  Continuar en la UCI
                </button>
              )}
              {etapa === 'fin' && resultado.urgencia === 'MEDIA' && (
                <>
                  <button
                    type="button"
                    onClick={() => document.getElementById('destino-observacion')?.focus()}
                    className={principal}
                  >
                    Ir a observación
                  </button>
                  <button type="button" onClick={props.onUci} className={secundario}>
                    Seguimiento en UCI (Cama 5)
                  </button>
                </>
              )}
              {etapa === 'fin' && ['BAJA', 'NULA'].includes(resultado.urgencia) && (
                <button type="button" onClick={props.onNuevo} className={principal}>
                  Nueva consulta
                </button>
              )}
              {etapa === 'fin' && resultado.urgencia === 'BAJA' && (
                <Link to="/dashboard" className={secundario}>
                  Ver historial
                </Link>
              )}
              {resultado.urgencia !== 'NULA' && (
                <button type="button" onClick={props.onPdf} className={secundario}>
                  Descargar informe
                </button>
              )}
            </div>
          )}
          {etapa === 'fin' && resultado.urgencia === 'MEDIA' && (
            <p
              id="destino-observacion"
              tabIndex={-1}
              className="rounded bg-amber-100 p-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
            >
              Paciente recibido en Observación.
            </p>
          )}
          {resultado.urgencia === 'NULA' && consulta.errorEvaluacion && (
            <p role="alert" className="text-sm">
              {consulta.errorEvaluacion}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
