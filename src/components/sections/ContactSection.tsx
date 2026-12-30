import {
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  User,
} from 'lucide-react';
import { LIBRARY_CONFIG } from '../../config/library';
import { AmbientBackground } from '../AmbientBackground';
import { RevealSection } from '../MotionPrimitives';

export function ContactSection() {
  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      className="relative overflow-hidden border-b border-[#E3EAF2] bg-gradient-to-b from-[#F8F5EF]/75 to-[#F4F8FF]/55"
    >
      <AmbientBackground variant="contact" />
      <div className="relative z-10 mx-auto max-w-[1280px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Contact Info + Balanced 2x2 Action Grid */}
          <RevealSection className="lg:col-span-5">
            <h2
              id="contact-heading"
              className="font-bold text-[#29384C]"
              style={{
                fontSize: 'clamp(1.75rem, 2.8vw, 2.5rem)',
                lineHeight: 1.18,
              }}
            >
              Visit Us in{' '}
              <span className="text-[#477BC4]">Rajgurunagar</span>
            </h2>
            <p className="mt-2.5 text-base text-[#64748B]">
              {LIBRARY_CONFIG.brand.name} is conveniently located at Vision
              Academy, Wada Road, opposite K.T.E.S. School, Rajgurunagar.
            </p>

            <div className="mt-6 space-y-4">
              <div className="flex items-start gap-3.5">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]"
                  aria-hidden="true"
                >
                  <User className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    Contact Person
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#29384C]">
                    {LIBRARY_CONFIG.contact.person}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]"
                  aria-hidden="true"
                >
                  <Phone className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Mobile</p>
                  <a
                    href={LIBRARY_CONFIG.contact.phoneHref}
                    className="tabular-nums-jakarta mt-0.5 inline-block text-sm font-semibold text-[#29384C] hover:text-[#477BC4]"
                  >
                    {LIBRARY_CONFIG.contact.phoneDisplay}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]"
                  aria-hidden="true"
                >
                  <Mail className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Email</p>
                  <a
                    href={LIBRARY_CONFIG.contact.emailHref}
                    className="mt-0.5 inline-block break-all text-sm font-semibold text-[#29384C] hover:text-[#477BC4]"
                  >
                    {LIBRARY_CONFIG.contact.email}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E4EDFA] text-[#477BC4]"
                  aria-hidden="true"
                >
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Address</p>
                  <address className="mt-0.5 text-sm leading-relaxed not-italic text-[#29384C]">
                    <span className="block font-semibold text-[#29384C]">
                      {LIBRARY_CONFIG.contact.addressHeading}
                    </span>
                    <span>{LIBRARY_CONFIG.contact.addressBody}</span>
                  </address>
                </div>
              </div>
            </div>

            {/* Balanced 2x2 Contact Actions Grid */}
            <div className="mt-7 grid grid-cols-2 gap-3">
              <a
                href={LIBRARY_CONFIG.contact.phoneHref}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#477BC4] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] shadow-[0_6px_16px_rgba(71,123,196,0.2)] transition-colors hover:bg-[#3666AB]"
              >
                <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Call Now</span>
              </a>

              <a
                href={LIBRARY_CONFIG.contact.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#29384C] transition-colors hover:border-[#16A34A]/45"
              >
                <MessageCircle
                  className="h-3.5 w-3.5 shrink-0 text-[#16A34A]"
                  aria-hidden="true"
                />
                <span>WhatsApp</span>
              </a>

              <a
                href={LIBRARY_CONFIG.contact.emailHref}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#29384C] transition-colors hover:border-[#477BC4]/45 hover:bg-[#F4F8FF]"
              >
                <Mail
                  className="h-3.5 w-3.5 shrink-0 text-[#477BC4]"
                  aria-hidden="true"
                />
                <span>Send Email</span>
              </a>

              <a
                href={LIBRARY_CONFIG.location.primaryMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#E3EAF2] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#29384C] transition-colors hover:border-[#477BC4]/45 hover:bg-[#F4F8FF]"
              >
                <ExternalLink
                  className="h-3.5 w-3.5 shrink-0 text-[#477BC4]"
                  aria-hidden="true"
                />
                <span>Get Directions</span>
              </a>
            </div>
          </RevealSection>

          {/* Right Column: Interactive Google Map (~420px height) */}
          <RevealSection delay={0.06} className="lg:col-span-7">
            <div className="overflow-hidden rounded-[20px] border border-[#E3EAF2] bg-[#FFFFFF] p-1.5 shadow-[0_16px_40px_rgba(41,56,76,0.08)]">
              <iframe
                title="Sankalp Abhyasika Location on Google Maps"
                src={LIBRARY_CONFIG.location.embedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
                className="h-[340px] w-full rounded-[15px] border-0 sm:h-[420px]"
              />
            </div>
          </RevealSection>
        </div>
      </div>
    </section>
  );
}
