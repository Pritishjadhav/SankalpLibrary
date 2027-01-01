import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import type { z } from 'zod';
import { AmbientBackground } from '../components/AmbientBackground';
import { BrandLogo } from '../components/BrandLogo';
import { type AuthSessionUser, useAuth } from '../context/AuthContext';
import { loginSchema } from '../schemas/authSchema';
import { type ApiError, apiFetch } from '../services/apiClient';
import { cn } from '../utils/cn';

type LoginValues = z.input<typeof loginSchema>;

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading, verifySessionAfterLogin } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [isRetryableError, setIsRetryableError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && user?.role === 'ADMIN') {
      navigate(
        user.mustChangePassword ? '/admin/profile' : '/admin/dashboard',
        { replace: true },
      );
    }
  }, [authLoading, user, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
    defaultValues: {
      email: '',
      password: '',
      rememberMe: false,
    },
  });

  const onSubmit = async (values: LoginValues) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError('');
    setIsRetryableError(false);

    try {
      const loginRes = await apiFetch<{
        success: boolean;
        user?: AuthSessionUser;
      }>('/api/auth/login', {
        method: 'POST',
        cache: 'no-store',
        body: JSON.stringify({ ...values, role: 'ADMIN' }),
      });
      const verifiedUser = await verifySessionAfterLogin(loginRes.user);
      navigate(
        verifiedUser.mustChangePassword
          ? '/admin/profile'
          : '/admin/dashboard',
        { replace: true },
      );
    } catch (err) {
      const status = (err as ApiError | undefined)?.status;
      setIsRetryableError(status === 0 || (typeof status === 'number' && status >= 500));
      setServerError(
        err instanceof Error
          ? err.message
          : 'Invalid administrator credentials.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="relative min-h-[calc(100vh-140px)] overflow-hidden bg-gradient-to-br from-[#FFFFFF] via-[#F4F8FF]/65 to-[#F8F5EF]/75 py-10 sm:py-14">
      <AmbientBackground variant="enquiry" />

      <div className="relative z-10 mx-auto max-w-md px-4 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#477BC4] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>

        <div className="mt-5 rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_16px_42px_rgba(41,56,76,0.07)] sm:p-8">
          <div className="flex flex-col items-center text-center">
            <BrandLogo showLocation />
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#F4F8FF] px-3 py-1 text-xs font-semibold text-[#477BC4]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Authorized Administration</span>
            </div>
            <h1 className="mt-3 text-2xl font-bold text-[#29384C]">
              Admin Sign In
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Sign in to manage Sankalp Abhyasika student records
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="mt-6 space-y-4"
          >
            <div>
              <label
                htmlFor="admin-login-email"
                className="block text-sm font-medium text-[#29384C]"
              >
                Admin Email Address
              </label>
              <input
                id="admin-login-email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Enter administrator email"
                aria-invalid={errors.email ? 'true' : 'false'}
                {...register('email')}
                className={cn(
                  'mt-1.5 block min-h-11 w-full rounded-xl border bg-[#FFFFFF] px-4 py-2.5 text-sm text-[#29384C] focus:outline-none focus:ring-3',
                  errors.email
                    ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                    : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                )}
              />
              {errors.email ? (
                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-sm font-medium text-[#29384C]"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter administrator password"
                  aria-invalid={errors.password ? 'true' : 'false'}
                  {...register('password')}
                  className={cn(
                    'block min-h-11 w-full rounded-xl border bg-[#FFFFFF] py-2.5 pr-11 pl-4 text-sm text-[#29384C] focus:outline-none focus:ring-3',
                    errors.password
                      ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                      : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1 text-[#64748B] hover:text-[#29384C]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.password ? (
                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[#29384C]">
                <input
                  type="checkbox"
                  {...register('rememberMe')}
                  className="h-4 w-4 rounded border-[#E3EAF2] accent-[#477BC4]"
                />
                <span>Remember Me</span>
              </label>

              <Link
                to="/forgot-password"
                className="font-medium text-[#477BC4] hover:underline"
              >
                Forgot Password?
              </Link>
            </div>

            {serverError ? (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{serverError}</span>
                </div>
                {isRetryableError ? (
                  <button
                    type="button"
                    onClick={() => void handleSubmit(onSubmit)()}
                    disabled={submitting}
                    className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-[#FCA5A5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2] disabled:opacity-60"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Retry Sign In</span>
                  </button>
                ) : null}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] shadow-[0_6px_18px_rgba(71,123,196,0.22)] transition-colors hover:bg-[#3666AB] disabled:opacity-70"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing In...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
