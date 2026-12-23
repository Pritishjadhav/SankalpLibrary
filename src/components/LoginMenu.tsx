import { LogIn } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { cn } from '../utils/cn';

interface LoginMenuProps {
  onNavigate?: () => void;
  fullWidth?: boolean;
}

export function LoginMenu({ onNavigate, fullWidth = false }: LoginMenuProps) {
  const navigate = useNavigate();
  const { user } = useAuth();

  if (user) {
    const dashboardPath =
      user.role === 'ADMIN' ? '/admin/dashboard' : '/student/dashboard';
    return (
      <button
        type="button"
        onClick={() => {
          onNavigate?.();
          navigate(dashboardPath);
        }}
        className={cn(
          'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] px-4 py-2.5 text-sm font-semibold text-[#477BC4] transition-colors hover:border-[#477BC4]/45 hover:bg-[#E4EDFA]/70',
          fullWidth && 'w-full',
        )}
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        <span>{user.role === 'ADMIN' ? 'Admin Portal' : 'My Dashboard'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        onNavigate?.();
        navigate('/login');
      }}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#29384C] transition-all duration-200 hover:border-[#477BC4]/45 hover:bg-[#F4F8FF] hover:text-[#477BC4]',
        fullWidth && 'w-full',
      )}
    >
      <LogIn className="h-4 w-4 text-[#477BC4]" aria-hidden="true" />
      <span>Login</span>
    </button>
  );
}
