import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, GraduationCap, LogIn, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { cn } from '../utils/cn';

interface LoginMenuProps {
  onNavigate?: () => void;
  fullWidth?: boolean;
}

export function LoginMenu({ onNavigate, fullWidth = false }: LoginMenuProps) {
  const prefersReducedMotion = useReducedMotion();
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
    <Menu as="div" className={cn('relative', fullWidth ? 'w-full' : 'inline-block')}>
      {({ open }) => (
        <>
          <MenuButton
            className={cn(
              'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#29384C] transition-all duration-200 hover:border-[#477BC4]/45 hover:bg-[#F4F8FF]',
              open && 'border-[#477BC4] ring-3 ring-[#E4EDFA]',
              fullWidth && 'w-full justify-between',
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              <LogIn className="h-4 w-4 text-[#477BC4]" aria-hidden="true" />
              <span>Login</span>
            </span>
            <ChevronDown
              className={cn(
                'h-4 w-4 text-[#64748B] transition-transform duration-200',
                open && 'rotate-180 text-[#477BC4]',
              )}
              aria-hidden="true"
            />
          </MenuButton>

          <AnimatePresence>
            {open ? (
              <motion.div
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }
                }
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  'absolute z-50 mt-2 w-56',
                  fullWidth ? 'left-0 right-0 w-full' : 'right-0',
                )}
              >
                <MenuItems
                  static
                  className="space-y-1 rounded-[14px] border border-[#E3EAF2] bg-[#FFFFFF] p-1.5 shadow-[0_14px_36px_rgba(41,56,76,0.12)] focus:outline-none"
                >
                  <MenuItem>
                    {({ focus }) => (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate?.();
                          navigate('/student/login');
                        }}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-sm font-medium text-[#29384C] transition-colors',
                          focus && 'bg-[#F4F8FF] text-[#477BC4]',
                        )}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E4EDFA]/75 text-[#477BC4]">
                          <GraduationCap className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span>
                          <span className="block font-semibold">Student Login</span>
                          <span className="block text-[11px] text-[#64748B]">
                            Profile &amp; dashboard
                          </span>
                        </span>
                      </button>
                    )}
                  </MenuItem>

                  <MenuItem>
                    {({ focus }) => (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate?.();
                          navigate('/admin/login');
                        }}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-sm font-medium text-[#29384C] transition-colors',
                          focus && 'bg-[#F4F8FF] text-[#477BC4]',
                        )}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F8F5EF] text-[#477BC4]">
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span>
                          <span className="block font-semibold">Admin Login</span>
                          <span className="block text-[11px] text-[#64748B]">
                            Library management
                          </span>
                        </span>
                      </button>
                    )}
                  </MenuItem>
                </MenuItems>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </>
      )}
    </Menu>
  );
}
