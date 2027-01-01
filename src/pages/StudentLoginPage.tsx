import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { z } from 'zod';
import { AmbientBackground } from '../components/AmbientBackground';
import { BrandLogo } from '../components/BrandLogo';
import { type AuthSessionUser, useAuth } from '../context/AuthContext';
import { loginSchema } from '../schemas/authSchema';
import { apiFetch } from '../services/apiClient';
import { cn } from '../utils/cn';

type LoginValues = z.input<typeof loginSchema>;

export default function StudentLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading, verifySessionAfterLogin } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [accountDeleted, setAccountDeleted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && user?.role === 'STUDENT') {
      navigate('/student/dashboard', { replace: true });
    }
  }, [authLoading, user, navigate]);

  const successMessage = (
    location.state as { successMessage?: string } | null
  )?.successMessage;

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
    setAccountDeleted(false);

    try {
      const loginRes = await apiFetch<{
        success: boolean;
        user?: AuthSessionUser;
      }>('/api/auth/login', {
        method: 'POST',
        cache: 'no-store',
        body: JSON.stringify({ ...values, role: 'STUDENT' }),
      });
      await verifySessionAfterLogin(loginRes.user);
      navigate('/student/dashboard', { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Invalid email address or password.';
      setServerError(msg);
      if (msg.toLowerCase().includes('no longer active')) {
        setAccountDeleted(true);
      }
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
            <h1 className="mt-5 text-2xl font-bold text-[#29384C]">
              Student Sign In
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Access your Sankalp Abhyasika student dashboard
            </p>
          </div>

          {successMessage ? (
            <div
              role="status"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          ) : null}

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="mt-6 space-y-4"
          >
            <div>
              <label
                htmlFor="student-login-email"
                className="block text-sm font-medium text-[#29384C]"
              >
                Email Address
              </label>
              <input
                id="student-login-email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="you@example.com"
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
                htmlFor="student-login-password"
                className="block text-sm font-medium text-[#29384C]"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="student-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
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
                className="space-y-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{serverError}</span>
                </div>
                {accountDeleted ? (
                  <Link
                    to="/student/signup"
                    className="inline-flex items-center justify-center rounded-lg bg-[#477BC4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A68A9]"
                  >
                    Register Again
                  </Link>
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
                  <LogIn className="h-4 w-4" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#64748B]">
            Don&apos;t have an account?{' '}
            <Link
              to="/student/signup"
              className="font-semibold text-[#477BC4] hover:underline"
            >
              Sign Up
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
