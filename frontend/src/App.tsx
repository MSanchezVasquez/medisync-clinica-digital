import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Triaje } from './pages/Triaje';
import { Perfil } from './pages/Profile';
import { ProtectedRoute } from './components/ProtectedRoute';

const UciVirtual = lazy(() => import('./pages/UciVirtual'));
const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  {
    element: <ProtectedRoute />,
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
