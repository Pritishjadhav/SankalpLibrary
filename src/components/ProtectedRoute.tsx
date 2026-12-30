import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
  role: 'STUDENT' | 'ADMIN';
}

export function ProtectedRoute({ role }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F8FF]">
        <div className="w-full max-w-sm space-y-3 rounded-2xl border border-[#E3EAF2] bg-[#FFFFFF] p-6">
          <div className="h-5 w-40 animate-pulse rounded bg-[#E4EDFA]" />
          <div className="h-3 w-full animate-pulse rounded bg-[#F4F8FF]" />
          <div className="h-3 w-3/4 animate-pulse rounded bg-[#F4F8FF]" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to={role === 'ADMIN' ? '/admin/login' : '/student/login'}
        replace
      />
    );
  }

  if (user.role !== role) {
    return (
      <Navigate
        to={
          user.role === 'ADMIN' ? '/admin/dashboard' : '/student/dashboard'
        }
        replace
      />
    );
  }

  if (
    user.role === 'ADMIN' &&
    user.mustChangePassword &&
    location.pathname !== '/admin/profile'
  ) {
    return <Navigate to="/admin/profile" replace />;
  }

  return <Outlet />;
}
