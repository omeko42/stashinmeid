'use client';

import { useTranslations } from 'next-intl';
import {
  Landmark,
  LayoutDashboard,
  Plus,
  Users,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { NavTab } from './Sidebar';
import type { SocialSub } from '@/components/tabs/SocialTab';
import type { AdminSection, PersonalSection } from '@/components/tabs/SettingsTab';

interface BottomNavProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  canEdit: boolean;
  /** Tombol "+" utama: membuka menu pilihan catat (anggaran/arus kas/aset). */
  onAddMenu: () => void;
  /** Dipertahankan untuk kompatibilitas pemanggil; sub-nav Sosial & Pengaturan kini ada di header halaman agar BottomNav selalu stabil 5 slot. */
  socialSub?: SocialSub;
  onSocialSubChange?: (sub: SocialSub) => void;
  onSocialQuickAction?: () => void;
  socialPendingBadge?: number;
  settingsAdminMode?: boolean;
  settingsPersonalSection?: PersonalSection;
  onSettingsPersonalChange?: (section: PersonalSection) => void;
  settingsAdminSection?: AdminSection;
  onSettingsAdminChange?: (section: AdminSection) => void;
}

/**
 * Bottom navigation mobile & tablet — selalu stabil 5 slot lega
 * (Ringkasan · Saldo · + · Pinjaman · Sosial) dengan target sentuh nyaman
 * dan indikator aktif lembut, tanpa berdesakan 7 ikon di layar sempit.
 */
export function BottomNav({
  activeTab,
  onNavigate,
  canEdit,
  onAddMenu,
  socialPendingBadge = 0,
}: BottomNavProps) {
  const t = useTranslations();
  const tNav = useTranslations('nav');

  const left: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'overview',
      label: tNav('overview'),
      icon: <LayoutDashboard className="size-[19px]" />,
    },
    {
      id: 'saldo',
      label: tNav('saldo'),
      icon: <Wallet className="size-[19px]" />,
    },
  ];

  const right: {
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'debts',
      label: tNav('debts'),
      icon: <Landmark className="size-[19px]" />,
    },
    {
      id: 'social',
      label: tNav('sosial'),
      icon: <Users className="size-[19px]" />,
      badge: socialPendingBadge,
    },
  ];

  const renderItem = (item: {
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }) => {
    const active = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onNavigate(item.id)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 transition-colors active:scale-95',
          active
            ? 'text-[var(--brand)]'
            : 'text-[var(--text-faint)] hover:text-[var(--text-muted)]'
        )}
      >
        {active && (
          <span
            className="absolute top-0 h-[2.5px] w-6 rounded-full bg-[var(--brand)]"
            aria-hidden
          />
        )}
        <span className="relative">
          {item.icon}
          {item.badge && item.badge > 0 ? (
            <span className="tnum absolute -right-2 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--out)] px-1 text-[8.5px] font-bold text-white">
              {item.badge > 9 ? '9+' : item.badge}
            </span>
          ) : null}
        </span>
        <span
          className={cn(
            'max-w-full truncate text-[10px] leading-tight',
            active ? 'font-semibold' : 'font-medium'
          )}
        >
          {item.label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label={t('nav.openMenu')}
      className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-1 border-t border-[var(--line)] bg-[var(--surface-1)] px-2 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] [backface-visibility:hidden] [transform:translate3d(0,0,0)] [will-change:transform] lg:hidden"
    >
      {left.map(renderItem)}

      {canEdit && (
        <button
          type="button"
          onClick={onAddMenu}
          aria-label={t('quickAdd.title')}
          title={t('quickAdd.title')}
          className="mx-1 flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand)] text-[var(--brand-contrast)] shadow-[var(--shadow-md)] transition hover:bg-[var(--brand-hover)] active:scale-95"
        >
          <Plus className="size-5 stroke-[2.25]" />
        </button>
      )}

      {right.map(renderItem)}
    </nav>
  );
}
