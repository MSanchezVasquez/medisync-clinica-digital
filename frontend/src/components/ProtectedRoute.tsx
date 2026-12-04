import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';

export const ProtectedRoute = () => {
  const token = localStorage.getItem('medisync_token');
  const cabina = ['/triaje', '/uci-virtual'].includes(useLocation().pathname);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div
      className={
        'bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors ' +
        (cabina
          ? 'flex h-dvh min-h-0 flex-col overflow-hidden [&>header]:shrink-0'
          : 'min-h-screen')
      }
    >
      <Header />
      <Outlet />
    </div>
  );
};
