import { ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { LIBRARY_CONFIG } from '../config/library';
import { AmbientBackground } from './AmbientBackground';
import { BrandLogo } from './BrandLogo';

const CURRENT_YEAR = new Date().getFullYear();

export function Footer() {
  const currentYear = CURRENT_YEAR;
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const isHomePage = location.pathname === '/';

  const handleSectionNavigation = (sectionId: string) => {
    if (isHomePage) {
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
        return;
      }
    }
    navigate(`/#${sectionId}`);
  };

  return (
    <footer className="relative overflow-hidden border-t border-[#E3EAF2] bg-[#F4F8FF] text-[#29384C]">
      <AmbientBackground variant="footer" />
      <div className="relative z-10 mx-auto max-w-[1280px] px-4 pt-10 pb-24 sm:px-6 sm:pt-12 sm:pb-14 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-12 lg:gap-10">
          {/* Brand & Refined Admission Action */}
          <div className="lg:col-span-4">
            <Link
              to="/"
              onClick={(e) => {
                if (isHomePage) {
                  e.preventDefault();
                  handleSectionNavigation('home');
                }
              }}
              aria-label="Sankalp Library Home"
            >
              <BrandLogo showLocation variant="footer" />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#64748B]">
              {LIBRARY_CONFIG.brand.tagline}
            </p>
            <button
              type="button"
              onClick={() => handleSectionNavigation('enquiry')}
              className="group mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#477BC4] shadow-xs transition-colors hover:border-[#477BC4]/40 hover:bg-[#E4EDFA]/50"
            >
              <span>Enquire for Admission</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Navigation Links — Desktop List / Mobile Accordion */}
          <div className="lg:col-span-2">
            <div className="hidden md:block">
              <h3 className="text-sm font-semibold text-[#29384C]">
                Navigation
              </h3>
              <ul className="mt-3.5 space-y-2 text-sm">
                {LIBRARY_CONFIG.navItems.map((item) => (
                  <li key={item.sectionId}>
                    <button
                      type="button"
                      onClick={() => handleSectionNavigation(item.sectionId)}
                      className="cursor-pointer text-[#64748B] transition-colors hover:text-[#477BC4]"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <details className="sankalp-accordion group border-b border-[#E3EAF2] pb-3 md:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-sm font-semibold text-[#29384C]">
                <span>Navigation</span>
                <ChevronDown
                  className="h-4 w-4 text-[#64748B] transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <ul className="mt-2 space-y-2 text-sm">
                {LIBRARY_CONFIG.navItems.map((item) => (
                  <li key={item.sectionId}>
                    <button
                      type="button"
                      onClick={() => handleSectionNavigation(item.sectionId)}
                      className="cursor-pointer py-1 text-[#64748B] hover:text-[#477BC4]"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          </div>

          {/* Study Hall Links — Desktop List / Mobile Accordion */}
          <div className="lg:col-span-3">
            <div className="hidden md:block">
              <h3 className="text-sm font-semibold text-[#29384C]">
                Study Halls
              </h3>
              <ul className="mt-3.5 space-y-2 text-sm">
                {LIBRARY_CONFIG.halls.map((hall) => (
                  <li key={hall.id}>
                    <button
                      type="button"
                      onClick={() => handleSectionNavigation('halls')}
                      className="cursor-pointer text-left text-[#64748B] transition-colors hover:text-[#477BC4]"
                    >
                      {hall.name} ({hall.seatingCapacity} Seats)
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <details className="sankalp-accordion group border-b border-[#E3EAF2] pb-3 md:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-sm font-semibold text-[#29384C]">
                <span>Study Halls</span>
                <ChevronDown
                  className="h-4 w-4 text-[#64748B] transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <ul className="mt-2 space-y-2 text-sm">
                {LIBRARY_CONFIG.halls.map((hall) => (
                  <li key={hall.id}>
                    <button
                      type="button"
                      onClick={() => handleSectionNavigation('halls')}
                      className="cursor-pointer py-1 text-left text-[#64748B] hover:text-[#477BC4]"
                    >
                      {hall.name} ({hall.seatingCapacity} Seats)
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          </div>

          {/* Contact Information */}
          <div className="lg:col-span-3">
            <h3 className="text-sm font-semibold text-[#29384C]">Contact</h3>
            <div className="mt-3.5 space-y-2 text-sm text-[#64748B]">
              <p className="font-semibold text-[#29384C]">
                {LIBRARY_CONFIG.contact.person}
              </p>
              <p>
                <a
                  href={LIBRARY_CONFIG.contact.phoneHref}
                  className="tabular-nums-jakarta hover:text-[#477BC4]"
                >
                  {LIBRARY_CONFIG.contact.phoneDisplay}
                </a>
              </p>
              <p>
                <a
                  href={LIBRARY_CONFIG.contact.emailHref}
                  className="break-all hover:text-[#477BC4]"
                >
                  {LIBRARY_CONFIG.contact.email}
                </a>
              </p>
              <address className="pt-1 text-xs leading-relaxed not-italic text-[#64748B]">
                {LIBRARY_CONFIG.contact.fullAddress}
              </address>
            </div>
          </div>
        </div>

        {/* Bottom Legal Bar & Developer Identity Card */}
        <div className="mt-8 flex flex-col items-center justify-between gap-6 border-t border-[#E3EAF2] pt-6 lg:flex-row lg:items-center">
          <div className="flex flex-col items-center gap-2 text-center text-xs text-[#64748B] lg:items-start lg:text-left">
            <p>
              Copyright © {currentYear} {LIBRARY_CONFIG.brand.name}. All Rights
              Reserved.
            </p>
            <div className="flex items-center gap-5">
              <Link
                to="/privacy-policy"
                className="transition-colors hover:text-[#477BC4]"
              >
                Privacy Policy
              </Link>
              <Link
                to="/terms-and-conditions"
                className="transition-colors hover:text-[#477BC4]"
              >
                Terms &amp; Conditions
              </Link>
            </div>
          </div>

          <a
            href="https://www.pritishjadhav.in/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Designed & Developed by Mr. Pritish Navanath Jadhav, Full Stack Developer — View Portfolio (opens in a new tab)"
            className="group flex w-full max-w-md cursor-pointer items-center gap-4 rounded-2xl border border-[#D5E1EE] bg-[#FFFFFF] px-4 py-3 shadow-[0_4px_16px_-6px_rgba(41,56,76,0.09)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#477BC4]/50 hover:shadow-[0_10px_24px_-10px_rgba(71,123,196,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#477BC4] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F4F8FF] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:w-auto sm:max-w-none sm:rounded-full sm:py-2.5 sm:pl-3 sm:pr-6"
          >
            <img
              src="/pritish%20jadhav.jpeg"
              alt="Mr. Pritish Navanath Jadhav"
              loading="lazy"
              decoding="async"
              className="h-16 w-16 shrink-0 rounded-full border-2 border-[#E3EAF2] object-cover object-top transition-colors duration-200 group-hover:border-[#477BC4]/45 motion-reduce:transition-none sm:h-[68px] sm:w-[68px]"
            />
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#C2410C]">
                DESIGNED &amp; DEVELOPED BY
              </p>
              <p className="mt-0.5 font-serif text-base font-semibold leading-snug text-[#29384C] sm:whitespace-nowrap sm:text-[17px]">
                Mr. Pritish Navanath Jadhav
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span className="text-xs font-medium text-[#64748B]">
                  Full Stack Developer
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-semibold text-[#C2410C] transition-colors duration-200 group-hover:border-[#EA580C]/50 group-hover:bg-[#FFEDD5] group-hover:text-[#9A3412] motion-reduce:transition-none">
                  <span>View Portfolio</span>
                  <ArrowUpRight
                    className="h-3 w-3 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </div>
          </a>
        </div>
      </div>
    </footer>
  );
}
