import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LIBRARY_CONFIG } from '../config/library';

export default function PrivacyPolicyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm font-medium text-[#3567A8] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Home</span>
      </Link>

      <header className="mt-6 border-b border-[#E5E7EB] pb-6">
        <h1
          className="font-semibold text-[#263244]"
          style={{ fontSize: 'clamp(1.75rem, 3vw, 2.35rem)' }}
        >
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-[#596579]">
          Effective for {LIBRARY_CONFIG.brand.name}, Rajgurunagar
        </p>
      </header>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#596579] sm:text-base">
        <section>
          <h2 className="text-lg font-semibold text-[#263244]">
            1. Information We Collect
          </h2>
          <p className="mt-2">
            When you submit an enquiry through the {LIBRARY_CONFIG.brand.name}{' '}
            website, we collect only the details you voluntarily provide: your
            full name, email address, mobile number, selected study hall or
            service option, and any optional message you include.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-[#263244]">
            2. How We Use Your Information
          </h2>
          <p className="mt-2">
            Your enquiry details are transmitted securely to our library
            administration email ({LIBRARY_CONFIG.contact.email}) solely to
            respond to your admission, seat availability, or general library
            questions. We do not sell, rent, or share your contact details with
            third-party marketers.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-[#263244]">
            3. Embedded Services &amp; External Links
          </h2>
          <p className="mt-2">
            Our website includes an embedded Google Map to display our location
            in Rajgurunagar and direct links to call, email, or message via
            WhatsApp. Interacting with Google Maps or WhatsApp is governed by
            their respective privacy policies.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-[#263244]">
            4. Data Security &amp; Contact
          </h2>
          <p className="mt-2">
            We apply server-side validation, rate limiting, and input
            sanitization to protect enquiry submissions. If you wish to update
            or request removal of enquiry details you previously submitted,
            please contact {LIBRARY_CONFIG.contact.person} at{' '}
            <a
              href={LIBRARY_CONFIG.contact.emailHref}
              className="font-medium text-[#3567A8] underline"
            >
              {LIBRARY_CONFIG.contact.email}
            </a>{' '}
            or{' '}
            <a
              href={LIBRARY_CONFIG.contact.phoneHref}
              className="font-medium text-[#3567A8] underline"
            >
              {LIBRARY_CONFIG.contact.phoneDisplay}
            </a>
            .
          </p>
        </section>
      </div>
    </article>
  );
}
