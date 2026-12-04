import { cifra, constantes, formatoHora, origenMedicion } from '../../services/presentacionUci';
import { faseTexto, tiemposUci } from '../../services/remedicionUci';
import type { useRemedicionUci } from '../../hooks/useRemedicionUci';

export function MedicionUciPanel({
  medicion,
  ocupada,
  suave,
}: {
  medicion: ReturnType<typeof useRemedicionUci>;
  ocupada: boolean;
  suave: boolean;
}) {
  if (medicion.fase === 'LISTO')
    return (
      <button
        className="uci-boton uci-primario"
        type="button"
        disabled={ocupada || medicion.pendiente}
        onClick={() => void medicion.solicitar()}
      >
        Volver a medir
      </button>
    );
  return (
    <div className="uci-medicion">
      <p role="status" aria-live="polite" className="uci-fase">
        {suave && medicion.cancelable ? 'Midiendo…' : faseTexto[medicion.fase]}
      </p>
      {medicion.fase === 'MIDIENDO' && (
        <p className="uci-secundario">
          {medicion.transcurrido < tiemposUci.temperatura
            ? 'Temperatura · Termómetro infrarrojo'
            : 'Pulso y SpO₂ · Pulsioxímetro'}
        </p>
      )}
      {medicion.fase === 'RESULTADO' && medicion.resultado && (
        <p className="uci-secundario" aria-label="Lectura registrada">
          {constantes
            .map(({ clave, unidad }) => cifra(medicion.resultado?.[clave]) + ' ' + unidad)
            .join(' · ')}
          {' · '}
          {formatoHora(medicion.resultado.tomadaEn)}
          {' · '}
          {origenMedicion[medicion.resultado.origen]}
        </p>
      )}
      {medicion.propio && medicion.cancelable && (
        <button
          className="uci-boton"
          type="button"
          disabled={medicion.pendiente}
          onClick={() => void medicion.cancelar()}
        >
          Cancelar medición
        </button>
      )}
    </div>
  );
}
