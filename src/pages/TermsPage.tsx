import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LIBRARY_CONFIG } from '../config/library';

export default function TermsPage() {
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
          Terms &amp; Conditions
        </h1>
        <p className="mt-2 text-sm text-[#596579]">
          Guidelines for using the {LIBRARY_CONFIG.brand.name} website and
          enquiring about admission
        </p>
      </header>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#596579] sm:text-base">
        <section>
          <h2 className="text-lg font-semibold text-[#263244]">
            1. Website Purpose &amp; Enquiries
          </h2>
          <p className="mt-2">
            This website provides information about {LIBRARY_CONFIG.brand.name},
            located at {LIBRARY_CONFIG.contact.fullAddress}, including its three
            dedicated study halls (Combined Study Hall, Boys Study Hall, and
            Girls Study Hall). Submitting an online enquiry does not constitute
            automatic admission or seat reservation; final admission and seat
            allocation are confirmed directly by library management.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-[#263244]">
            2. Seating Capacity Information
          </h2>
          <p className="mt-2">
            The seating capacities listed on this website (60 students in Hall
            01 Combined Study Hall, 33 students in Hall 02 Boys Study Hall, and
            34 students in Hall 03 Girls Study Hall, totaling 127 students)
            represent maximum hall capacity rather than live seat availability.
            Please enquire directly to confirm current seat availability.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-[#263244]">
            3. Study Environment &amp; Conduct
          </h2>
          <p className="mt-2">
            {LIBRARY_CONFIG.brand.name} is a dedicated, disciplined study space
            for academic and competitive examination preparation. Students
            admitted to any study hall are expected to maintain silence,
            respect separate hall designations, and preserve a peaceful learning
            environment for all members.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-[#263244]">
            4. Contact for Clarifications
          </h2>
          <p className="mt-2">
            For questions regarding admission, membership, or these terms,
            please reach out to {LIBRARY_CONFIG.contact.person} at{' '}
            <a
              href={LIBRARY_CONFIG.contact.phoneHref}
              className="font-medium text-[#3567A8] underline"
            >
              {LIBRARY_CONFIG.contact.phoneDisplay}
            </a>{' '}
            or{' '}
            <a
              href={LIBRARY_CONFIG.contact.emailHref}
              className="font-medium text-[#3567A8] underline"
            >
              {LIBRARY_CONFIG.contact.email}
            </a>
            .
          </p>
        </section>
      </div>
    </article>
  );
}
