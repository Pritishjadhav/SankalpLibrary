import { useEffect, useRef } from 'react';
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
  dense?: boolean;
  noTruncate?: boolean;
  autoScrollSelected?: boolean;
  menuClassName?: string;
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
  dense = false,
  noTruncate = false,
  autoScrollSelected = false,
  menuClassName,
}: CustomSelectProps) {
  const prefersReducedMotion = useReducedMotion();
  const optionsListRef = useRef<HTMLDivElement>(null);

  const normalized: SelectOptionItem[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt,
  );
  const selectedItem = normalized.find((item) => item.value === value);
  const SelectedIcon = selectedItem?.icon;

  return (
    <Listbox value={value} onChange={onChange}>
      {({ open }) => (
        <SelectInner
          open={open}
          id={id}
          labelId={labelId}
          onBlur={onBlur}
          hasError={hasError}
          describedBy={describedBy}
          compact={compact}
          dense={dense}
          noTruncate={noTruncate}
          autoScrollSelected={autoScrollSelected}
          menuClassName={menuClassName}
          optionsListRef={optionsListRef}
          prefersReducedMotion={Boolean(prefersReducedMotion)}
          normalized={normalized}
          selectedItem={selectedItem}
          SelectedIcon={SelectedIcon}
          placeholder={placeholder}
        />
      )}
    </Listbox>
  );
}

function SelectInner({
  open,
  id,
  labelId,
  onBlur,
  hasError,
  describedBy,
  compact,
  dense,
  noTruncate,
  autoScrollSelected,
  menuClassName,
  optionsListRef,
  prefersReducedMotion,
  normalized,
  selectedItem,
  SelectedIcon,
  placeholder,
}: {
  open: boolean;
  id?: string;
  labelId?: string;
  onBlur?: () => void;
  hasError: boolean;
  describedBy?: string;
  compact: boolean;
  dense: boolean;
  noTruncate: boolean;
  autoScrollSelected: boolean;
  menuClassName?: string;
  optionsListRef: React.RefObject<HTMLDivElement | null>;
  prefersReducedMotion: boolean;
  normalized: SelectOptionItem[];
  selectedItem?: SelectOptionItem;
  SelectedIcon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  placeholder: string;
}) {
  useEffect(() => {
    if (!open || !autoScrollSelected) return;
    const raf = requestAnimationFrame(() => {
      const container = optionsListRef.current;
      if (!container) return;
      const selectedEl = container.querySelector<HTMLElement>(
        '[data-selected="true"]',
      );
      if (selectedEl) {
        selectedEl.scrollIntoView({ block: 'center' });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [open, autoScrollSelected, optionsListRef]);

  return (
    <div className={cn('relative w-full', !compact && 'mt-1.5')}>
      <ListboxButton
        id={id}
        onBlur={onBlur}
        aria-labelledby={labelId}
        aria-invalid={hasError ? 'true' : 'false'}
        aria-describedby={describedBy}
        className={cn(
          'flex w-full cursor-pointer items-center justify-between rounded-xl border bg-[#FFFFFF] text-left text-sm transition-all duration-150 focus:outline-none focus:ring-3',
          dense ? 'gap-1.5 px-2.5' : 'gap-2.5 px-3.5',
          compact ? 'min-h-[42px] py-2' : 'min-h-[48px] py-2.5',
          hasError
            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#FEE2E2]'
            : open
              ? 'border-[#477BC4] ring-3 ring-[#E4EDFA]'
              : 'border-[#E3EAF2] hover:border-[#477BC4]/55 focus:border-[#477BC4] focus:ring-[#E4EDFA]',
        )}
      >
        <span
          className={cn(
            'flex min-w-0 items-center',
            dense ? 'gap-1.5' : 'gap-2.5',
          )}
        >
          {SelectedIcon ? (
            <SelectedIcon
              className="h-4 w-4 shrink-0 text-[#477BC4]"
              aria-hidden={true}
            />
          ) : null}
          <span
            className={cn(
              noTruncate ? 'whitespace-nowrap' : 'truncate',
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
            className={cn('absolute left-0 z-50 mt-1.5 w-full', menuClassName)}
          >
            <ListboxOptions
              ref={optionsListRef}
              static
              className="max-h-[260px] w-full space-y-0.5 overflow-y-auto rounded-[13px] border border-[#E3EAF2] bg-[#FFFFFF] p-1.5 shadow-[0_14px_36px_rgba(41,56,76,0.12)] focus:outline-none [scrollbar-color:#CBD5E1_transparent] [scrollbar-width:thin]"
            >
              {normalized.map((opt) => {
                const Icon = opt.icon;
                return (
                  <ListboxOption
                    key={opt.value || '__empty__'}
                    value={opt.value}
                    className={({ focus, selected }) =>
                      cn(
                        'flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2 rounded-[9px] text-sm transition-colors duration-150 select-none',
                        dense ? 'px-2.5 py-1.5' : 'px-3 py-2',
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
                        <span
                          className={cn(
                            'flex min-w-0 items-center',
                            dense ? 'gap-1.5' : 'gap-2.5',
                          )}
                        >
                          {Icon ? (
                            <Icon
                              className="h-4 w-4 shrink-0 text-[#477BC4]"
                              aria-hidden={true}
                            />
                          ) : null}
                          <span
                            className={
                              noTruncate ? 'whitespace-nowrap' : 'truncate'
                            }
                          >
                            {opt.label}
                          </span>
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
  );
}
