import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { LIBRARY_CONFIG } from '../../config/library';
import type { EnquiryServiceOption } from '../../config/library';
import { enquirySchema } from '../../schemas/enquirySchema';
import type { EnquirySchemaInput } from '../../schemas/enquirySchema';
import { submitEnquiry } from '../../services/enquiryService';
import type { EnquiryFormValues } from '../../types/enquiry';
import { cn } from '../../utils/cn';
import { AmbientBackground } from '../AmbientBackground';
import { RevealSection } from '../MotionPrimitives';
import { ServiceSelect } from '../ServiceSelect';

interface EnquirySectionProps {
  selectedHallOption: EnquiryServiceOption | '';
}

export function EnquirySection({ selectedHallOption }: EnquirySectionProps) {
  const [submitState, setSubmitState] = useState<
    | { status: 'idle' }
    | { status: 'submitting' }
    | { status: 'success'; message: string }
    | { status: 'error'; message: string }
  >({ status: 'idle' });

  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<EnquirySchemaInput>({
    resolver: zodResolver(enquirySchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      fullName: '',
      email: '',
      mobile: '',
      service: '',
      otherService: '',
      message: '',
      website: '',
    },
  });

  useEffect(() => {
    if (selectedHallOption) {
      setValue('service', selectedHallOption, {
        shouldValidate: true,
        shouldDirty: true,
      });
    }
  }, [selectedHallOption, setValue]);

  const currentService = watch('service');
  const isOtherSelected = currentService === 'Other';

  const onSubmit = async (values: EnquirySchemaInput) => {
    if (submitState.status === 'submitting') return;

    setSubmitState({ status: 'submitting' });
    try {
      const payload: EnquiryFormValues = {
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        mobile: values.mobile.trim(),
        service: values.service as EnquiryServiceOption,
        otherService: isOtherSelected ? values.otherService?.trim() : '',
        message: values.message?.trim() ?? '',
        website: values.website ?? '',
      };

      const response = await submitEnquiry(payload);
      setSubmitState({
        status: 'success',
        message:
          response.message ||
          'Thank you! Your enquiry has been submitted successfully. Our team will contact you shortly.',
      });
      reset({
        fullName: '',
        email: '',
        mobile: '',
        service: '',
        otherService: '',
        message: '',
        website: '',
      });
    } catch (error) {
      setSubmitState({
        status: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Unable to submit your enquiry right now. Please try again.',
      });
    }
  };

  const inputBaseClass =
    'mt-1.5 block min-h-11 w-full rounded-xl border bg-[#FFFFFF] px-4 py-2.5 text-sm text-[#29384C] placeholder:text-[#64748B]/70 transition-all duration-150 focus:outline-none focus:ring-3';

  return (
    <section
      id="enquiry"
      aria-labelledby="enquiry-heading"
      className="relative overflow-hidden border-b border-[#E3EAF2] bg-[#FFFFFF]"
    >
      <AmbientBackground variant="enquiry" />
      <div className="relative z-10 mx-auto max-w-[1280px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
          {/* Left Column: Heading, Description & Contact Assistance Panel */}
          <RevealSection className="lg:col-span-5">
            <h2
              id="enquiry-heading"
              className="font-bold text-[#29384C]"
              style={{
                fontSize: 'clamp(1.75rem, 2.8vw, 2.5rem)',
                lineHeight: 1.18,
              }}
            >
              Take the Next Step Towards{' '}
              <span className="text-[#477BC4]">Your Goals.</span>
            </h2>
            <p className="mt-3.5 text-base leading-relaxed text-[#64748B]">
              Interested in joining Sankalp Abhyasika? Submit your enquiry and
              our team will assist you with admission, membership and study hall
              information.
            </p>

            {/* Professionally Designed Contact Assistance Panel */}
            <div className="relative mt-7 overflow-hidden rounded-[20px] border border-[#E3EAF2] bg-gradient-to-br from-[#F4F8FF] to-[#F8F5EF]/75 p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#477BC4]">
                    Direct Admission Assistance
                  </p>
                  <p className="mt-1.5 text-base font-semibold text-[#29384C]">
                    {LIBRARY_CONFIG.contact.person}
                  </p>
                  <p className="tabular-nums-jakarta mt-1 text-sm font-medium text-[#64748B]">
                    {LIBRARY_CONFIG.contact.phoneDisplay}
                  </p>
                </div>
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFFFFF] text-[#477BC4] shadow-xs"
                  aria-hidden="true"
                >
                  <BookOpen className="h-5 w-5" />
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <a
                  href={LIBRARY_CONFIG.contact.phoneHref}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#3666AB]"
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Call Now</span>
                </a>
                <a
                  href={LIBRARY_CONFIG.contact.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#29384C] transition-colors hover:border-[#16A34A]/45"
                >
                  <MessageCircle
                    className="h-3.5 w-3.5 text-[#16A34A]"
                    aria-hidden="true"
                  />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </RevealSection>

          {/* Right Column: Premium White Enquiry Form */}
          <RevealSection delay={0.06} className="lg:col-span-7">
            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              aria-labelledby="enquiry-heading"
              className="rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_16px_42px_rgba(41,56,76,0.06)] sm:p-8"
            >
              {/* Honeypot spam trap */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="enquiry-website">Website</label>
                <input
                  id="enquiry-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  {...register('website')}
                />
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="enquiry-fullName"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Full Name <span className="text-[#477BC4]" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="enquiry-fullName"
                    type="text"
                    autoComplete="name"
                    required
                    aria-required="true"
                    aria-invalid={errors.fullName ? 'true' : 'false'}
                    aria-describedby={
                      errors.fullName ? 'enquiry-fullName-error' : undefined
                    }
                    placeholder="Enter your full name"
                    {...register('fullName')}
                    className={cn(
                      inputBaseClass,
                      errors.fullName
                        ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#FEE2E2]'
                        : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                    )}
                  />
                  {errors.fullName ? (
                    <p
                      id="enquiry-fullName-error"
                      role="alert"
                      className="mt-1 text-xs font-medium text-[#DC2626]"
                    >
                      {errors.fullName.message}
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="enquiry-email"
                      className="block text-sm font-medium text-[#29384C]"
                    >
                      Email Address{' '}
                      <span className="text-[#477BC4]" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="enquiry-email"
                      type="email"
                      autoComplete="email"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                      aria-required="true"
                      aria-invalid={errors.email ? 'true' : 'false'}
                      aria-describedby={
                        errors.email ? 'enquiry-email-error' : undefined
                      }
                      placeholder="you@example.com"
                      {...register('email')}
                      className={cn(
                        inputBaseClass,
                        errors.email
                          ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#FEE2E2]'
                          : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                      )}
                    />
                    {errors.email ? (
                      <p
                        id="enquiry-email-error"
                        role="alert"
                        className="mt-1 text-xs font-medium text-[#DC2626]"
                      >
                        {errors.email.message}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="enquiry-mobile"
                      className="block text-sm font-medium text-[#29384C]"
                    >
                      Mobile Number{' '}
                      <span className="text-[#477BC4]" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="enquiry-mobile"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      aria-required="true"
                      aria-invalid={errors.mobile ? 'true' : 'false'}
                      aria-describedby={
                        errors.mobile
                          ? 'enquiry-mobile-error'
                          : 'enquiry-mobile-hint'
                      }
                      placeholder="+91 9876543210"
                      {...register('mobile')}
                      className={cn(
                        inputBaseClass,
                        errors.mobile
                          ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#FEE2E2]'
                          : 'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                      )}
                    />
                    <span
                      id="enquiry-mobile-hint"
                      className="mt-1 block text-xs text-[#64748B]"
                    >
                      Supports +91 or 10-digit Indian mobile number
                    </span>
                    {errors.mobile ? (
                      <p
                        id="enquiry-mobile-error"
                        role="alert"
                        className="mt-1 text-xs font-medium text-[#DC2626]"
                      >
                        {errors.mobile.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label
                    id="enquiry-service-label"
                    htmlFor="enquiry-service"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Select Services{' '}
                    <span className="text-[#477BC4]" aria-hidden="true">*</span>
                  </label>
                  <Controller
                    name="service"
                    control={control}
                    render={({ field }) => (
                      <ServiceSelect
                        id="enquiry-service"
                        labelId="enquiry-service-label"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        hasError={Boolean(errors.service)}
                        describedBy={
                          errors.service ? 'enquiry-service-error' : undefined
                        }
                      />
                    )}
                  />
                  {errors.service ? (
                    <p
                      id="enquiry-service-error"
                      role="alert"
                      className="mt-1 text-xs font-medium text-[#DC2626]"
                    >
                      {errors.service.message}
                    </p>
                  ) : null}
                </div>

                {isOtherSelected ? (
                  <div>
                    <label
                      htmlFor="enquiry-otherService"
                      className="block text-sm font-medium text-[#29384C]"
                    >
                      Specify Your Requirement{' '}
                      <span className="text-xs font-normal text-[#64748B]">
                        (Optional)
                      </span>
                    </label>
                    <input
                      id="enquiry-otherService"
                      type="text"
                      placeholder="Briefly describe your requirement"
                      aria-invalid={errors.otherService ? 'true' : 'false'}
                      aria-describedby={
                        errors.otherService
                          ? 'enquiry-otherService-error'
                          : undefined
                      }
                      {...register('otherService')}
                      className={cn(
                        inputBaseClass,
                        'border-[#E3EAF2] focus:border-[#477BC4] focus:ring-[#E4EDFA]',
                      )}
                    />
                    {errors.otherService ? (
                      <p
                        id="enquiry-otherService-error"
                        role="alert"
                        className="mt-1 text-xs font-medium text-[#DC2626]"
                      >
                        {errors.otherService.message}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div>
                  <label
                    htmlFor="enquiry-message"
                    className="block text-sm font-medium text-[#29384C]"
                  >
                    Description / Message{' '}
                    <span className="text-xs font-normal text-[#64748B]">
                      (Optional)
                    </span>
                  </label>
                  <textarea
                    id="enquiry-message"
                    rows={3}
                    placeholder="Share your preferred study hall, exam preparation goals, or any questions..."
                    aria-invalid={errors.message ? 'true' : 'false'}
                    aria-describedby={
                      errors.message ? 'enquiry-message-error' : undefined
                    }
                    {...register('message')}
                    className="mt-1.5 block w-full rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2.5 text-sm text-[#29384C] placeholder:text-[#64748B]/70 transition-all duration-150 focus:border-[#477BC4] focus:outline-none focus:ring-3 focus:ring-[#E4EDFA]"
                  />
                  {errors.message ? (
                    <p
                      id="enquiry-message-error"
                      role="alert"
                      className="mt-1 text-xs font-medium text-[#DC2626]"
                    >
                      {errors.message.message}
                    </p>
                  ) : null}
                </div>

                {submitState.status === 'success' ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-start gap-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-sm text-[#065F46]"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]"
                      aria-hidden="true"
                    />
                    <p>{submitState.message}</p>
                  </div>
                ) : null}

                {submitState.status === 'error' ? (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="flex items-start gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-sm text-[#991B1B]"
                  >
                    <AlertCircle
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]"
                      aria-hidden="true"
                    />
                    <p>{submitState.message}</p>
                  </div>
                ) : null}

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={submitState.status === 'submitting'}
                    className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-6 py-3 text-sm font-semibold text-[#FFFFFF] shadow-[0_8px_22px_rgba(71,123,196,0.24)] transition-all duration-200 hover:bg-[#3666AB] disabled:cursor-not-allowed disabled:opacity-75 sm:w-auto"
                  >
                    {submitState.status === 'submitting' ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                        <span>Submitting Enquiry...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" aria-hidden="true" />
                        <span>Submit Enquiry</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </RevealSection>
        </div>
      </div>
    </section>
  );
}
