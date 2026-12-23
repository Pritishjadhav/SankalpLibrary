import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from '@headlessui/react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Armchair,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardList,
  MessageCircle,
  User,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { ENQUIRY_SERVICE_OPTIONS } from '../config/library';
import type { EnquiryServiceOption } from '../config/library';
import { cn } from '../utils/cn';

interface ServiceSelectProps {
  id: string;
  labelId: string;
  value: string;
  onChange: (value: EnquiryServiceOption) => void;
  onBlur: () => void;
  hasError?: boolean;
  describedBy?: string;
}

const SERVICE_ICONS: Record<
  EnquiryServiceOption,
  ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
> = {
  'General Library Enquiry': BookOpen,
  'Hall 1 – Combined Study Hall': Users,
  'Hall 2 – Boys Study Hall': User,
  'Hall 3 – Girls Study Hall': UserRound,
  'Seat Availability Enquiry': Armchair,
  'Admission Enquiry': ClipboardList,
  'Membership & Fees Enquiry': Wallet,
  Other: MessageCircle,
};

export function ServiceSelect({
  id,
  labelId,
  value,
  onChange,
  onBlur,
  hasError = false,
  describedBy,
}: ServiceSelectProps) {
  const prefersReducedMotion = useReducedMotion();
  const SelectedIcon =
    value && value in SERVICE_ICONS
      ? SERVICE_ICONS[value as EnquiryServiceOption]
      : null;

  return (
    <Listbox
      value={value as EnquiryServiceOption}
      onChange={(next) => {
        if (next) onChange(next);
      }}
    >
      {({ open }) => (
        <div className="relative mt-1.5 w-full">
          <ListboxButton
            id={id}
            onBlur={onBlur}
            aria-labelledby={labelId}
            aria-required="true"
            aria-invalid={hasError ? 'true' : 'false'}
            aria-describedby={describedBy}
            className={cn(
              'flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border bg-[#FFFFFF] px-4 py-2.5 text-left text-sm transition-all duration-200 focus:outline-none focus:ring-3',
              hasError
                ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#FEE2E2]'
                : open
                  ? 'border-[#477BC4] ring-3 ring-[#E4EDFA]'
                  : 'border-[#E3EAF2] hover:border-[#477BC4]/55 focus:border-[#477BC4] focus:ring-[#E4EDFA]',
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              {SelectedIcon ? (
                <SelectedIcon
                  className="h-4 w-4 shrink-0 text-[#477BC4]"
                  aria-hidden={true}
                />
              ) : null}
              <span
                className={cn(
                  'truncate',
                  value ? 'font-medium text-[#29384C]' : 'text-[#64748B]/75',
                )}
              >
                {value || 'Choose a service or study hall'}
              </span>
            </span>

            <ChevronDown
              className={cn(
                'h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-200',
                open && 'rotate-180 text-[#477BC4]',
              )}
              aria-hidden={true}
            />
          </ListboxButton>

          <AnimatePresence>
            {open ? (
              <motion.div
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }
                }
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="absolute right-0 left-0 z-50 mt-1.5"
              >
                <ListboxOptions
                  static
                  className="max-h-[380px] w-full space-y-0.5 overflow-y-auto rounded-[14px] border border-[#E3EAF2] bg-[#FFFFFF] p-2 shadow-[0_14px_36px_rgba(41,56,76,0.11)] focus:outline-none [scrollbar-color:#CBD5E1_transparent] [scrollbar-width:thin]"
                >
                {ENQUIRY_SERVICE_OPTIONS.map((option) => {
                  const Icon = SERVICE_ICONS[option];
                  return (
                    <ListboxOption
                      key={option}
                      value={option}
                      className={({ focus, selected }) =>
                        cn(
                          'flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3 py-2 text-sm transition-colors duration-150 select-none',
                          selected
                            ? 'bg-[#E4EDFA]/70 font-semibold text-[#29384C]'
                            : focus
                              ? 'bg-[#F4F8FF] text-[#29384C]'
                              : 'text-[#29384C]',
                        )
                      }
                    >
                      {({ selected }) => (
                        <>
                          <span className="flex min-w-0 items-center gap-3">
                            <Icon
                              className="h-4 w-4 shrink-0 text-[#477BC4]"
                              aria-hidden={true}
                            />
                            <span className="truncate">{option}</span>
                          </span>
                          {selected ? (
                            <Check
                              className="h-4 w-4 shrink-0 text-[#477BC4]"
                              aria-hidden={true}
                            />
                          ) : null}
                        </>
                      )}
                    </ListboxOption>
                  );
                })}
                </ListboxOptions>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      )}
    </Listbox>
  );
}
