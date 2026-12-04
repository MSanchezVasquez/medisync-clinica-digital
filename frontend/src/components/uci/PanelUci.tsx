import type { ReactNode } from 'react';
import type { CamaUci, IngresoUci, MedicionUci, SalaUci, SignosUci } from '../../services/uciApi';
import {
  bandaVisual,
  cifra,
  constantes,
  estadosSenal,
  formatoFecha,
  formatoHora,
  origenMedicion,
} from '../../services/presentacionUci';

export function UrgenciaUci({ urgencia }: { urgencia: string }) {
  return (
    <span className="uci-urgencia" data-urgencia={urgencia}>
      {urgencia}
    </span>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="uci-dato">
      <dt>{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function PacienteUciPanel({ ingreso }: { ingreso: IngresoUci }) {
  const p = ingreso.triaje;
  return (
    <>
      <div className="uci-ficha-titulo">
        <h2>{p.nombreCompleto || 'Paciente'}</h2>
        <UrgenciaUci urgencia={p.urgencia} />
      </div>
      <dl className="uci-ficha">
        <Dato etiqueta="DNI">{p.dni || '—'}</Dato>
        <Dato etiqueta="Edad">{p.edad === null ? '—' : cifra(p.edad) + ' años'}</Dato>
        {p.sexo && <Dato etiqueta="Sexo">{p.sexo}</Dato>}
        <Dato etiqueta="Peso">{p.peso === null ? '—' : cifra(p.peso) + ' kg'}</Dato>
        <Dato etiqueta="Talla">{p.altura === null ? '—' : cifra(p.altura) + ' cm'}</Dato>
        <Dato etiqueta="Ingreso">{formatoFecha(ingreso.ingresadoEn)}</Dato>
        <Dato etiqueta="Aceptado por">{ingreso.aceptadoPor?.nombre ?? '—'}</Dato>
        <Dato etiqueta="Especialidad">{p.especialidad}</Dato>
      </dl>
      <section className="uci-nota">
        <h3>Recomendación del triaje</h3>
        <p>{p.recomendacion || '—'}</p>
      </section>
    </>
  );
}

export function AltaUciPanel({ ingreso, lectura }: { ingreso: IngresoUci; lectura: MedicionUci }) {
  return (
    <section className="uci-nota" aria-label="Resumen de alta">
      <div className="uci-ficha-titulo">
        <h2>Alta simulada</h2>
        {lectura.detalle?.cama && (
          <span className="uci-conteo">Cama {lectura.detalle.cama} liberada</span>
        )}
      </div>
      <p>
        {ingreso.triaje.nombreCompleto || 'Paciente'} · {formatoFecha(ingreso.egresadoEn)}
      </p>
      <h3>Signos al alta</h3>
      <dl className="uci-signos">
        {constantes.map(({ clave, nombre, unidad }) => (
          <Dato key={clave} etiqueta={nombre}>
            <strong>{cifra(lectura[clave])}</strong> <small>{unidad}</small>
          </Dato>
        ))}
      </dl>
      <p>Sin síntomas actuales en la simulación.</p>
    </section>
  );
}

export function SintomasUci({ ingreso }: { ingreso: IngresoUci }) {
  const { sintomas, fecha } = ingreso.triaje;
  const chips = [
    ...new Set(
      sintomas
        .split(/[,;\n]+/)
        .map((parte) => parte.trim())
        .filter(Boolean)
    ),
  ];
  return (
    <section className="uci-nota">
      <h2>Síntomas registrados</h2>
      <time dateTime={fecha}>{formatoFecha(fecha)}</time>
      <p className="whitespace-pre-wrap">{sintomas || 'Sin síntomas registrados.'}</p>
      {chips.length > 0 && (
        <ul aria-label="Síntomas" className="uci-chips">
          {chips.map((chip) => (
            <li key={chip}>{chip}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Tendencia({
  historial,
  clave,
  nombre,
}: {
  historial: MedicionUci[];
  clave: keyof SignosUci;
  nombre: string;
}) {
  const cifras = historial
    .slice(0, 8)
    .reverse()
    .map((medicion) => medicion[clave]);
  if (cifras.length < 2) return null;
  const min = Math.min(...cifras);
  const rango = Math.max(...cifras) - min || 1;
  const puntos = cifras
    .map(
      (valor, i) => 3 + (i * 94) / (cifras.length - 1) + ',' + (24 - (19 * (valor - min)) / rango)
    )
    .join(' ');
  return (
    <svg
      viewBox="0 0 100 28"
      className="uci-tendencia"
      role="img"
      aria-label={'Tendencia de ' + nombre}
    >
      <polyline
        points={puntos}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SignosUciPanel({
  cama,
  historial,
  errorLecturas,
  resultado,
}: {
  cama: CamaUci;
  historial: MedicionUci[];
  errorLecturas: string;
  resultado?: MedicionUci;
}) {
  const inicial = historial.find((m) => m.inicial);
  const ultima = historial[0] ?? cama.ingreso?.mediciones[0];
  const vivo =
    cama.lectura && (!ultima || cama.lectura.timestamp > ultima.tomadaEn) ? cama.lectura : null;
  const actual = resultado ?? vivo ?? ultima;
  return (
    <>
      <div className="uci-ficha-titulo">
        <h2>Signos vitales</h2>
        <span className="uci-senal" data-senal={cama.senal}>
          {estadosSenal[cama.senal]}
        </span>
      </div>
      {actual ? (
        <p className="uci-secundario">
          {formatoHora(resultado?.tomadaEn ?? vivo?.timestamp ?? ultima?.tomadaEn)} ·{' '}
          {origenMedicion[actual.origen]}
        </p>
      ) : (
        <p className="uci-secundario">Aún no hay una medición disponible.</p>
      )}
      <dl className="uci-signos">
        {constantes.map(({ clave, nombre, unidad }) => {
          const valor = actual?.[clave];
          const delta =
            valor !== undefined && inicial
              ? Math.round((valor - inicial[clave]) * 10) / 10
              : undefined;
          const banda = bandaVisual(clave, valor);
          return (
            <div key={clave} className="uci-dato">
              <dt>{nombre}</dt>
              <dd>
                <strong>{cifra(valor)}</strong> <small>{unidad}</small>
              </dd>
              {delta !== undefined && (
                <dd className="uci-secundario" title="Diferencia respecto al ingreso">
                  {delta > 0 ? '↑ ' : delta < 0 ? '↓ ' : '= '}
                  {cifra(Math.abs(delta))} al ingreso
                </dd>
              )}
              {banda && (
                <dd className="uci-banda" data-banda={banda}>
                  {banda}
                </dd>
              )}
              <Tendencia historial={historial} clave={clave} nombre={nombre} />
            </div>
          );
        })}
      </dl>
      <h3 className="uci-subtitulo">Historial de mediciones</h3>
      {errorLecturas && (
        <p role="status" className="uci-secundario">
          {errorLecturas}
        </p>
      )}
      {historial.length > 0 && (
        <div className="uci-tabla-wrap">
          <table className="uci-tabla">
            <thead>
              <tr>
                <th>Hora</th>
                <th>Pulso</th>
                <th>Temp.</th>
                <th>SpO₂</th>
                <th>Fuente</th>
              </tr>
            </thead>
            <tbody>
              {historial.map((m) => (
                <tr key={m.id}>
                  <td>
                    <time dateTime={m.tomadaEn} title={formatoFecha(m.tomadaEn)}>
                      {formatoHora(m.tomadaEn)}
                    </time>
                    {m.inicial && <small>Ingreso</small>}
                  </td>
                  <td>{cifra(m.pulso)}</td>
                  <td>{cifra(m.temperatura)}</td>
                  <td>{cifra(m.spo2)}</td>
                  <td>
                    {origenMedicion[m.origen]}
                    {m.tomadaPor?.nombre && <small>{m.tomadaPor.nombre}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function ColaUci({
  sala,
  destacado,
  puedeConfirmarIngreso,
  ocupado,
  seleccionar,
}: {
  sala: SalaUci;
  destacado: string | null;
  puedeConfirmarIngreso: boolean;
  ocupado: boolean;
  seleccionar: (i: IngresoUci) => void;
}) {
  const libres = sala.camas.filter((cama) => !cama.ingreso).length;
  const llena = libres === 0;
  const hayPendientes = sala.cola.length > 0;
  return (
    <>
      <div className="uci-ficha-titulo">
        <h2>Cola de ingreso</h2>
        <span className="uci-conteo">{sala.cola.length}</span>
      </div>
      {llena && (
        <p className="uci-aviso" role="status">
          Sala llena · {hayPendientes ? 'Esperando cama' : 'Sin camas disponibles'}
        </p>
      )}
      {!llena && hayPendientes && (
        <p className="uci-secundario" role="status">
          {libres} {libres === 1 ? 'cama libre' : 'camas libres'} · Pendiente de confirmación de
          ingreso
        </p>
      )}
      {!hayPendientes && <p className="uci-secundario">No hay ingresos pendientes.</p>}
      <ul className="uci-cola">
        {sala.cola.map((ingreso) => (
          <li key={ingreso.id} data-destacado={ingreso.triajeId === destacado}>
            <div className="uci-ficha-titulo">
              <strong>{ingreso.triaje.nombreCompleto || 'Paciente'}</strong>
              <UrgenciaUci urgencia={ingreso.triaje.urgencia} />
            </div>
            <p className="uci-secundario">
              {formatoFecha(ingreso.creadoEn)} ·{' '}
              {ingreso.origen === 'TRIAJE_ALTA'
                ? 'Triaje de urgencia alta'
                : 'Propuesto por el equipo'}
            </p>
            {llena ? (
              <span className="uci-espera">Esperando cama</span>
            ) : (
              puedeConfirmarIngreso && (
                <button
                  className="uci-boton uci-primario"
                  type="button"
                  disabled={ocupado}
                  onClick={() => seleccionar(ingreso)}
                >
                  Confirmar ingreso
                </button>
              )
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
