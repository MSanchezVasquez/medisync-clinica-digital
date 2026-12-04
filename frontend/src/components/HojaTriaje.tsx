import { useState, type Dispatch, type FormEvent, type ReactNode } from 'react';
import {
  dimensionesValidas,
  entrevistaCompleta,
  faseSensor,
  fichaValida,
  listaSensores,
  lecturaValida,
  nombresEtapas,
  plazos,
  sensores,
  type Accion,
  type Consulta,
  type Urgencia,
} from '../services/triajeEstado';
import { MedicionesTriaje } from './MedicionesTriaje';
import { capturaDeConsulta } from '../services/triajeEstado';

const principal =
  'rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500';
const alterno =
  'rounded-lg border border-slate-400 px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-teal-500 disabled:opacity-50';
const input =
  'w-full rounded-lg border border-slate-400 bg-white px-2.5 py-1.5 text-sm text-slate-950 dark:bg-slate-950 dark:text-slate-50 focus-visible:outline-2 focus-visible:outline-teal-500';
const estados = {
  sin_sensor: 'Esperando',
  colocando: 'Colocando sensor…',
  midiendo: 'Midiendo…',
  estable: 'Estable',
};
const destinos: Record<Urgencia, string> = {
  ALTA: 'Emergencia / UCI · Cama 5',
  MEDIA: 'Observación',
  BAJA: 'Consulta general',
  NULA: 'Alta con orientación',
};
const clases: Record<Urgencia, string> = {
  ALTA: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100',
  MEDIA: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100',
  BAJA: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100',
  NULA: 'bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-100',
};
const terminos = [
  ['Fiebre', /\bfiebre\b/i],
  ['Tos', /\btos\b/i],
  ['Dolor', /\bdolor\b/i],
  ['Malestar general', /malestar general/i],
  ['Falta de aire', /falta de aire|dificultad para respirar/i],
  ['Desde ayer', /desde ayer/i],
] as const;
const decimal = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });

