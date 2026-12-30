import { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { AboutSection } from '../components/sections/AboutSection';
import { ContactSection } from '../components/sections/ContactSection';
import { EnquirySection } from '../components/sections/EnquirySection';
import { HallsSection } from '../components/sections/HallsSection';
import { HeroSection } from '../components/sections/HeroSection';
import { ServicesSection } from '../components/sections/ServicesSection';
import { LOGO_CONFIG } from '../config/images';
import { LIBRARY_CONFIG } from '../config/library';
import type { EnquiryServiceOption } from '../config/library';

export function HomePage() {
  const [selectedHallOption, setSelectedHallOption] = useState<
    EnquiryServiceOption | ''
  >('');
  const prefersReducedMotion = useReducedMotion();

  const scrollToSection = (sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const handleSelectHall = (hallOption: EnquiryServiceOption) => {
    setSelectedHallOption(hallOption);
    scrollToSection('enquiry');
  };

  return (
    <>
      <HeroSection
        onExploreClick={() => scrollToSection('halls')}
        onEnquireClick={() => scrollToSection('enquiry')}
      />
      <AboutSection />
      <ServicesSection />
      <HallsSection onSelectHall={handleSelectHall} />
      <EnquirySection selectedHallOption={selectedHallOption} />
      <ContactSection />

      {/* Compact Branded Signature Band Above Footer */}
      <section
        aria-label="Sankalp Abhyasika Brand Signature"
        className="bg-gradient-to-b from-[#FFFFFF] to-[#F4F8FF] py-10 sm:py-12"
      >
        <div className="mx-auto flex max-w-[1280px] flex-col items-center px-4 text-center sm:px-6 lg:px-8">
          <img
            src={LOGO_CONFIG.src}
            alt={LOGO_CONFIG.alt}
            className="h-16 w-16 object-contain sm:h-[72px] sm:w-[72px]"
            loading="lazy"
            decoding="async"
          />
          <h2
            className="mt-3 text-xl font-bold tracking-tight text-[#29384C] sm:text-2xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {LIBRARY_CONFIG.brand.name}
          </h2>
          <p className="mt-1 text-sm font-medium italic text-[#477BC4] sm:text-base">
            Your Space. Your Focus. Your Future.
          </p>
        </div>
      </section>
    </>
  );
}
