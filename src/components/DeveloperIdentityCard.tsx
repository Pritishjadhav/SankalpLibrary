import { ArrowUpRight } from 'lucide-react';

export function DeveloperIdentityCard() {
  return (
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
  );
}
