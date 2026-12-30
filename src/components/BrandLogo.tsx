import { LOGO_CONFIG } from '../config/images';
import { LIBRARY_CONFIG } from '../config/library';
import { cn } from '../utils/cn';

interface BrandLogoProps {
  className?: string;
  showLocation?: boolean;
  variant?: 'header' | 'drawer' | 'footer';
}

const LOGO_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['variant']>, string> =
  {
    header: 'h-10 sm:h-11 lg:h-[50px]',
    drawer: 'h-10 sm:h-11',
    footer: 'h-14 sm:h-[60px]',
  };

export function BrandLogo({
  className,
  showLocation = false,
  variant = 'header',
}: BrandLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-3', className)}>
      <img
        src={LOGO_CONFIG.src}
        alt={LOGO_CONFIG.alt}
        className={cn(
          'w-auto shrink-0 object-contain',
          LOGO_SIZE_CLASSES[variant],
        )}
        decoding="async"
      />

      <span className="flex flex-col text-left">
        <span
          className="text-[1rem] font-bold tracking-tight whitespace-nowrap text-[#29384C] leading-none sm:text-[1.15rem]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {LIBRARY_CONFIG.brand.name}
        </span>
        {showLocation ? (
          <span className="mt-1 text-[11px] font-medium text-[#64748B] leading-none">
            Rajgurunagar
          </span>
        ) : null}
      </span>
    </span>
  );
}
