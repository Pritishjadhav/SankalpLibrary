import { ArrowRight, Users } from 'lucide-react';
import { LIBRARY_IMAGES } from '../../config/images';
import { LIBRARY_CONFIG } from '../../config/library';
import type { EnquiryServiceOption } from '../../config/library';
import { AmbientBackground } from '../AmbientBackground';
import { RevealSection } from '../MotionPrimitives';

interface HallsSectionProps {
  onSelectHall: (hallOption: EnquiryServiceOption) => void;
}

const HALL_SHORT_DESCRIPTIONS: Record<string, string> = {
  'hall-01': 'A shared study space for boys and girls.',
  'hall-02': 'A dedicated study space exclusively for boys.',
  'hall-03': 'A dedicated study space exclusively for girls.',
};

export function HallsSection({ onSelectHall }: HallsSectionProps) {
  return (
    <section
      id="halls"
      aria-labelledby="halls-heading"
      className="relative overflow-hidden border-b border-[#E3EAF2] bg-[#F4F8FF]/65"
    >
      <AmbientBackground variant="halls" />
      <div className="relative z-10 mx-auto max-w-[1280px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <RevealSection className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h2
              id="halls-heading"
              className="font-bold text-[#29384C]"
              style={{
                fontSize: 'clamp(1.75rem, 2.8vw, 2.5rem)',
                lineHeight: 1.18,
              }}
            >
              Explore Our <span className="text-[#477BC4]">Study Halls</span>
            </h2>
            <p className="mt-2.5 text-base text-[#64748B]">
              Choose a dedicated study environment that matches your study
              preference.
            </p>
          </div>
          <p className="text-xs font-medium text-[#64748B]">
            Illustrative images.
          </p>
        </RevealSection>

        {/* 3 Equal-Height Premium Photographic Cards */}
        <div className="mt-9 grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-7">
          {LIBRARY_CONFIG.halls.map((hall, index) => {
            const image = LIBRARY_IMAGES.halls[hall.id];
            return (
              <RevealSection
                key={hall.id}
                delay={index * 0.05}
                className="group flex h-full flex-col justify-between rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-5 shadow-[0_10px_30px_rgba(41,56,76,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-[#477BC4]/40 hover:shadow-[0_18px_40px_rgba(41,56,76,0.09)]"
              >
                <div>
                  <div className="overflow-hidden rounded-[14px] bg-[#F8F5EF]">
                    <img
                      src={image.src}
                      alt={image.alt}
                      width={800}
                      height={500}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[16/10] max-h-[240px] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="tabular-nums-jakarta text-xs font-bold tracking-wider text-[#477BC4] uppercase">
                      {hall.code}
                    </span>
                    <span className="rounded-lg bg-[#F4F8FF] px-2.5 py-1 text-xs font-medium text-[#29384C]">
                      {hall.availableFor}
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-[1.25rem] font-semibold text-[#29384C]">
                    {hall.name}
                  </h3>

                  <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
                    {HALL_SHORT_DESCRIPTIONS[hall.id] ?? hall.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#E3EAF2] pt-4">
                  <div className="flex items-center gap-2">
                    <Users
                      className="h-4 w-4 shrink-0 text-[#477BC4]"
                      aria-hidden="true"
                    />
                    <span className="tabular-nums-jakarta text-base font-bold text-[#29384C]">
                      {hall.seatingCapacity}{' '}
                      <span className="text-xs font-medium text-[#64748B]">
                        Seats
                      </span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectHall(hall.enquiryOption)}
                    className="group/btn inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#477BC4] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors duration-200 hover:bg-[#3666AB]"
                  >
                    <span>Enquire Now</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </RevealSection>
            );
          })}
        </div>

        {/* Attractive Compact Seating Capacity Summary */}
        <RevealSection className="mt-9 rounded-[20px] border border-[#E3EAF2] bg-gradient-to-r from-[#E4EDFA]/70 via-[#F4F8FF] to-[#F8F5EF]/70 p-6 sm:p-7">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="flex items-baseline gap-4">
              <span className="tabular-nums-jakarta text-4xl font-bold text-[#477BC4] sm:text-[2.75rem]">
                127
              </span>
              <div>
                <p className="text-base font-semibold text-[#29384C]">
                  Total Seating Capacity
                </p>
                <p className="text-xs text-[#64748B]">
                  Maximum hall capacity across three study halls (not live
                  availability).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#E3EAF2] pt-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-[#D5E0EE] sm:border-t-0 sm:pt-0">
              <div className="sm:pr-6">
                <p className="tabular-nums-jakarta text-xl font-bold text-[#29384C]">
                  60
                </p>
                <p className="text-xs font-medium text-[#64748B]">
                  Combined Hall
                </p>
              </div>
              <div className="sm:px-6">
                <p className="tabular-nums-jakarta text-xl font-bold text-[#29384C]">
                  33
                </p>
                <p className="text-xs font-medium text-[#64748B]">Boys Hall</p>
              </div>
              <div className="sm:pl-6">
                <p className="tabular-nums-jakarta text-xl font-bold text-[#29384C]">
                  34
                </p>
                <p className="text-xs font-medium text-[#64748B]">Girls Hall</p>
              </div>
            </div>
          </div>
        </RevealSection>
      </div>
    </section>
  );
}
