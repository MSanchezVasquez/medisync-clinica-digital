import type { MedicionesIngreso } from '../services/flujoTriajeUci';

const decimal = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
const hora = new Intl.DateTimeFormat('es-PE', { timeStyle: 'medium', hour12: false });

export function MedicionesTriaje({
  mediciones,
  horizontal = false,
}: {
  mediciones?: MedicionesIngreso | null;
  horizontal?: boolean;
}) {
  const campos = [
    { nombre: 'Peso', valor: mediciones?.peso, unidad: 'kg' },
    { nombre: 'Talla', valor: mediciones?.altura, unidad: 'cm' },
    {
      nombre: 'Pulso',
      valor: mediciones?.monitor.frecuenciaCardiaca,
      unidad: 'bpm',
      estableEn: mediciones?.monitor.estables?.frecuenciaCardiaca,
    },
    {
      nombre: 'Temperatura',
      valor: mediciones?.monitor.temperatura,
      unidad: '°C',
      estableEn: mediciones?.monitor.estables?.temperatura,
    },
    {
      nombre: 'SpO₂',
      valor: mediciones?.monitor.spo2,
      unidad: '%',
      estableEn: mediciones?.monitor.estables?.spo2,
    },
  ];

  return (
    <dl className={`grid grid-cols-2 gap-x-4 gap-y-3 ${horizontal ? 'sm:grid-cols-5' : ''}`}>
      {campos.map(({ nombre, valor, unidad, estableEn }) => (
        <div key={nombre}>
          <dt className="text-xs opacity-80">{nombre}</dt>
          <dd className="mt-0.5 text-base font-semibold tabular-nums">
            {valor === undefined ? '—' : decimal.format(valor)}{' '}
            <span className="text-xs font-normal">{unidad}</span>
            {estableEn && Number.isFinite(Date.parse(estableEn)) && (
              <time
                dateTime={estableEn}
                aria-label={'Hora de captura de ' + nombre}
                className="block text-xs font-normal opacity-80"
              >
                {hora.format(new Date(estableEn))}
              </time>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
