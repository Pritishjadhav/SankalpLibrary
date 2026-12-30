import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';

export default function LoginSelectionPage() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#F4F8FF] via-[#FFFFFF] to-[#F8F5EF] px-4 py-8 text-[#29384C]">
      {/* Subtle Ambient Light-Theme Background Elements */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <motion.div
          animate={
            prefersReducedMotion
              ? undefined
              : { x: [0, 14, 0], y: [0, -10, 0] }
          }
          transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-[#E4EDFA]/70 blur-3xl"
        />
        <motion.div
          animate={
            prefersReducedMotion
              ? undefined
              : { x: [0, -12, 0], y: [0, 12, 0] }
          }
          transition={{ duration: 28, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-[#F1EDFA]/70 blur-3xl"
        />
      </div>

      {/* Centered Portal Selection Container */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center"
      >
        <Link
          to="/"
          className="mb-5 inline-flex rounded-xl focus-visible:outline-2 focus-visible:outline-[#477BC4]"
          aria-label="Sankalp Abhyasika Home"
        >
          <BrandLogo showLocation />
        </Link>

        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-[#29384C] sm:text-3xl">
            Welcome to Sankalp Abhyasika
          </h1>
          <p className="mt-2 text-sm text-[#64748B] sm:text-base">
            Select your login portal to continue.
          </p>
        </div>

        {/* Equal-Height Login Cards: Side-by-side on desktop/tablet, stacked on mobile */}
        <div className="mt-7 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          {/* Student Login Card */}
          <Link
            to="/student/login"
            className="group flex h-full flex-col justify-between rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_10px_30px_rgba(41,56,76,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#477BC4]/50 hover:shadow-[0_16px_38px_rgba(71,123,196,0.12)] focus-visible:outline-2 focus-visible:outline-[#477BC4] motion-reduce:hover:translate-y-0"
          >
            <div>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D4E2F4] bg-[#F4F8FF] text-[#477BC4] transition-colors group-hover:bg-[#E4EDFA]">
                <GraduationCap className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-lg font-bold text-[#29384C]">
                Student Login
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
                Manage your study cabin, membership and bookings.
              </p>
            </div>

            <span className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2.5 text-sm font-semibold text-white transition-colors group-hover:bg-[#3666AB]">
              <span>Continue as Student</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          </Link>

          {/* Admin Login Card */}
          <Link
            to="/admin/login"
            className="group flex h-full flex-col justify-between rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-6 shadow-[0_10px_30px_rgba(41,56,76,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#477BC4]/50 hover:shadow-[0_16px_38px_rgba(71,123,196,0.12)] focus-visible:outline-2 focus-visible:outline-[#477BC4] motion-reduce:hover:translate-y-0"
          >
            <div>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#EAE2D3] bg-[#F8F5EF] text-[#477BC4] transition-colors group-hover:bg-[#F1ECE1]">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-lg font-bold text-[#29384C]">
                Admin Login
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
                Manage students, bookings and library operations.
              </p>
            </div>

            <span className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4E2F4] bg-[#F4F8FF] px-4 py-2.5 text-sm font-semibold text-[#477BC4] transition-colors group-hover:bg-[#477BC4] group-hover:text-white">
              <span>Continue as Admin</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          </Link>
        </div>

        {/* Back to Home Link */}
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#64748B] transition-colors hover:text-[#477BC4]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </motion.div>
    </div>
  );
}
