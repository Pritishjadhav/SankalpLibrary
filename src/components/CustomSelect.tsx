import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from '@headlessui/react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import type { ComponentType } from 'react';
import { cn } from '../utils/cn';

export interface SelectOptionItem {
  value: string;
  label: string;
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

interface CustomSelectProps {
  id?: string;
  labelId?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  options: readonly (string | SelectOptionItem)[];
  placeholder?: string;
  hasError?: boolean;
  describedBy?: string;
  compact?: boolean;
}

export function CustomSelect({
  id,
  labelId,
  value,
  onChange,
  onBlur,
  options,
  placeholder = 'Select an option',
  hasError = false,
  describedBy,
  compact = false,
}: CustomSelectProps) {
  const prefersReducedMotion = useReducedMotion();

  const normalized: SelectOptionItem[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt,
  );
  const selectedItem = normalized.find((item) => item.value === value);
  const SelectedIcon = selectedItem?.icon;

  return (
    <Listbox value={value} onChange={onChange}>
      {({ open }) => (
        <div className={cn('relative w-full', !compact && 'mt-1.5')}>
          <ListboxButton
            id={id}
            onBlur={onBlur}
            aria-labelledby={labelId}
            aria-invalid={hasError ? 'true' : 'false'}
            aria-describedby={describedBy}
            className={cn(
              'flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border bg-[#FFFFFF] px-3.5 text-left text-sm transition-all duration-150 focus:outline-none focus:ring-3',
              compact ? 'min-h-10 py-2' : 'min-h-[48px] py-2.5',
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
                  selectedItem
                    ? 'font-medium text-[#29384C]'
                    : 'text-[#64748B]/75',
                )}
              >
                {selectedItem ? selectedItem.label : placeholder}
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
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -5 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }
                }
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="absolute right-0 left-0 z-50 mt-1.5"
              >
                <ListboxOptions
                  static
                  className="max-h-[320px] w-full space-y-0.5 overflow-y-auto rounded-[13px] border border-[#E3EAF2] bg-[#FFFFFF] p-1.5 shadow-[0_14px_36px_rgba(41,56,76,0.12)] focus:outline-none [scrollbar-color:#CBD5E1_transparent] [scrollbar-width:thin]"
                >
                  {normalized.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <ListboxOption
                        key={opt.value || '__empty__'}
                        value={opt.value}
                        className={({ focus, selected }) =>
                          cn(
                            'flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-[9px] px-3 py-2 text-sm transition-colors duration-150 select-none',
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
                            <span className="flex min-w-0 items-center gap-2.5">
                              {Icon ? (
                                <Icon
                                  className="h-4 w-4 shrink-0 text-[#477BC4]"
                                  aria-hidden={true}
                                />
                              ) : null}
                              <span className="truncate">{opt.label}</span>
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