function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm font-semibold">
      {etiqueta}
      {children}
    </label>
  );
}
function Boton({
  children,
  onClick,
  disabled,
  secundario,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  secundario?: boolean;
}) {
  return (
    <button
      type="button"
      className={secundario ? alterno : principal}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
const numero = (input: HTMLInputElement) =>
  Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : undefined;

type Props = {
  consulta: Consulta;
  dispatch: Dispatch<Accion>;
  ocupado: boolean;
  voz: boolean;
  avisoVoz: string;
  onDictar: () => void;
  onBuscar: () => void;
  onDni: (dni: string) => void;
  onRecibir: () => void;
  onSiguiente: () => void;
  onEvaluar: () => void;
  onDerivar: () => void;
  onNuevo: () => void;
  onUci: () => void;
  onPdf: () => void;
  onRetirar: () => void;
  onAtras?: () => void;
  onRepetir?: () => void;
};
export function HojaTriaje({ consulta, dispatch, ocupado, voz, avisoVoz, ...acciones }: Props) {
  const { etapa, paciente, resultado, turno, lecturas, errorEvaluacion } = consulta;
  const [hoja, setHoja] = useState(false);
  const urgencia = resultado?.urgencia;
  const items = [
    paciente.nombreCompleto || undefined,
    paciente.edad != null ? paciente.edad + ' años' : undefined,
    consulta.medir && paciente.peso && paciente.altura
      ? decimal.format(paciente.peso) + ' kg · ' + paciente.altura + ' cm'
      : undefined,
    ...listaSensores.map(
      (sensor) =>
        lecturas[sensor] && decimal.format(lecturas[sensor]!.valor) + ' ' + sensores[sensor].unidad
    ),
  ].filter(Boolean);

  let contenido: ReactNode;
  let pie: ReactNode;
  if (etapa === 'espera' || etapa === 'llegada') {
    contenido = (
      <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
        {etapa === 'espera'
          ? 'Recibe al paciente para iniciar la consulta.'
          : 'El paciente se dirige a admisión.'}
      </p>
    );
    pie =
      etapa === 'espera' ? (
        <Boton onClick={acciones.onRecibir}>Recibir paciente</Boton>
      ) : (
        <Boton onClick={acciones.onSiguiente}>Siguiente</Boton>
      );
  } else if (etapa === 'identificacion') {
    contenido = (
      <div className="grid gap-2.5">
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <Campo etiqueta="DNI">
            <input
              className={input}
              inputMode="numeric"
              maxLength={8}
              value={consulta.dni}
              onChange={(e) => acciones.onDni(e.target.value)}
              autoComplete="off"
              disabled={ocupado}
            />
          </Campo>
          <Boton
            onClick={acciones.onBuscar}
            disabled={ocupado || !/^\d{8}$/.test(consulta.dni)}
            secundario
          >
            {ocupado ? 'Consultando…' : 'Consultar DNI'}
          </Boton>
        </div>
        {consulta.errorDni && (
          <p role="status" className="text-xs text-amber-800 dark:text-amber-200">
            {consulta.errorDni}
          </p>
        )}
        <Campo etiqueta="Nombre completo">
          <input
            className={input}
            value={paciente.nombreCompleto}
            maxLength={150}
            onChange={(e) => dispatch({ tipo: 'ficha', ficha: { nombreCompleto: e.target.value } })}
            disabled={ocupado}
          />
        </Campo>
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Edad (años)">
            <input
              className={input}
              type="number"
              min={0}
              max={130}
              value={paciente.edad ?? ''}
              onChange={(e) =>
                dispatch({ tipo: 'ficha', ficha: { edad: numero(e.currentTarget) } })
              }
            />
          </Campo>
          <Campo etiqueta="Sexo (opcional)">
            <select
              className={input}
              value={paciente.sexo ?? ''}
              onChange={(e) => dispatch({ tipo: 'ficha', ficha: { sexo: e.target.value } })}
            >
              <option value="">Sin indicar</option>
              <option>Femenino</option>
              <option>Masculino</option>
            </select>
          </Campo>
        </div>
      </div>
    );
    pie = (
      <Boton onClick={acciones.onSiguiente} disabled={ocupado || !fichaValida(consulta)}>
        Siguiente
      </Boton>
    );
  } else if (etapa === 'antropometria') {
    const listo = consulta.medir && consulta.transcurrido >= plazos.antropometria;
    const avance = Math.min(1, consulta.transcurrido / plazos.antropometria);
    contenido = (
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Peso (kg)">
            <input
              className={input}
              type="number"
              min={0.3}
              max={500}
              step={0.1}
              value={paciente.peso ?? ''}
              onChange={(e) =>
                dispatch({ tipo: 'ficha', ficha: { peso: numero(e.currentTarget) } })
              }
            />
          </Campo>
          <Campo etiqueta="Talla (cm)">
            <input
              className={input}
              type="number"
              min={20}
              max={280}
              step={0.1}
              value={paciente.altura ?? ''}
              onChange={(e) =>
                dispatch({ tipo: 'ficha', ficha: { altura: numero(e.currentTarget) } })
              }
            />
          </Campo>
        </div>
        {consulta.medir && (
          <div className="rounded-lg bg-teal-50 p-3 text-sm text-teal-950 dark:bg-teal-950 dark:text-teal-100">
            <p role="status">{listo ? 'Peso y talla registrados' : 'Registrando peso y talla…'}</p>
            <p className="mt-1 font-semibold tabular-nums">
              {decimal.format(paciente.peso! * (0.8 + 0.2 * avance))} kg ·{' '}
              {decimal.format(paciente.altura! * (0.9 + 0.1 * avance))} cm
            </p>
          </div>
        )}
      </div>
    );
    pie = consulta.medir ? (
      <Boton onClick={acciones.onSiguiente} disabled={!listo}>
        Siguiente
      </Boton>
    ) : (
      <Boton onClick={() => dispatch({ tipo: 'medir' })} disabled={!dimensionesValidas(paciente)}>
        Confirmar peso y talla
      </Boton>
    );
  } else if (etapa === 'entrevista') {
    contenido = (
      <Entrevista
        consulta={consulta}
        dispatch={dispatch}
        voz={voz}
        avisoVoz={avisoVoz}
        onDictar={acciones.onDictar}
      />
    );
    pie = (
      <Boton
        onClick={acciones.onEvaluar}
        disabled={ocupado || voz || !entrevistaCompleta(consulta)}
      >
        Evaluar
      </Boton>
    );
  } else if (etapa === 'evaluando') {
    contenido = (
      <div className="space-y-3">
        <p
          role={errorEvaluacion ? 'alert' : 'status'}
          className={errorEvaluacion ? 'text-sm text-red-700 dark:text-red-200' : 'text-sm'}
        >
          {errorEvaluacion || 'Analizando síntomas y mediciones…'}
        </p>
        {!errorEvaluacion && (
          <div className="h-2 rounded-full bg-teal-200 motion-safe:animate-pulse dark:bg-teal-800" />
        )}
      </div>
    );
    pie = errorEvaluacion && (
      <Boton onClick={acciones.onEvaluar} disabled={ocupado}>
        Reintentar
      </Boton>
    );
  } else if (etapa === 'resultado' && resultado && urgencia) {
    contenido = (
      <div className="grid gap-3">
        <p className={'w-fit rounded-lg px-3 py-1 text-sm font-bold ' + clases[urgencia]}>
          {urgencia}
        </p>
        <dl className="grid gap-2 text-sm">
          <div>
            <dt className="font-semibold">Especialidad</dt>
            <dd>{resultado.especialidad}</dd>
          </div>
          <div>
            <dt className="font-semibold">Recomendación</dt>
            <dd>{resultado.recomendacion}</dd>
          </div>
          {resultado.motivo && (
            <div>
              <dt className="font-semibold">Motivo</dt>
              <dd>{resultado.motivo}</dd>
            </div>
          )}
        </dl>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Revisa la evaluación antes de derivar.
        </p>
        {urgencia === 'NULA' && consulta.idGuardado && (
          <div className="space-y-2">
            <p className="text-sm">La evaluación anterior sigue en el historial.</p>
            <Boton onClick={acciones.onRetirar} secundario disabled={ocupado}>
              Eliminar registro anterior
            </Boton>
          </div>
        )}
        {errorEvaluacion && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-200">
            {errorEvaluacion}
          </p>
        )}
      </div>
    );
    pie = (
      <Boton onClick={acciones.onDerivar} disabled={ocupado}>
        {ocupado ? 'Guardando…' : 'Derivar'}
      </Boton>
    );
  } else if (urgencia) {
    contenido = (
      <div className="grid gap-2">
        <p role="status" className={'rounded-lg px-3 py-2 font-semibold ' + clases[urgencia]}>
          {destinos[urgencia]}
        </p>
        <p className="text-sm">
          {etapa === 'fin' ? 'Derivación completada.' : 'El paciente se dirige a su destino.'}
        </p>
        {etapa === 'fin' && urgencia === 'MEDIA' && (
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">Ir a observación</summary>
            <p className="mt-1">Paciente recibido en Observación.</p>
          </details>
        )}
        {etapa === 'fin' && urgencia !== 'NULA' && (
          <div>
            <Boton onClick={acciones.onPdf} secundario>
              Descargar informe
            </Boton>
          </div>
        )}
      </div>
    );
    pie =
      etapa === 'fin' &&
      (urgencia === 'ALTA' ? (
        <Boton onClick={acciones.onUci}>Continuar en la UCI</Boton>
      ) : urgencia === 'MEDIA' ? (
        <Boton onClick={acciones.onUci}>Seguimiento en UCI</Boton>
      ) : (
        <Boton onClick={acciones.onNuevo}>Nueva consulta</Boton>
      ));
  }

  return (
    <section
      aria-labelledby="etapa-triaje"
      className="tarjeta-triaje relative flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
    >
      <header className="flex-none border-b border-slate-200 px-4 py-2 dark:border-slate-700">
        <div className="flex items-center justify-between gap-2">
          <h2 id="etapa-triaje" className="text-lg font-bold" aria-live="polite">
            {nombresEtapas[etapa]}
          </h2>
          {turno && (
            <span
              className="turno-triaje rounded bg-teal-100 px-2 py-0.5 text-xs font-bold text-teal-900 dark:bg-teal-950 dark:text-teal-100"
              key={turno}
            >
              {turno}
            </span>
          )}
        </div>
        {items.length > 0 && (
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <ul
              aria-label="Resumen de mediciones"
              className="flex min-w-0 flex-1 gap-1 overflow-x-auto"
            >
              {items.map((item, i) => (
                <li
                  key={i}
                  className="whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-[11px] dark:bg-slate-800"
                >
                  {item}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="shrink-0 text-xs font-semibold text-teal-800 dark:text-teal-100"
              onClick={() => setHoja(true)}
            >
              Ver hoja completa
            </button>
          </div>
        )}
      </header>
      <div
        key={etapa === 'fin' ? 'derivacion' : etapa}
        className="contenido-triaje min-h-0 flex-1 overflow-y-auto px-4 py-3"
      >
        {contenido}
        {acciones.onRepetir && (
          <button
            type="button"
            className="mt-3 text-xs font-semibold text-teal-800 underline-offset-2 hover:underline dark:text-teal-200"
            onClick={acciones.onRepetir}
          >
            Borrar y repetir esta etapa
          </button>
        )}
      </div>
      <footer className="flex flex-none flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex gap-2">
          {acciones.onAtras && (
            <Boton onClick={acciones.onAtras} secundario>
              Atrás
            </Boton>
          )}
          {(etapa === 'espera' || etapa === 'llegada') && (
            <Boton onClick={acciones.onNuevo} secundario>
              Cancelar consulta
            </Boton>
          )}
        </div>
        <div>{pie}</div>
      </footer>
      {hoja && <CajonHoja consulta={consulta} cerrar={() => setHoja(false)} />}
    </section>
  );
}

function Entrevista({
  consulta,
  dispatch,
  voz,
  avisoVoz,
  onDictar,
}: Pick<Props, 'consulta' | 'dispatch' | 'voz' | 'avisoVoz' | 'onDictar'>) {
  function completar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const lecturas: Consulta['lecturas'] = {};
    for (const sensor of listaSensores) {
      const texto = datos.get(sensor);
      const valor = typeof texto === 'string' && texto.trim() !== '' ? Number(texto) : NaN;
      if (lecturaValida(sensor, valor))
        lecturas[sensor] = { valor, fecha: new Date().toISOString(), fuente: 'manual' };
    }
    dispatch({ tipo: 'lecturas', lecturas });
  }
  return (
    <div className="grid gap-2.5">
      <Campo etiqueta="Transcripción de síntomas">
        <textarea
          className={input + ' h-20 resize-none overflow-y-auto'}
          maxLength={3000}
          value={consulta.sintomas}
          onChange={(e) => dispatch({ tipo: 'texto', texto: e.target.value })}
        />
      </Campo>
      <div className="flex flex-wrap items-center gap-2">
        <Boton secundario onClick={onDictar}>
          {voz ? 'Detener dictado' : 'Dictar con micrófono'}
        </Boton>
        <Boton
          secundario
          onClick={() => dispatch({ tipo: 'confirmar' })}
          disabled={voz || !consulta.sintomas.trim() || consulta.dictado === 'confirmado'}
        >
          {consulta.dictado === 'confirmado' ? 'Síntomas confirmados' : 'Confirmar síntomas'}
        </Boton>
      </div>
      {avisoVoz && (
        <p role="status" className="text-xs text-slate-600 dark:text-slate-300">
          {avisoVoz}
        </p>
      )}
      <ul className="flex flex-wrap gap-1">
        {terminos
          .filter(([, patron]) => patron.test(consulta.sintomas))
          .map(([nombre]) => (
            <li
              key={nombre}
              className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-950 dark:bg-teal-950 dark:text-teal-100"
            >
              {nombre}
            </li>
          ))}
      </ul>
      <dl className="grid grid-cols-3 gap-1.5">
        {listaSensores.map((sensor) => {
          const lectura = consulta.lecturas[sensor];
          return (
            <div key={sensor} className="min-w-0 rounded-lg bg-slate-100 p-2 dark:bg-slate-800">
              <dt className="text-xs font-semibold">{sensores[sensor].etiqueta}</dt>
              <dd aria-live="polite" className="text-sm font-bold tabular-nums">
                {lectura ? decimal.format(lectura.valor) : '—'} {sensores[sensor].unidad}
              </dd>
              <dd className="text-[11px]">
                {lectura
                  ? (lectura.fuente === 'sensor' ? 'Sensor' : 'Manual') + ' · Estable'
                  : estados[faseSensor(consulta, sensor)]}
              </dd>
            </div>
          );
        })}
      </dl>
      {(consulta.transcurrido >= plazos.entrevista ||
        listaSensores.some((sensor) => consulta.lecturas[sensor]?.fuente === 'manual')) && (
        <details className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
          <summary className="cursor-pointer text-sm font-semibold">
            Ingresar signos manualmente
          </summary>
          <form onSubmit={completar} className="mt-2 grid grid-cols-3 gap-2">
            {listaSensores.map((sensor) => (
              <Campo key={sensor} etiqueta={sensores[sensor].etiqueta}>
                <input
                  className={input}
                  name={sensor}
                  type="number"
                  min={sensores[sensor].min}
                  max={sensores[sensor].max}
                  step={sensor === 'temperatura' ? 0.1 : 1}
                  defaultValue={consulta.lecturas[sensor]?.valor}
                  required
                />
              </Campo>
            ))}
            <button type="submit" className={alterno + ' col-span-full'}>
              Confirmar signos
            </button>
          </form>
        </details>
      )}
    </div>
  );
}

function CajonHoja({ consulta, cerrar }: { consulta: Consulta; cerrar: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hoja de triaje completa"
      className="absolute inset-0 z-20 flex flex-col bg-white dark:bg-slate-900"
      onKeyDown={(e) => {
        if (e.key === 'Escape') cerrar();
      }}
    >
      <div className="flex flex-none items-center justify-between border-b border-slate-200 p-3 dark:border-slate-700">
        <h3 className="font-bold">Hoja de triaje</h3>
        <button autoFocus type="button" className={alterno} onClick={cerrar}>
          Cerrar
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-sm">
        <dl className="grid grid-cols-2 gap-2">
          <div>
            <dt className="font-semibold">Nombre</dt>
            <dd>{consulta.paciente.nombreCompleto || '—'}</dd>
          </div>
          <div>
            <dt className="font-semibold">DNI</dt>
            <dd>{consulta.dni || '—'}</dd>
          </div>
          <div>
            <dt className="font-semibold">Edad</dt>
            <dd>{consulta.paciente.edad ?? '—'}</dd>
          </div>
          <div>
            <dt className="font-semibold">Sexo</dt>
            <dd>{consulta.paciente.sexo || '—'}</dd>
          </div>
        </dl>
        <MedicionesTriaje mediciones={capturaDeConsulta(consulta)} />
        <p className="whitespace-pre-wrap">{consulta.sintomas}</p>
      </div>
    </div>
  );
}
