import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import { AmbientBackground } from '../components/AmbientBackground';
import { BrandLogo } from '../components/BrandLogo';
import { resetPasswordSchema } from '../schemas/authSchema';
import { apiFetch } from '../services/apiClient';
import { cn } from '../utils/cn';

type ResetValues = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token,
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: ResetValues) => {
    if (submitting) return;
    setSubmitting(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify(values),
        },
      );
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to reset password. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="relative min-h-[calc(100vh-140px)] overflow-hidden bg-gradient-to-br from-[#FFFFFF] via-[#F4F8FF]/65 to-[#F8F5EF]/75 py-10 sm:py-14">
      <AmbientBackground variant="enquiry" />

      <div className="relative z-10 mx-auto max-w-md px-4 sm:px-6">
        <div className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_16px_42px_rgba(41,56,76,0.07)] sm:p-8">
          <div className="flex flex-col items-center text-center">
            <BrandLogo showLocation />
            <h1 className="mt-5 text-2xl font-bold text-[#29384C]">
              Set New Password
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Choose a strong new password for your Sankalp Abhyasika account.
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="mt-6 space-y-4"
          >
            <input type="hidden" {...register('token')} />

            <div>
              <label
                htmlFor="reset-password"
                className="block text-sm font-medium text-[#29384C]"
              >
                New Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Minimum 8 characters"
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
                  className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1 text-[#64748B]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {errors.password ? (
                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="reset-confirm"
                className="block text-sm font-medium text-[#29384C]"
              >
                Confirm New Password
              </label>
              <input
                id="reset-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                {...register('confirmPassword')}
                className={cn(
                  'mt-1.5 block min-h-11 w-full rounded-xl border bg-[#FFFFFF] px-4 py-2.5 text-sm text-[#29384C] focus:outline-none focus:ring-3',
                  errors.confirmPassword
                    ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                    : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                )}
              />
              {errors.confirmPassword ? (
                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                  {errors.confirmPassword.message}
                </p>
              ) : null}
            </div>

            {successMsg ? (
              <div
                role="status"
                className="space-y-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#065F46]"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
                <Link
                  to="/student/login"
                  className="inline-block font-semibold text-[#059669] underline"
                >
                  Proceed to Student Sign In →
                </Link>
              </div>
            ) : null}

            {errorMsg ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting || !token}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#3666AB] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Updating Password...</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  <span>Reset Password</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
