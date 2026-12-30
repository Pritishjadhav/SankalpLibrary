import {
  ArrowRight,
  Building2,
  Layers,
  LogIn,
  MapPin,
  UserPlus,
  Users,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { LIBRARY_IMAGES, LOGO_CONFIG } from '../../config/images';
import { AmbientBackground } from '../AmbientBackground';
import { AnimatedCounter } from '../MotionPrimitives';

interface HeroSectionProps {
  onExploreClick: () => void;
  onEnquireClick: () => void;
}

export function HeroSection({
  onExploreClick,
  onEnquireClick,
}: HeroSectionProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="home"
      aria-labelledby="hero-heading"
      className="relative overflow-hidden border-b border-[#E3EAF2] bg-gradient-to-br from-[#FFFFFF] via-[#F4F8FF]/65 to-[#F8F5EF]/75"
    >
      <AmbientBackground variant="hero" />
      <div className="relative z-10 mx-auto max-w-[1280px] px-4 py-6 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        <div className="grid grid-cols-1 items-center gap-9 lg:grid-cols-12 lg:gap-10">
          {/* Left Side (~48%): Copy, Actions & Compact Statistics */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 lg:pr-4"
          >
            <div className="flex items-center gap-3.5">
              <img
                src={LOGO_CONFIG.src}
                alt={LOGO_CONFIG.alt}
                className="h-12 w-12 shrink-0 object-contain sm:h-14 sm:w-14"
                decoding="async"
              />
              <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[#477BC4]">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Rajgurunagar, Maharashtra</span>
              </div>
            </div>

            <h1
              id="hero-heading"
              className="mt-3 font-bold tracking-tight text-[#29384C]"
              style={{
                fontSize: 'clamp(2.25rem, 4vw, 3.75rem)',
                lineHeight: 1.1,
              }}
            >
              Your Space to <span className="text-[#477BC4]">Focus.</span>
              <br />
              Your Future to <span className="text-[#477BC4]">Build.</span>
            </h1>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#64748B] sm:text-[1.0625rem]">
              Sankalp Abhyasika provides a peaceful, disciplined study
              environment in Rajgurunagar where students can concentrate and
              prepare consistently for academic and competitive goals.
            </p>

            {/* Row 1: Direct Student Authentication Actions (All Devices) */}
            <div className="mt-5 grid grid-cols-1 gap-2.5 min-[310px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
              <Link
                to="/student/login"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-3.5 text-sm font-semibold whitespace-nowrap text-[#FFFFFF] shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#3666AB] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#477BC4] focus-visible:ring-offset-2 sm:w-auto sm:min-w-[168px] sm:px-5"
              >
                <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Student Login</span>
              </Link>
              <Link
                to="/student/signup"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#477BC4]/40 bg-[#FFFFFF] px-3.5 text-sm font-semibold whitespace-nowrap text-[#477BC4] shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#477BC4] hover:bg-[#F4F8FF] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#477BC4] focus-visible:ring-offset-2 sm:w-auto sm:min-w-[152px] sm:px-5"
              >
                <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Register</span>
              </Link>
            </div>

            {/* Row 2: Study Hall Exploration & Admission Enquiry */}
            <div className="mt-3 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onExploreClick}
                className="group inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-[#D5E1EE] bg-[#F4F8FF] px-4 py-2.5 text-sm font-semibold text-[#29384C] transition-colors duration-200 hover:border-[#477BC4]/45 hover:bg-[#E4EDFA]/70 sm:px-5"
              >
                <span>Explore Study Halls</span>
                <ArrowRight
                  className="h-4 w-4 text-[#477BC4] transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={onEnquireClick}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#64748B] transition-colors duration-200 hover:border-[#477BC4]/45 hover:text-[#29384C] sm:px-5"
              >
                Enquire Now
              </button>
            </div>

            {/* Compact Integrated Statistics Strip */}
            <div
              aria-label="Library overview statistics"
              className="mt-8 border-t border-[#E3EAF2] pt-6"
            >
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-[#E3EAF2]">
                <div className="flex items-center gap-3 sm:pr-5">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]"
                    aria-hidden="true"
                  >
                    <Users className="h-4 w-4" />
                  </span>
                  <div>
                    <dd className="tabular-nums-jakarta text-xl font-bold text-[#29384C] leading-none sm:text-2xl">
                      <AnimatedCounter target={127} />
                    </dd>
                    <dt className="mt-1 text-xs font-medium text-[#64748B]">
                      Total Seats
                    </dt>
                  </div>
                </div>

                <div className="flex items-center gap-3 sm:px-5">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F8F5EF] text-[#477BC4]"
                    aria-hidden="true"
                  >
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div>
                    <dd className="tabular-nums-jakarta text-xl font-bold text-[#29384C] leading-none sm:text-2xl">
                      0<AnimatedCounter target={3} />
                    </dd>
                    <dt className="mt-1 text-xs font-medium text-[#64748B]">
                      Study Halls
                    </dt>
                  </div>
                </div>

                <div className="flex items-center gap-3 sm:pl-5">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]"
                    aria-hidden="true"
                  >
                    <Layers className="h-4 w-4" />
                  </span>
                  <div>
                    <dd className="text-sm font-semibold text-[#29384C] leading-tight">
                      Combined &amp; Separate
                    </dd>
                    <dt className="mt-0.5 text-xs font-medium text-[#64748B]">
                      Spaces
                    </dt>
                  </div>
                </div>
              </dl>
            </div>
          </motion.div>

          {/* Right Side (~52%): 5:4 Photograph with Soft Decorative Treatment */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="relative lg:col-span-6"
          >
            {/* Soft decorative background treatment */}
            <div
              className="pointer-events-none absolute -top-3 -right-3 h-40 w-40 rounded-[28px] bg-[#E4EDFA]/80 sm:h-52 sm:w-52"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-3 -left-3 h-32 w-44 rounded-[28px] bg-[#D8C5A5]/35"
              aria-hidden="true"
            />

            <figure className="relative z-10">
              <div className="overflow-hidden rounded-[22px] border border-[#E3EAF2] bg-[#FFFFFF] p-1.5 shadow-[0_20px_50px_rgba(41,56,76,0.1)]">
                <img
                  src={LIBRARY_IMAGES.hero.src}
                  alt={LIBRARY_IMAGES.hero.alt}
                  width={1200}
                  height={960}
                  fetchPriority="high"
                  decoding="async"
                  className="aspect-[5/4] max-h-[460px] w-full rounded-[17px] object-cover"
                />
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 px-1">
                <div className="inline-flex items-center gap-2 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#29384C] shadow-xs">
                  <span
                    className="h-2 w-2 rounded-full bg-[#477BC4]"
                    aria-hidden="true"
                  />
                  <span>3 Dedicated Study Halls</span>
                </div>

                {LIBRARY_IMAGES.hero.isIllustrative ? (
                  <figcaption className="text-xs text-[#64748B]">
                    Illustrative image.
                  </figcaption>
                ) : null}
              </div>
            </figure>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
