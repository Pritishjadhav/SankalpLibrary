import {
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { LIBRARY_CONFIG } from '../../config/library';
import type { LibraryService } from '../../config/library';
import { cn } from '../../utils/cn';
import { AmbientBackground } from '../AmbientBackground';
import { RevealSection } from '../MotionPrimitives';

function ServiceIcon({ name }: { name: LibraryService['iconName'] }) {
  const iconClass = 'h-5 w-5 text-[#477BC4]';
  switch (name) {
    case 'book-open':
      return <BookOpen className={iconClass} aria-hidden="true" />;
    case 'users':
      return <Users className={iconClass} aria-hidden="true" />;
    case 'user-check':
      return <UserCheck className={iconClass} aria-hidden="true" />;
    case 'shield-check':
      return <ShieldCheck className={iconClass} aria-hidden="true" />;
    case 'graduation-cap':
      return <GraduationCap className={iconClass} aria-hidden="true" />;
    case 'clipboard-check':
      return <ClipboardCheck className={iconClass} aria-hidden="true" />;
  }
}

const CARD_TONES = [
  'bg-[#FFFFFF]',
  'bg-[#F4F8FF]/55',
  'bg-[#FFFFFF]',
  'bg-[#F8F5EF]/60',
  'bg-[#FFFFFF]',
  'bg-[#F4F8FF]/55',
];

export function ServicesSection() {
  return (
    <section
      id="services"
      aria-labelledby="services-heading"
      className="relative overflow-hidden border-b border-[#E3EAF2] bg-[#FFFFFF]"
    >
      <AmbientBackground variant="services" />
      <div className="relative z-10 mx-auto max-w-[1280px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <RevealSection className="max-w-2xl">
          <h2
            id="services-heading"
            className="font-bold text-[#29384C]"
            style={{
              fontSize: 'clamp(1.75rem, 2.8vw, 2.5rem)',
              lineHeight: 1.18,
            }}
          >
            Study Spaces That Suit{' '}
            <span className="text-[#477BC4]">Your Goals.</span>
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#64748B]">
            Thoughtfully organized study halls and admission support tailored
            for daily academic focus and competitive exam preparation.
          </p>
        </RevealSection>

        {/* 3-Column x 2-Row Premium Service Cards */}
        <div className="mt-9 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {LIBRARY_CONFIG.services.map((service, index) => (
            <RevealSection
              key={service.id}
              delay={index * 0.04}
              className={cn(
                'group rounded-[18px] border border-[#E3EAF2] p-6 shadow-[0_6px_20px_rgba(41,56,76,0.03)] transition-all duration-200 hover:-translate-y-1 hover:border-[#477BC4]/40 hover:shadow-[0_14px_32px_rgba(41,56,76,0.07)]',
                CARD_TONES[index % CARD_TONES.length],
              )}
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E4EDFA]/75 transition-colors duration-200 group-hover:bg-[#E4EDFA]">
                <ServiceIcon name={service.iconName} />
              </div>
              <h3 className="mt-4 text-[1.1875rem] font-semibold text-[#29384C]">
                {service.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                {service.description}
              </p>
            </RevealSection>
          ))}
        </div>
      </div>
    </section>
  );
}
