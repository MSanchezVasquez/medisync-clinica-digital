import type { VistaEscenaUci } from './tiposEscenaUci';

const opciones: { id: VistaEscenaUci; nombre: string; forma: string }[] = [
  {
    id: 'general',
    nombre: 'Volver a la vista general',
    forma: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M8 9h8v6H8z',
  },
  {
    id: 'cama',
    nombre: 'Enfocar cama',
    forma: 'M3 6v13m18-6v6M3 16h18m-1 0v-4a2 2 0 0 0-2-2h-8v6M6 12h2',
  },
  { id: 'lateral', nombre: 'Ver cama de lado', forma: 'M3 17h18M4 6v11m16-7v7M5 13h14M7 10h4' },
  { id: 'cenital', nombre: 'Ver cama desde arriba', forma: 'M7 3h10v18H7zM9 5h6v4H9zM7 11h10' },
  {
    id: 'monitor',
    nombre: 'Acercar al monitor',
    forma: 'M3 5h18v13H3zM7 12h2l2-3 2 6 2-3h2m-7 9h4',
  },
  {
    id: 'personal',
    nombre: 'Seguir al personal de enfermería',
    forma: 'M14 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm-9 9 3.5-3L13 8l2.5 4H20m-9-2-2 6-4 4m6-5 4 2v4',
  },
  {
    id: 'libre',
    nombre: 'Cámara libre',
    forma: 'M12 3v18M3 12h18m-12-6 3-3 3 3m-9 3-3 3 3 3m9 3-3 3-3-3m9-9 3 3-3 3',
  },
];

export function CamaraUci({
  vista,
  seleccionar,
}: {
  vista: VistaEscenaUci;
  seleccionar: (vista: VistaEscenaUci) => void;
}) {
  return (
    <div className="uci-camara" role="group" aria-label="Ángulos de cámara">
      {opciones.map(({ id, nombre, forma }) => (
        <button
          type="button"
          key={id}
          title={nombre}
          aria-label={nombre}
          aria-pressed={vista === id}
          onClick={() => seleccionar(id)}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            width="19"
            height="19"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={forma} />
          </svg>
        </button>
      ))}
    </div>
  );
}
