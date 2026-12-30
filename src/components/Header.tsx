import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Phone, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LIBRARY_CONFIG } from '../config/library';
import { useActiveSection } from '../hooks/useActiveSection';
import { cn } from '../utils/cn';
import { BrandLogo } from './BrandLogo';
import { LoginMenu } from './LoginMenu';

export function Header() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = useActiveSection();
  const isHomePage = location.pathname === '/';

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const openDrawer = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
    }
    setDrawerOpen(true);
    requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open) return;

    if (prefersReducedMotion) {
      dialog.close();
      openBtnRef.current?.focus();
    } else {
      window.setTimeout(() => {
        if (dialog.open) {
          dialog.close();
        }
        openBtnRef.current?.focus();
      }, 240);
    }
  }, [prefersReducedMotion]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      event.preventDefault();
      closeDrawer();
    };

    dialog.addEventListener('cancel', handleCancel);
    return () => dialog.removeEventListener('cancel', handleCancel);
  }, [closeDrawer]);

  const handleNavClick = (sectionId: string) => {
    if (drawerOpen) {
      closeDrawer();
    }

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
    <>
      <header
        className={cn(
          'sticky top-0 z-40 w-full border-b bg-[#FFFFFF]/95 backdrop-blur-md transition-all duration-200',
          scrolled
            ? 'border-[#E3EAF2] shadow-[0_6px_24px_rgba(41,56,76,0.06)]'
            : 'border-[#E3EAF2]/80',
        )}
      >
        <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:h-[76px] lg:px-8">
          {/* Left: Brand Logo */}
          <Link
            to="/"
            onClick={(e) => {
              if (isHomePage) {
                e.preventDefault();
                handleNavClick('home');
              }
            }}
            className="inline-flex rounded-lg focus-visible:outline-2 focus-visible:outline-[#477BC4]"
            aria-label="Sankalp Abhyasika Home"
          >
            <BrandLogo showLocation />
          </Link>

          {/* Centre: Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 lg:flex"
          >
            {LIBRARY_CONFIG.navItems.map((item) => {
              const isActive = isHomePage && activeSection === item.sectionId;
              return (
                <button
                  key={item.sectionId}
                  type="button"
                  onClick={() => handleNavClick(item.sectionId)}
                  className={cn(
                    'relative cursor-pointer py-2 text-[15px] font-medium whitespace-nowrap transition-colors duration-200',
                    isActive
                      ? 'text-[#477BC4]'
                      : 'text-[#64748B] hover:text-[#29384C]',
                  )}
                  aria-current={isActive ? 'location' : undefined}
                >
                  {item.label}
                  {isActive ? (
                    <motion.span
                      layoutId="activeNavUnderline"
                      className="absolute right-0 bottom-0 left-0 h-[2.5px] rounded-full bg-[#477BC4]"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 430, damping: 35 }
                      }
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Right: Login Dropdown + Enquire Now + Mobile Hamburger */}
          <div className="flex items-center gap-2.5">
            <div className="hidden lg:block">
              <LoginMenu />
            </div>

            <button
              type="button"
              onClick={() => handleNavClick('enquiry')}
              className="group hidden cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] shadow-[0_6px_16px_rgba(71,123,196,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#3666AB] sm:inline-flex"
            >
              <span>Enquire Now</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <button
              ref={openBtnRef}
              type="button"
              onClick={() => (drawerOpen ? closeDrawer() : openDrawer())}
              aria-label={
                drawerOpen ? 'Close navigation menu' : 'Open navigation menu'
              }
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] text-[#29384C] transition-colors hover:bg-[#E4EDFA] lg:hidden"
            >
              <span className="relative flex h-4 w-5 flex-col justify-between">
                <span
                  className={cn(
                    'block h-[2px] w-full origin-center rounded-full bg-[#29384C] transition-transform duration-200',
                    drawerOpen && 'translate-y-[7px] rotate-45',
                  )}
                />
                <span
                  className={cn(
                    'block h-[2px] w-4/5 rounded-full bg-[#477BC4] transition-opacity duration-150',
                    drawerOpen && 'opacity-0',
                  )}
                />
                <span
                  className={cn(
                    'block h-[2px] w-full origin-center rounded-full bg-[#29384C] transition-transform duration-200',
                    drawerOpen && '-translate-y-[7px] -rotate-45',
                  )}
                />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Left-Side Sliding Navigation Drawer (<dialog> modal) */}
      <dialog
        ref={dialogRef}
        id="mobile-nav-drawer"
        aria-label="Mobile navigation"
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            closeDrawer();
          }
        }}
        className="sankalp-drawer m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0"
      >
        <AnimatePresence>
          {drawerOpen ? (
            <motion.div
              initial={prefersReducedMotion ? { x: 0 } : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? { x: 0 } : { x: '-100%' }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'tween', duration: 0.25, ease: [0.22, 1, 0.36, 1] }
              }
              className="flex h-full w-[78vw] max-w-[330px] flex-col justify-between border-r border-[#E3EAF2] bg-[#FFFFFF] px-5 py-5 shadow-2xl"
            >
              <div>
                <div className="flex items-center justify-between border-b border-[#E3EAF2] pb-4">
                  <Link
                    to="/"
                    onClick={() => closeDrawer()}
                    aria-label="Sankalp Abhyasika Home"
                  >
                    <BrandLogo showLocation />
                  </Link>
                  <button
                    ref={closeBtnRef}
                    type="button"
                    onClick={closeDrawer}
                    aria-label="Close navigation menu"
                    className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#E3EAF2] bg-[#F4F8FF] text-[#29384C] hover:bg-[#E4EDFA]"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>

                <nav aria-label="Mobile navigation links" className="mt-5">
                  <ul className="space-y-1">
                    {LIBRARY_CONFIG.navItems.map((item) => {
                      const isActive =
                        isHomePage && activeSection === item.sectionId;
                      return (
                        <li key={item.sectionId}>
                          <button
                            type="button"
                            onClick={() => handleNavClick(item.sectionId)}
                            className={cn(
                              'flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-3 text-left text-[15px] font-medium transition-colors',
                              isActive
                                ? 'bg-[#E4EDFA]/70 text-[#477BC4]'
                                : 'text-[#29384C] hover:bg-[#F4F8FF]',
                            )}
                            aria-current={isActive ? 'location' : undefined}
                          >
                            <span>{item.label}</span>
                            {isActive ? (
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-[#477BC4]"
                                aria-hidden="true"
                              />
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </nav>
              </div>

              <div className="space-y-3 border-t border-[#E3EAF2] pt-4">
                <a
                  href={LIBRARY_CONFIG.contact.phoneHref}
                  className="flex items-center gap-2.5 text-sm font-medium text-[#29384C] hover:text-[#477BC4]"
                >
                  <Phone
                    className="h-4 w-4 shrink-0 text-[#477BC4]"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums-jakarta">
                    {LIBRARY_CONFIG.contact.phoneDisplay}
                  </span>
                </a>

                <LoginMenu fullWidth onNavigate={closeDrawer} />

                <button
                  type="button"
                  onClick={() => handleNavClick('enquiry')}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-4 py-3 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#3666AB]"
                >
                  <span>Enquire Now</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </dialog>
    </>
  );
}
