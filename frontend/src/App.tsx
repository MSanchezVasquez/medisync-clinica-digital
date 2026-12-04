import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Triaje } from './pages/Triaje';
import { Perfil } from './pages/Profile';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ErrorPagina } from './components/ErrorPagina';
import { limpiarRecargaChunk } from './services/recargaChunk';

const UciVirtual = lazy(async () => {
  const modulo = await import('./pages/UciVirtual');
  if (!modulo?.default) throw new Error('No se pudo cargar la UCI virtual.');
  limpiarRecargaChunk();
  return modulo;
});
const router = createBrowserRouter([
  { path: '/login', element: <Login />, errorElement: <ErrorPagina /> },
  {
    element: <ProtectedRoute />,
    errorElement: <ErrorPagina />,
    children: [
      { path: '/dashboard', element: <Dashboard /> },
      { path: '/triaje', element: <Triaje /> },
      { path: '/perfil', element: <Perfil /> },
      {
        path: '/uci-virtual',
        element: (
          <Suspense
            fallback={
              <p role="status" className="p-8">
                Cargando UCI virtual…
              </p>
            }
          >
            <UciVirtual />
          </Suspense>
        ),
      },
    ],
  },
  { path: '*', element: <Navigate to="/dashboard" replace /> },
]);

export function App() {
  return <RouterProvider router={router} />;
}
export default App;
