import { LOGO_CONFIG } from '../config/images';
import { cn } from '../utils/cn';

export type AmbientVariant =
  | 'hero'
  | 'about'
  | 'services'
  | 'halls'
  | 'enquiry'
  | 'contact'
  | 'footer';

interface AmbientBackgroundProps {
  variant: AmbientVariant;
  className?: string;
}

/**
 * Lightweight, GPU-composited ambient background layer.
 * Uses only subtle light-palette blurred gradients, 8-20px floating shapes,
 * and minimal educational line-art at 5-12% opacity behind section content.
 */
export function AmbientBackground({
  variant,
  className,
}: AmbientBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden select-none',
        className,
      )}
    >
      {variant === 'hero' && (
        <>
          <div
            className="animate-ambient-drift absolute -top-24 -left-24 h-[420px] w-[520px] rounded-full opacity-70 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(228,237,250,0.85) 0%, rgba(244,248,255,0) 70%)',
            }}
          />
          <div
            className="animate-ambient-slow absolute top-12 right-[6%] h-[340px] w-[340px] rounded-full opacity-65 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(248,245,239,0.95) 0%, rgba(241,237,250,0.35) 55%, rgba(255,255,255,0) 75%)',
            }}
          />
          <div className="animate-ambient-reverse absolute right-[4%] bottom-8 hidden h-28 w-28 rounded-full border border-[#477BC4]/10 md:block" />
          <svg
            viewBox="0 0 120 80"
            fill="none"
            className="animate-ambient-slow absolute bottom-10 left-[4%] hidden h-16 w-24 text-[#477BC4]/[0.08] lg:block"
          >
            <path
              d="M8 68V18C8 13.58 11.58 10 16 10H52C56.42 10 60 13.58 60 18V68C54.5 64 48 62 40 62H16C11.58 62 8 64.5 8 68Z"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path
              d="M112 68V18C112 13.58 108.42 10 104 10H68C63.58 10 60 13.58 60 18V68C65.5 64 72 62 80 62H104C108.42 62 112 64.5 112 68Z"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
        </>
      )}

      {variant === 'about' && (
        <>
          <div
            className="animate-ambient-slow absolute -top-16 right-[10%] h-[300px] w-[360px] rounded-full opacity-75 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(228,237,250,0.65) 0%, rgba(255,255,255,0) 72%)',
            }}
          />
          <div
            className="animate-ambient-reverse absolute -bottom-20 left-[5%] hidden h-[280px] w-[320px] rounded-full opacity-70 blur-3xl md:block"
            style={{
              background:
                'radial-gradient(circle, rgba(237,248,244,0.85) 0%, rgba(255,255,255,0) 70%)',
            }}
          />
          <svg
            viewBox="0 0 100 100"
            fill="none"
            className="animate-ambient-reverse absolute top-8 left-[3%] hidden h-20 w-20 text-[#477BC4]/[0.07] lg:block"
          >
            <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 6" />
            <circle cx="50" cy="50" r="24" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </>
      )}

      {variant === 'services' && (
        <>
          <div
            className="animate-ambient-drift absolute top-1/4 -left-20 h-[360px] w-[420px] rounded-full opacity-70 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(244,248,255,0.95) 0%, rgba(228,237,250,0.45) 50%, rgba(255,255,255,0) 75%)',
            }}
          />
          <div
            className="animate-ambient-slow absolute right-[-60px] bottom-0 hidden h-[320px] w-[380px] rounded-full opacity-65 blur-3xl md:block"
            style={{
              background:
                'radial-gradient(circle, rgba(241,237,250,0.8) 0%, rgba(255,255,255,0) 72%)',
            }}
          />
          <div className="animate-ambient-slow absolute top-10 right-[8%] hidden h-20 w-20 rounded-2xl border border-[#477BC4]/10 md:block" />
          <img
            src={LOGO_CONFIG.src}
            alt=""
            className="animate-ambient-reverse absolute right-[6%] bottom-10 hidden h-56 w-56 object-contain opacity-[0.03] md:block"
            loading="lazy"
            decoding="async"
          />
        </>
      )}

      {variant === 'halls' && (
        <>
          <div
            className="animate-ambient-slow absolute -top-20 left-[15%] h-[360px] w-[460px] rounded-full opacity-75 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(228,237,250,0.75) 0%, rgba(255,255,255,0) 70%)',
            }}
          />
          <div
            className="animate-ambient-reverse absolute right-[8%] bottom-6 hidden h-[300px] w-[360px] rounded-full opacity-70 blur-3xl md:block"
            style={{
              background:
                'radial-gradient(circle, rgba(248,245,239,0.9) 0%, rgba(237,248,244,0.45) 55%, rgba(255,255,255,0) 75%)',
            }}
          />
        </>
      )}

      {variant === 'enquiry' && (
        <>
          <div
            className="animate-ambient-drift absolute top-8 right-[12%] h-[340px] w-[420px] rounded-full opacity-70 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(244,248,255,0.95) 0%, rgba(241,237,250,0.45) 55%, rgba(255,255,255,0) 75%)',
            }}
          />
          <div
            className="animate-ambient-slow absolute bottom-4 left-[4%] hidden h-[260px] w-[300px] rounded-full opacity-65 blur-3xl md:block"
            style={{
              background:
                'radial-gradient(circle, rgba(248,245,239,0.85) 0%, rgba(255,255,255,0) 72%)',
            }}
          />
          <div className="animate-ambient-reverse absolute top-14 left-[6%] hidden h-16 w-16 rounded-full border border-[#477BC4]/10 md:block" />
          <img
            src={LOGO_CONFIG.src}
            alt=""
            className="animate-ambient-slow absolute bottom-8 left-[14%] hidden h-52 w-52 object-contain opacity-[0.03] lg:block"
            loading="lazy"
            decoding="async"
          />
        </>
      )}

      {variant === 'contact' && (
        <>
          {/* Positioned on the left contact area only, never over Google Maps */}
          <div
            className="animate-ambient-slow absolute top-6 -left-16 h-[300px] w-[340px] rounded-full opacity-70 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(228,237,250,0.7) 0%, rgba(255,255,255,0) 72%)',
            }}
          />
          <svg
            viewBox="0 0 80 80"
            fill="none"
            className="animate-ambient-reverse absolute bottom-8 left-[36%] hidden h-16 w-16 text-[#477BC4]/[0.08] lg:block"
          >
            <path
              d="M12 40H68M40 12V68"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <circle cx="40" cy="40" r="22" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </>
      )}

      {variant === 'footer' && (
        <>
          <div
            className="animate-ambient-drift absolute -top-16 right-[15%] h-[240px] w-[380px] rounded-full opacity-65 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(228,237,250,0.75) 0%, rgba(255,255,255,0) 70%)',
            }}
          />
          <div className="animate-ambient-slow absolute right-[6%] bottom-6 hidden h-14 w-14 rounded-full border border-[#477BC4]/10 md:block" />
        </>
      )}
    </div>
  );
}
