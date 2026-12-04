import { etapas, nombresEtapas, type Etapa } from '../services/triajeEstado';

type Paso = (typeof etapas)[number];
type Props = {
  etapa: Etapa;
  pausado: boolean;
  velocidad: 1 | 2;
  camaraLibre: boolean;
  sonido: boolean;
  omisible: boolean;
  onPausa: () => void;
  onVelocidad: () => void;
  onOmitir: () => void;
  onCamara: () => void;
  onSonido: () => void;
  onReiniciar: () => void;
  onEtapa?: (etapa: Paso) => void;
};
const icono =
  'control-escena grid size-8 place-items-center rounded-md bg-slate-950/90 text-sm font-bold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50';

function Icono({
  texto,
  simbolo,
  onClick,
  disabled,
  pressed,
}: {
  texto: string;
  simbolo: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className={icono}
      aria-label={texto}
      aria-pressed={pressed}
      data-tooltip={texto}
      disabled={disabled}
      onClick={onClick}
    >
      <span aria-hidden="true">{simbolo}</span>
    </button>
  );
}

export function ControlesTriaje(props: Props) {
  const etapa =
    props.etapa === 'espera' ? 'llegada' : props.etapa === 'fin' ? 'derivacion' : props.etapa;
  const indice = etapas.indexOf(etapa);
  return (
    <>
      <div
        className="absolute right-2 top-2 z-10 flex gap-1 sm:right-3 sm:top-3"
        role="group"
        aria-label="Controles de escena"
      >
        <Icono
          texto={props.pausado ? 'Reanudar' : 'Pausar'}
          simbolo={props.pausado ? '▶' : 'Ⅱ'}
          onClick={props.onPausa}
          pressed={props.pausado}
        />
        <Icono
          texto={'Velocidad ' + props.velocidad + '×'}
          simbolo={props.velocidad + '×'}
          onClick={props.onVelocidad}
        />
        <Icono
          texto="Omitir animación"
          simbolo="»"
          onClick={props.onOmitir}
          disabled={!props.omisible}
        />
        <Icono
          texto={props.camaraLibre ? 'Seguir cámara' : 'Cámara libre'}
          simbolo={props.camaraLibre ? '⌾' : '✥'}
          onClick={props.onCamara}
          pressed={props.camaraLibre}
        />
        <Icono
          texto={props.sonido ? 'Silenciar' : 'Activar sonido'}
          simbolo={props.sonido ? '♪' : '♫'}
          onClick={props.onSonido}
          pressed={props.sonido}
        />
        <details className="relative">
          <summary
            aria-label="Opciones de consulta"
            title="Opciones de consulta"
            className={icono + ' cursor-pointer list-none'}
          >
            ⋯
          </summary>
          <button
            type="button"
            className="absolute right-0 top-9 whitespace-nowrap rounded-md bg-slate-950 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-900"
            onClick={(e) => {
              e.currentTarget.closest('details')?.removeAttribute('open');
              props.onReiniciar();
            }}
          >
            Reiniciar consulta
          </button>
        </details>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-2 bg-slate-950/90 px-2 py-1.5 text-white sm:gap-3">
        <ol aria-label="Etapas del triaje" className="flex items-center gap-0.5 sm:gap-1">
          {etapas.map((paso, posicion) => (
            <li key={paso} className="grid size-4 place-items-center sm:size-5">
              {posicion < indice && props.onEtapa ? (
                <button
                  type="button"
                  aria-label={'Volver a ' + nombresEtapas[paso]}
                  title={nombresEtapas[paso]}
                  className="pointer-events-auto grid size-full place-items-center rounded focus-visible:outline-2 focus-visible:outline-white"
                  onClick={() => props.onEtapa?.(paso)}
                >
                  <span className="size-2 rounded-full bg-teal-300" />
                </button>
              ) : (
                <span
                  title={nombresEtapas[paso]}
                  aria-current={posicion === indice ? 'step' : undefined}
                  className={
                    'size-2 rounded-full ' +
                    (posicion === indice
                      ? 'bg-white ring-2 ring-teal-400'
                      : posicion < indice
                        ? 'bg-teal-300'
                        : 'bg-slate-500')
                  }
                />
              )}
            </li>
          ))}
        </ol>
        <p className="text-xs font-semibold">
          <span className="lg:hidden">Etapa {indice + 1} de 7 · </span>
          {nombresEtapas[etapa]}
        </p>
      </div>
    </>
  );
}
