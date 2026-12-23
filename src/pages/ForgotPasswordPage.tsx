import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import type { z } from 'zod';
import { AmbientBackground } from '../components/AmbientBackground';
import { BrandLogo } from '../components/BrandLogo';
import { forgotPasswordSchema } from '../schemas/authSchema';
import { apiFetch } from '../services/apiClient';
import { cn } from '../utils/cn';

type ForgotValues = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotValues) => {
    if (submitting) return;
    setSubmitting(true);
    setStatusMessage('');
    setErrorMessage('');

    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify(values),
        },
      );
      setStatusMessage(res.message);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to send reset link. Please try again.',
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
          to="/student/login"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#477BC4] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Sign In</span>
        </Link>

        <div className="mt-5 rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_16px_42px_rgba(41,56,76,0.07)] sm:p-8">
          <div className="flex flex-col items-center text-center">
            <BrandLogo showLocation />
            <h1 className="mt-5 text-2xl font-bold text-[#29384C]">
              Forgot Password
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Enter your registered email address to receive a password reset
              link.
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="mt-6 space-y-4"
          >
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-sm font-medium text-[#29384C]"
              >
                Email Address
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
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

            {statusMessage ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            ) : null}

            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#3666AB] disabled:opacity-70"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending Reset Link...</span>
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" />
                  <span>Send Reset Link</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
