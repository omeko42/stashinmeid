'use client';

import { useId, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

/**
 * Segmented control dengan indikator pill bergeser mulus (spring physics),
 * dukungan ikon opsional, dan tinggi ternormalisasi (`h-9` untuk `sm`, `h-10` untuk `md`)
 * agar sejajar presisi dengan input pencarian, tombol filter, dan Button `sm`/`md`.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className,
  ariaLabel,
  compactLabelsOnMobile = false,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
  ariaLabel?: string;
  /** Sembunyikan label di layar sangat kecil bila opsi memiliki ikon (tetap tampil pada tab aktif). */
  compactLabelsOnMobile?: boolean;
}) {
  const layoutGroupId = useId();

  const wrapperHeights = {
    sm: 'h-9',
    md: 'h-10',
  } as const;

  const sizes = {
    sm: 'h-full px-2.5 text-[12px] gap-1.5',
    md: 'h-full px-3 text-[12px] gap-1.5',
  } as const;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex max-w-full items-center gap-0.5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-0.5',
        wrapperHeights[size],
        className
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        const hideLabelMobile = compactLabelsOnMobile && Boolean(option.icon) && !active;
        return (
          <button
            key={option.value}
            role="tab"
            aria-selected={active}
            aria-label={option.label}
            title={option.label}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex items-center justify-center rounded-[8px] font-semibold whitespace-nowrap transition-colors duration-150',
              sizes[size],
              active
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            )}
          >
            {active && (
              <motion.span
                layoutId={`segmented-pill-${layoutGroupId}`}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-[8px] bg-[var(--surface-1)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--line)]/70"
                aria-hidden
              />
            )}
            {option.icon && (
              <span
                className={cn(
                  'relative z-10 shrink-0 transition-colors',
                  active ? 'text-[var(--brand)]' : 'text-[var(--text-faint)]'
                )}
                aria-hidden
              >
                {option.icon}
              </span>
            )}
            <span
              className={cn(
                'relative z-10',
                hideLabelMobile && 'hidden sm:inline'
              )}
            >
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
