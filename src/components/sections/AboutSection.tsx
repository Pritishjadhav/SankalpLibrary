import { BookOpen, Compass, ShieldCheck, Sparkles } from 'lucide-react';
import { LIBRARY_IMAGES, LOGO_CONFIG } from '../../config/images';
import { LIBRARY_CONFIG } from '../../config/library';
import { AmbientBackground } from '../AmbientBackground';
import { RevealSection } from '../MotionPrimitives';

const HIGHLIGHT_ICONS = [Sparkles, BookOpen, ShieldCheck, Compass];

export function AboutSection() {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="relative overflow-hidden border-b border-[#E3EAF2] bg-gradient-to-b from-[#F8F5EF]/80 to-[#F4F8FF]/70"
    >
      <AmbientBackground variant="about" />
      <div className="relative z-10 mx-auto max-w-[1280px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left: Professional 4:3 Study Environment Photograph */}
          <RevealSection className="lg:col-span-6">
            <figure className="relative">
              <div className="overflow-hidden rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-1.5 shadow-[0_16px_40px_rgba(41,56,76,0.08)]">
                <img
                  src={LIBRARY_IMAGES.about.src}
                  alt={LIBRARY_IMAGES.about.alt}
                  width={1000}
                  height={750}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] max-h-[360px] w-full rounded-[15px] object-cover"
                />
              </div>
              {LIBRARY_IMAGES.about.isIllustrative ? (
                <figcaption className="mt-2.5 text-right text-xs text-[#64748B]">
                  {LIBRARY_IMAGES.about.caption}
                </figcaption>
              ) : null}
            </figure>
          </RevealSection>

          {/* Right: Heading, Description & Refined 2-Column Highlights */}
          <RevealSection delay={0.08} className="lg:col-span-6">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="about-heading"
                className="font-bold text-[#29384C]"
                style={{
                  fontSize: 'clamp(1.75rem, 2.8vw, 2.5rem)',
                  lineHeight: 1.18,
                }}
              >
                An Environment Designed for{' '}
                <span className="text-[#477BC4]">Success.</span>
              </h2>
              <img
                src={LOGO_CONFIG.src}
                alt={LOGO_CONFIG.alt}
                className="hidden h-14 w-14 shrink-0 object-contain sm:block lg:h-16 lg:w-16"
                loading="lazy"
                decoding="async"
              />
            </div>

            <p className="mt-4 text-base leading-relaxed text-[#64748B]">
              Sankalp Abhyasika is a dedicated study space in Rajgurunagar,
              offering three study halls with a combined seating capacity of 127
              students. Our study spaces are designed to support academic
              preparation, competitive examinations and consistent learning.
            </p>

            {/* Refined 2-Column Highlight Arrangement */}
            <div className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {LIBRARY_CONFIG.aboutHighlights.map((item, idx) => {
                const Icon = HIGHLIGHT_ICONS[idx % HIGHLIGHT_ICONS.length];
                return (
                  <div
                    key={item}
                    className="flex items-center gap-3.5 rounded-2xl border border-[#E3EAF2] bg-[#FFFFFF] p-4 shadow-[0_4px_14px_rgba(41,56,76,0.03)] transition-colors duration-200 hover:border-[#477BC4]/40"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E4EDFA]/75 text-[#477BC4]"
                      aria-hidden="true"
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-sm font-semibold text-[#29384C]">
                      {item}
                    </span>
                  </div>
                );
              })}
            </div>
          </RevealSection>
        </div>
      </div>
    </section>
  );
}
