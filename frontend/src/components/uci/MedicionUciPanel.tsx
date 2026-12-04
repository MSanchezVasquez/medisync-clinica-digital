import { useState } from 'react';
import { cifra, constantes, formatoHora } from '../../services/presentacionUci';
import { faseTexto, tiemposUci } from '../../services/remedicionUci';
import type { useRemedicionUci } from '../../hooks/useRemedicionUci';

const rangos = { pulso: [1, 300], temperatura: [20, 50], spo2: [0, 100] };

export function MedicionUciPanel({
  medicion,
  ocupada,
}: {
  medicion: ReturnType<typeof useRemedicionUci>;
  ocupada: boolean;
}) {
  const [manual, setManual] = useState(false);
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
        {faseTexto[medicion.fase]}
      </p>
      {medicion.fase === 'MIDIENDO' && (
        <p className="uci-secundario">
          {medicion.transcurrido < tiemposUci.temperatura
            ? 'Temperatura · Termómetro infrarrojo'
            : medicion.transcurrido < tiemposUci.oxigenoPulso
              ? 'Pulso y SpO₂ · Pulsioxímetro'
              : 'Esperando lectura del dispositivo'}
        </p>
      )}
      {medicion.fase === 'RESULTADO' && medicion.resultado && (
        <p className="uci-secundario" aria-label="Lectura registrada">
          {constantes
            .map(({ clave, unidad }) => cifra(medicion.resultado?.[clave]) + ' ' + unidad)
            .join(' · ')}
          {' · '}
          {formatoHora(medicion.resultado.tomadaEn)} ·{' '}
          {medicion.resultado.origen === 'SENSOR' ? 'Sensor' : 'Manual'}
        </p>
      )}
      <div className="uci-fila">
        {medicion.manual && !manual && (
          <button className="uci-boton uci-primario" type="button" onClick={() => setManual(true)}>
            Ingresar medición manual
          </button>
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
      {medicion.manual && manual && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const v = new FormData(event.currentTarget);
            void medicion.guardar({
              pulso: Number(v.get('pulso')),
              temperatura: Number(v.get('temperatura')),
              spo2: Number(v.get('spo2')),
            });
          }}
        >
          <p className="uci-secundario">Registra las tres lecturas tomadas en la cama.</p>
          <div className="uci-signos">
            {constantes.map(({ clave, nombre, unidad }) => (
              <label key={clave}>
                {nombre} ({unidad})
                <input
                  name={clave}
                  type="number"
                  min={rangos[clave][0]}
                  max={rangos[clave][1]}
                  step="0.1"
                  required
                />
              </label>
            ))}
          </div>
          <button className="uci-boton uci-primario" type="submit" disabled={medicion.pendiente}>
            Guardar medición
          </button>
        </form>
      )}
    </div>
  );
}
