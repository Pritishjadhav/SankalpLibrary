import { useState } from 'react';
import { ShieldCheck, User } from 'lucide-react';
import { cn } from '../utils/cn';

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  isAdmin?: boolean;
  shape?: 'circle' | 'rounded';
  sizeClass?: string;
  iconClass?: string;
  className?: string;
}

function getInitials(name?: string | null): string {
  if (!name) return '';
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  src,
  name,
  isAdmin = false,
  shape = 'circle',
  sizeClass = 'h-10 w-10',
  iconClass = 'h-5 w-5',
  className,
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src && src !== failedSrc);
  const initials = getInitials(name);
  const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded-2xl';

  return (
    <span
      className={cn(
        'relative inline-flex aspect-square shrink-0 items-center justify-center overflow-hidden border border-[#E3EAF2] bg-[#F4F8FF] text-[#477BC4]',
        sizeClass,
        radiusClass,
        className,
      )}
    >
      {showImage ? (
        <img
          src={src!}
          alt={name || 'Profile photograph'}
          onError={() => setFailedSrc(src ?? null)}
          className="block h-full w-full object-cover object-center"
        />
      ) : initials ? (
        <span className="text-xs font-bold tracking-wide text-[#477BC4] select-none">
          {initials}
        </span>
      ) : isAdmin ? (
        <ShieldCheck className={iconClass} aria-hidden="true" />
      ) : (
        <User className={iconClass} aria-hidden="true" />
      )}
    </span>
  );
}
