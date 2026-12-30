import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import type { z } from 'zod';
import { AmbientBackground } from '../components/AmbientBackground';
import { BrandLogo } from '../components/BrandLogo';
import {
  getPasswordStrength,
  studentSignUpSchema,
} from '../schemas/authSchema';
import { apiFetch } from '../services/apiClient';
import { cn } from '../utils/cn';

type SignUpValues = z.infer<typeof studentSignUpSchema>;

export default function StudentSignUpPage() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<SignUpValues>({
    resolver: zodResolver(studentSignUpSchema),
    mode: 'onBlur',
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const passwordVal = watch('password');
  const strength = getPasswordStrength(passwordVal || '');

  const strengthBarColors = [
    'bg-[#E3EAF2]',
    'bg-[#EF4444]',
    'bg-[#F59E0B]',
    'bg-[#477BC4]',
    'bg-[#16A34A]',
  ];

  const onSubmit = async (values: SignUpValues) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError('');

    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      navigate('/student/login', {
        state: {
          successMessage:
            'Your student account has been created. Please sign in to complete your profile.',
        },
      });
    } catch (err) {
      setServerError(
        err instanceof Error
          ? err.message
          : 'Unable to create account. Please try again.',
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
            <h1 className="mt-5 text-2xl font-bold text-[#29384C]">
              Student Sign Up
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Create your Sankalp Abhyasika student account
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="mt-6 space-y-4"
          >
            {/* 1. Full Name */}
            <div>
              <label
                htmlFor="signup-fullName"
                className="block text-sm font-medium text-[#29384C]"
              >
                Full Name <span className="text-[#477BC4]">*</span>
              </label>
              <input
                id="signup-fullName"
                type="text"
                autoComplete="name"
                placeholder="Enter your full name"
                aria-invalid={errors.fullName ? 'true' : 'false'}
                {...register('fullName')}
                className={cn(
                  'mt-1.5 block min-h-11 w-full rounded-xl border bg-[#FFFFFF] px-4 py-2.5 text-sm text-[#29384C] focus:outline-none focus:ring-3',
                  errors.fullName
                    ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                    : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                )}
              />
              {errors.fullName ? (
                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                  {errors.fullName.message}
                </p>
              ) : null}
            </div>

            {/* 2. Email Address */}
            <div>
              <label
                htmlFor="signup-email"
                className="block text-sm font-medium text-[#29384C]"
              >
                Email Address <span className="text-[#477BC4]">*</span>
              </label>
              <input
                id="signup-email"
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

            {/* 3. Password */}
            <div>
              <label
                htmlFor="signup-password"
                className="block text-sm font-medium text-[#29384C]"
              >
                Password <span className="text-[#477BC4]">*</span>
              </label>
              <div className="relative mt-1.5">
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Create a strong password"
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

              {/* Password strength indicator */}
              {passwordVal ? (
                <div className="mt-2">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={cn(
                          'h-1.5 rounded-full transition-colors',
                          strength.score >= step
                            ? strengthBarColors[strength.score]
                            : 'bg-[#E3EAF2]',
                        )}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-[#64748B]">
                    Strength: {strength.label}
                  </p>
                </div>
              ) : null}

              {errors.password ? (
                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            {/* 4. Confirm Password */}
            <div>
              <label
                htmlFor="signup-confirmPassword"
                className="block text-sm font-medium text-[#29384C]"
              >
                Confirm Password <span className="text-[#477BC4]">*</span>
              </label>
              <div className="relative mt-1.5">
                <input
                  id="signup-confirmPassword"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  aria-invalid={errors.confirmPassword ? 'true' : 'false'}
                  {...register('confirmPassword')}
                  className={cn(
                    'block min-h-11 w-full rounded-xl border bg-[#FFFFFF] py-2.5 pr-11 pl-4 text-sm text-[#29384C] focus:outline-none focus:ring-3',
                    errors.confirmPassword
                      ? 'border-[#DC2626] focus:ring-[#FEE2E2]'
                      : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={
                    showConfirm
                      ? 'Hide confirm password'
                      : 'Show confirm password'
                  }
                  className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1 text-[#64748B] hover:text-[#29384C]"
                >
                  {showConfirm ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.confirmPassword ? (
                <p role="alert" className="mt-1 text-xs text-[#DC2626]">
                  {errors.confirmPassword.message}
                </p>
              ) : null}
            </div>

            {serverError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{serverError}</span>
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
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  <span>Create Account</span>
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#64748B]">
            Already have an account?{' '}
            <Link
              to="/student/login"
              className="font-semibold text-[#477BC4] hover:underline"
            >
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
