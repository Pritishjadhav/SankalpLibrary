import { LIBRARY_CONFIG } from '../config/library';
import { DeveloperIdentityCard } from './DeveloperIdentityCard';

const CURRENT_YEAR = new Date().getFullYear();

export function DashboardFooter() {
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pb-6 sm:px-6 lg:px-8">
      <div className="flex flex-col items-center justify-between gap-4 border-t border-[#E3EAF2] pt-5 lg:flex-row lg:items-center">
        <p className="text-center text-xs text-[#64748B] lg:text-left">
          Copyright © {CURRENT_YEAR} {LIBRARY_CONFIG.brand.name}. All Rights
          Reserved.
        </p>

        <div className="flex w-full justify-center lg:w-auto lg:justify-end">
          <DeveloperIdentityCard />
        </div>
      </div>
    </footer>
  );
}
