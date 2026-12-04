import { limpiarRecargaChunk } from '../services/recargaChunk';

export function ErrorPagina() {
  return (
    <main className="min-h-dvh bg-slate-50 grid place-items-center p-6 text-slate-900">
      <section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h1 className="text-xl font-bold">La página no se pudo cargar</h1>
        <p className="mt-2">Recarga la página para abrir la versión actual de MediSync.</p>
        <button
          type="button"
          className="mt-5 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white"
          onClick={() => {
            limpiarRecargaChunk();
            window.location.reload();
          }}
        >
          Recargar
        </button>
      </section>
    </main>
  );
}
