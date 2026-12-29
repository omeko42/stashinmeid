'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useRouter } from '@/i18n/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useCurrency } from '@/components/ui/CurrencyContext';
import { useHotkey } from '@/hooks/useHotkey';
import { useCountUp } from '@/hooks/useCountUp';
import { useBudgets } from '@/hooks/useBudgets';
import { useKolega } from '@/hooks/useKolega';
import { useConnections } from '@/hooks/useConnections';
import { useAssets } from '@/hooks/useAssets';
import { CommandPalette, type CommandAction } from '@/components/shell/CommandPalette';
import { Sidebar, type NavTab } from '@/components/shell/Sidebar';
import { AnnouncementBar } from '@/components/shell/AnnouncementBar';
import {
  NAVIGATE_EVENT,
  NotificationModal,
} from '@/components/shell/NotificationBell';
import { useNotifications } from '@/hooks/useNotifications';
import { MobileHeader } from '@/components/shell/MobileHeader';
import { BottomNav } from '@/components/shell/BottomNav';
import {
  QuickAddSheet,
  initialQuickAddState,
  type QuickAddState,
} from '@/components/shell/QuickAddSheet';
import { OverviewTab } from '@/components/tabs/OverviewTab';
import { SaldoTab, type SaldoSub } from '@/components/tabs/SaldoTab';
import { DebtsTab, type DebtFormState } from '@/components/tabs/DebtsTab';
import {
  SettingsTab,
  type AdminSection,
  type PersonalSection,
} from '@/components/tabs/SettingsTab';
import { ProfileTab } from '@/components/tabs/ProfileTab';
import { FloatingQuickChat } from '@/components/shell/FloatingQuickChat';
import {
  KycModal,
  type KycVerificationStatus,
} from '@/components/profile/KycModal';
import {
  UsersTab,
  type CreateUserPayload,
  type ManagedUser,
  type SaveUserPayload,
} from '@/components/tabs/UsersTab';
import { SocialTab, type SocialSub } from '@/components/tabs/SocialTab';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { createClient } from '@/lib/supabase/client';
import type { Debt, Transaction, TransactionType, UserRole } from '@/types/finance';
import type { MembershipTier } from '@/lib/membership';
import {
  exportToCSV,
  exportToExcel,
  exportToPDF,
  exportToWord,
  parseCSVTransactions,
  type ExportReportOptions,
} from '@/lib/exportUtils';
import { useReceipts } from '@/hooks/useReceipts';
import { compressReceiptImage, formatFileBytes } from '@/lib/imageCompress';
import { budgetStatuses } from '@/lib/budget';
import {
  computeInstallmentFromInterest,
  nextDebtScheduleDate,
  parseDebtNotes,
  serializeDebtNotes,
} from '@/lib/debtMeta';
import { reportDbError } from '@/lib/dbErrors';
import { createDemoDebts, createDemoTransactions } from '@/lib/demoData';
import { appNow, todayIso } from '@/lib/format';
import {
  ArrowLeftRight,
  Bitcoin,
  Building2,
  Camera,
  Check,
  ChevronDown,
  FlaskConical,
  Landmark,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  User,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';

interface DashboardClientProps {
  initialTransactions: Transaction[];
  initialDebts: Debt[];
  userEmail: string | null;
  clientName: string;
  userRole: UserRole;
  isDemoMode: boolean;
  isSuperadmin?: boolean;
  impersonatingEmail?: string | null;
  initialBio?: string;
  initialAvatarUrl?: string | null;
  initialBannerUrl?: string | null;
}

const EMPTY_DEBT_FORM: DebtFormState = {
  installmentMode: 'fixed',
  platform: '',
  contract: '',
  balance: '',
  installment: '',
  tenor: '',
  dueDay: '',
  groupId: '',
  interestRate: '',
  interestType: 'flat',
  autoPay: false,
  autoPayDay: '',
  autoPayAccountId: '',
  notes: '',
  scheduleOverrides: {},
};

/**
 * Orquestrator dashboard.
 *
 * File ini hanya memegang state dan memanggil handler. Tampilan tiap tab
 * ada di `components/tabs/`, dan bagian kerangka ada di `components/shell/`.
 * Logic pengambilan data di `app/[locale]/page.tsx` tidak disentuh.
 */
export default function DashboardClient({
  initialTransactions,
  initialDebts,
  userEmail,
  clientName,
  userRole,
  isDemoMode,
  isSuperadmin = false,
  impersonatingEmail = null,
  initialBio = '',
  initialAvatarUrl = null,
  initialBannerUrl = null,
}: DashboardClientProps) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const { confirm } = useConfirm();
  const { primaryCurrency, convertToIdr } = useCurrency();
  const t = useTranslations();
  const tNav = useTranslations('nav');
  const tCashflow = useTranslations('cashflow');
  const tDebts = useTranslations('debts');
  const tBudget = useTranslations('budget');
  const tUsers = useTranslations('users');
  const tQuickAdd = useTranslations('quickAdd');
  const tSettings = useTranslations('settings.profile');
  const router = useRouter();

  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  // Role sekarang hanya admin & user - keduanya bisa kelola keuangannya sendiri.
  const canEdit = true;

  const [transactions, setTransactions] =
    useState<Transaction[]>(initialTransactions);
  const [debts, setDebts] = useState<Debt[]>(initialDebts);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [saldoSub, setSaldoSub] = useState<SaldoSub>('cashflow');
  const [sosialSub, setSosialSub] = useState<SocialSub>('kolega');
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [editingDebtId, setEditingDebtId] = useState<string | null>(null);
  const autoPayRanRef = useRef<Set<string>>(new Set());
  const [commandOpen, setCommandOpen] = useState(false);
  const [settingsAdminMode, setSettingsAdminMode] = useState(false);
  const [settingsPersonalSection, setSettingsPersonalSection] =
    useState<PersonalSection>('appearance');
  const [settingsAdminSection, setSettingsAdminSection] =
    useState<AdminSection>('admin_billing');
  const [settingsSectionRequest, setSettingsSectionRequest] = useState<{
    section: PersonalSection;
    seq: number;
  } | null>(null);
  const [socialQuickActionOpen, setSocialQuickActionOpen] = useState(false);
  const [externalChatPeer, setExternalChatPeer] = useState<{
    id: string;
    client_name: string;
    avatar_url: string | null;
  } | null>(null);
  const [kycOpen, setKycOpen] = useState(false);

  const openSecurityPage = () => {
    setSettingsAdminMode(false);
    setSettingsPersonalSection('security');
    setSettingsSectionRequest((prev) => ({
      section: 'security',
      seq: (prev?.seq ?? 0) + 1,
    }));
    navigate('settings');
  };
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeScope, setActiveScope] = useState<'all' | 'personal' | string>(
    'all'
  );
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const groupPickerRef = useRef<HTMLDivElement>(null);
  const [fabOpen, setFabOpen] = useState(false);

  useEffect(() => {
    if (!groupPickerOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        groupPickerRef.current &&
        !groupPickerRef.current.contains(e.target as Node)
      ) {
        setGroupPickerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGroupPickerOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [groupPickerOpen]);

  // Simulasi pelunasan
  const [simSelectedIds, setSimSelectedIds] = useState<string[]>([]);

  // Manajemen user (admin & superadmin)
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);

  // Keamanan: PIN, 2FA & Status e-KYC Pihak Ketiga Terpadu
  const [appPin, setAppPin] = useState('');
  const [pinLocked, setPinLocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [mfaQr, setMfaQr] = useState<string | null>(null);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [kycStatus, setKycStatus] = useState<KycVerificationStatus>('unverified');

  // Profil
  const [profileUsername, setProfileUsername] = useState(
    userEmail && !userEmail.includes('@') ? userEmail : userEmail?.split('@')[0] || 'user'
  );
  const [profileEmail, setProfileEmail] = useState(
    userEmail && userEmail.includes('@') ? userEmail : ''
  );
  const [profileClient, setProfileClient] = useState(clientName);
  const [profileBio, setProfileBio] = useState(
    initialBio || 'Pengelola keuangan pribadi & pemantauan cashflow di StashinMe.'
  );
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [profileBannerUrl, setProfileBannerUrl] = useState<string | null>(initialBannerUrl);

  // Draft profil untuk modal edit
  const [draftUsername, setDraftUsername] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftClient, setDraftClient] = useState('');
  const [draftBio, setDraftBio] = useState('');
  const [profileNewPassword, setProfileNewPassword] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);

  // Form transaksi
  const [quickAdd, setQuickAdd] = useState<QuickAddState>(initialQuickAddState);
  const [txLoading, setTxLoading] = useState(false);

  // Pindai struk AI & simpan struk terkompresi
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [pendingReceiptId, setPendingReceiptId] = useState<string | null>(null);

  // Form pinjaman
  const [showDebtForm, setShowDebtForm] = useState(false);
  const [debtForm, setDebtForm] = useState<DebtFormState>(EMPTY_DEBT_FORM);

  const budgets = useBudgets({ isDemoMode, isSuperadmin });
  const kolega = useKolega();
  const connections = useConnections();
  const assets = useAssets({ isDemoMode, isSuperadmin });
  const receipts = useReceipts(isDemoMode);
  const notifications = useNotifications();

  useEffect(() => {
    const savedPin =
      typeof window !== 'undefined' ? localStorage.getItem('stashinme_pin') : null;
    if (savedPin) setAppPin(savedPin);
    const savedCollapsed =
      typeof window !== 'undefined'
        ? localStorage.getItem('stashinmeid_sidebar_collapsed')
        : null;
    if (savedCollapsed === '1') setSidebarCollapsed(true);
    const savedKyc =
      typeof window !== 'undefined'
        ? localStorage.getItem('stashinmeid_kyc_status')
        : null;
    if (savedKyc === 'verified' || savedKyc === 'pending') {
      setKycStatus(savedKyc);
    }
  }, []);

  const handleToggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('stashinmeid_sidebar_collapsed', next ? '1' : '0');
      }
      return next;
    });
  }, []);

  // Sinkronkan state lokal dengan data dari server.
  //
  // Tanpa ini, `router.refresh()` (mis. setelah impersonate) tidak mengubah
  // apa pun yang tampil: state di sini diinisialisasi sekali dari props.
  // Identitas array props berubah setiap server render, jadi ini aman -
  // pengubahan lokal (tambah/hapus transaksi) tidak memicu effect.
  useEffect(() => {
    setTransactions(initialTransactions);
  }, [initialTransactions]);

  useEffect(() => {
    setDebts(initialDebts);
  }, [initialDebts]);

  useEffect(() => {
    setProfileUsername(
      userEmail && !userEmail.includes('@') ? userEmail : userEmail?.split('@')[0] || 'user'
    );
    setProfileEmail(userEmail && userEmail.includes('@') ? userEmail : '');
    setProfileClient(clientName);
    setProfileBio(
      initialBio || 'Pengelola keuangan pribadi & pemantauan cashflow di StashinMe.'
    );
    setProfileAvatarUrl(initialAvatarUrl);
    setProfileBannerUrl(initialBannerUrl);
  }, [userEmail, clientName, initialBio, initialAvatarUrl, initialBannerUrl]);

  // Navigasi dari lonceng notifikasi.
  //
  // Notifikasi hidup di header (banyak tempat), jadi daripada menarik
  // callback navigasi lewat beberapa level prop, lonceng menembakkan event
  // dan di sini yang menerjemahkannya ke tab yang benar.
  //
  // Format detail: { tab: 'social' | 'overview' | ..., sub?: 'chat' | 'kolega' }
  useEffect(() => {
    const onNavigate = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: string; sub?: string }>).detail;
      if (!detail?.tab) return;

      const tab = detail.tab as NavTab;
      setActiveTab(tab);

      if (tab === 'social' && detail.sub) {
        const sub = detail.sub === 'group' ? 'kolega' : (detail.sub as SocialSub);
        setSosialSub(sub);
      }
    };

    window.addEventListener(NAVIGATE_EVENT, onNavigate);
    return () => window.removeEventListener(NAVIGATE_EVENT, onNavigate);
  }, []);

  // ------------------------------------------------------------------
  // Isolasi Ruang Keuangan (Pribadi vs Grup Kolega) & Metrik Terhubung
  // ------------------------------------------------------------------

  const scopedTransactions = useMemo(() => {
    if (activeScope === 'all') return transactions;
    if (activeScope === 'personal') {
      return transactions.filter((tx) => !tx.group_id);
    }
    return transactions.filter((tx) => tx.group_id === activeScope);
  }, [transactions, activeScope]);

  const scopedDebts = useMemo(() => {
    if (activeScope === 'all') return debts;
    if (activeScope === 'personal') {
      return debts.filter((d) => !d.group_id);
    }
    return debts.filter((d) => d.group_id === activeScope);
  }, [debts, activeScope]);

  // Split dompet fisik (kas) vs non-fisik (bank/e-wallet/crypto) + transaksi
  // arus kas yang belum dikaitkan ke dompet spesifik (`!tx.account_id`).
  // Semua nilai internal dihitung dalam basis IDR (aset mata uang asing
  // otomatis dikonversi memakai kurs live) lalu diformat sesuai mata uang utama.
  const computedTotals = useMemo(() => {
    const includePersonalWallets =
      activeScope === 'personal' || activeScope === 'all';
    const walletPhysical = includePersonalWallets
      ? assets.accounts
          .filter((a) => a.kind === 'cash' || a.kind === 'other')
          .reduce((s, a) => s + convertToIdr(a.balance, a.currency), 0)
      : 0;
    const walletNonPhysical = includePersonalWallets
      ? assets.accounts
          .filter(
            (a) =>
              a.kind === 'bank' || a.kind === 'ewallet' || a.kind === 'crypto'
          )
          .reduce((s, a) => s + convertToIdr(a.balance, a.currency), 0)
      : 0;

    let txPhysical = 0;
    let txNonPhysical = 0;
    for (const tx of scopedTransactions) {
      if (tx.account_id) continue;
      const signed =
        tx.type === 'inflow' ? Number(tx.amount) : -Number(tx.amount);
      if (
        tx.source === 'manual_non_physical' ||
        tx.category === 'Transfer'
      ) {
        txNonPhysical += signed;
      } else {
        txPhysical += signed;
      }
    }

    const physical = walletPhysical + txPhysical;
    const nonPhysical = walletNonPhysical + txNonPhysical;
    return {
      physical,
      nonPhysical,
      total: physical + nonPhysical,
      primaryCurrency,
    };
  }, [assets.accounts, scopedTransactions, activeScope, convertToIdr, primaryCurrency]);

  const totalInflow = useMemo(
    () =>
      scopedTransactions
        .filter((tx) => tx.type === 'inflow')
        .reduce((sum, tx) => sum + Number(tx.amount), 0),
    [scopedTransactions]
  );

  const totalOutflow = useMemo(
    () =>
      scopedTransactions
        .filter((tx) => tx.type === 'outflow')
        .reduce((sum, tx) => sum + Number(tx.amount), 0),
    [scopedTransactions]
  );

  const netCashflow = totalInflow - totalOutflow;
  const savingsRate =
    totalInflow > 0 ? Math.max(0, Math.round((netCashflow / totalInflow) * 100)) : 0;

  // Angka hero di Ringkasan menampilkan total saldo terhubung (dompet + arus kas ruang aktif).
  const animatedBalance = useCountUp(computedTotals.total);

  const activeDebts = useMemo(
    () => scopedDebts.filter((d) => d.status === 'active'),
    [scopedDebts]
  );
  const totalDebt = useMemo(
    () => activeDebts.reduce((sum, d) => sum + Number(d.remaining_balance), 0),
    [activeDebts]
  );
  const monthlyDebtBurden = useMemo(
    () => activeDebts.reduce((sum, d) => sum + Number(d.monthly_installment || 0), 0),
    [activeDebts]
  );

  const upcomingDueGroups = useMemo(() => {
    const today = appNow();
    const groups = new Map<string, { dueDay: number; nextDue: Date; items: Debt[] }>();
    for (const d of activeDebts) {
      if (d.due_day === null) continue;
      const nextDue = nextDebtScheduleDate(d.due_day, d.notes, today);
      const iso = `${nextDue.getFullYear()}-${String(nextDue.getMonth() + 1).padStart(2, '0')}-${String(nextDue.getDate()).padStart(2, '0')}`;
      const existing = groups.get(iso) ?? { dueDay: d.due_day, nextDue, items: [] };
      existing.items.push(d);
      groups.set(iso, existing);
    }
    return [...groups.values()]
      .map(({ dueDay, nextDue, items }) => ({
        dueDay,
        nextDue,
        items: items.sort(
          (a, b) => Number(b.monthly_installment) - Number(a.monthly_installment)
        ),
        total: items.reduce((s, d) => s + Number(d.monthly_installment), 0),
      }))
      .sort((a, b) => a.nextDue.getTime() - b.nextDue.getTime())
      .slice(0, 5);
  }, [activeDebts]);

  const simStats = useMemo(() => {
    const selected = activeDebts.filter((d) => simSelectedIds.includes(d.id));
    return {
      count: selected.length,
      payoffNeeded: selected.reduce((s, d) => s + Number(d.remaining_balance), 0),
      monthlySaved: selected.reduce(
        (s, d) => s + Number(d.monthly_installment || 0),
        0
      ),
    };
  }, [activeDebts, simSelectedIds]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTransactions.filter((tx) => {
      const matchType = filterType === 'all' || tx.type === filterType;
      const matchQuery =
        !q ||
        (tx.description || '').toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q);
      return matchType && matchQuery;
    });
  }, [scopedTransactions, filterType, searchQuery]);

  const budgetList = useMemo(
    () => budgetStatuses(budgets.budgets, scopedTransactions),
    [budgets.budgets, scopedTransactions]
  );

  // Skor Kelengkapan Akun & Keamanan Terpadu (0 - 100%)
  // e-KYC saat ini dinonaktifkan untuk user umum sampai fitur simpan saldo Stash hadir.
  const profileCompleteness = useMemo(() => {
    let score = 0;
    // 1. Identitas & Email (40%)
    if (profileClient) score += 15;
    if (profileUsername) score += 10;
    if (profileEmail && profileEmail.includes('@')) score += 15;
    // 2. Bio & Foto Profil (30%)
    if (profileBio && profileBio.trim().length >= 5) score += 15;
    if (profileAvatarUrl) score += 15;
    // 3. Keamanan PIN / 2FA (30%)
    if (appPin || mfaQr) score += 30;
    return Math.min(100, score);
  }, [
    profileClient,
    profileUsername,
    profileEmail,
    profileBio,
    profileAvatarUrl,
    appPin,
    mfaQr,
  ]);

  // Pengingat keuangan & pesan masuk nyata untuk AnnouncementBar (tanpa teks dummy!)
  const liveAlerts = useMemo(() => {
    const alerts: string[] = [];

    // 1. Pesan obrolan masuk & notifikasi live yang belum dibaca
    const unreadNotifs = notifications.notifications.filter((n) => !n.readAt);
    for (const n of unreadNotifs.slice(0, 3)) {
      const preview = n.body ? `: "${n.body.slice(0, 60)}${n.body.length > 60 ? '…' : ''}"` : '';
      alerts.push(`${n.title}${preview}`);
    }

    // 2. Permintaan pertemanan kolega masuk (jika belum terwakili di atas)
    if (
      connections.incoming.length > 0 &&
      !unreadNotifs.some((n) => n.type === 'connection_requested')
    ) {
      alerts.push(
        isEn
          ? `${connections.incoming.length} incoming colleague request(s) in Social`
          : `${connections.incoming.length} permintaan kolega baru di Kelola Kolega`
      );
    }

    // 3. Undangan grup masuk (jika belum terwakili di atas)
    if (
      kolega.pendingInvites.length > 0 &&
      !unreadNotifs.some((n) => n.id.startsWith('live-grp:'))
    ) {
      alerts.push(
        isEn
          ? `${kolega.pendingInvites.length} pending group invitation(s) waiting in Social`
          : `${kolega.pendingInvites.length} undangan grup menunggu konfirmasi di menu Sosial`
      );
    }

    // 4. Cicilan jatuh tempo dalam 7 hari
    const nowMs = appNow().getTime();
    for (const g of upcomingDueGroups) {
      const days = Math.ceil((g.nextDue.getTime() - nowMs) / 86_400_000);
      if (days >= 0 && days <= 7) {
        alerts.push(
          isEn
            ? `Loan due in ${days === 0 ? 'today' : `${days}d`}: ${g.items.map((d) => d.platform).join(', ')}`
            : `Cicilan jatuh tempo ${days === 0 ? 'hari ini' : `${days} hari lagi`}: ${g.items.map((d) => d.platform).join(', ')}`
        );
      }
    }

    // 5. Pagu anggaran melampaui batas
    const overBudgets = budgetList.filter((b) => b.over);
    if (overBudgets.length > 0) {
      alerts.push(
        isEn
          ? `Budget limit exceeded: ${overBudgets.map((b) => b.budget.category).join(', ')}`
          : `Anggaran melampaui batas: ${overBudgets.map((b) => b.budget.category).join(', ')}`
      );
    }
    return alerts;
  }, [
    notifications.notifications,
    connections.incoming.length,
    kolega.pendingInvites,
    upcomingDueGroups,
    budgetList,
    isEn,
  ]);

  // ------------------------------------------------------------------
  // Transaksi (Tambah & Edit Dompet/Kategori/Grup)
  // ------------------------------------------------------------------

  const openEditTransaction = (tx: Transaction) => {
    setEditingTxId(tx.id);
    setScanMsg(null);
    setQuickAdd({
      type: tx.type,
      amount: String(tx.amount),
      category: tx.category,
      description: tx.description ?? '',
      date: tx.transaction_date || todayIso(),
      groupId: tx.group_id ?? '',
      accountId: tx.account_id
        ? tx.account_id
        : tx.source === 'manual_non_physical'
          ? '__non_physical__'
          : '',
    });
    setShowQuickAdd(true);
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(quickAdd.amount);
    if (!amountNum || amountNum <= 0) return;

    setTxLoading(true);
    const isNonPhysicalVirtual = quickAdd.accountId === '__non_physical__';
    const realAccountId =
      quickAdd.accountId && !isNonPhysicalVirtual ? quickAdd.accountId : null;
    const txSource = scanMsg
      ? 'ai_scan'
      : isNonPhysicalVirtual
        ? 'manual_non_physical'
        : 'manual';
    const targetGroupId = quickAdd.groupId || null;

    // MODE EDIT TRANSAKSI EXISTING
    if (editingTxId) {
      const prevTx = transactions.find((x) => x.id === editingTxId);
      const updatedFields = {
        type: quickAdd.type,
        amount: amountNum,
        category: quickAdd.category,
        description: quickAdd.description || null,
        transaction_date: quickAdd.date || todayIso(),
        source:
          prevTx?.source === 'ai_scan' && !isNonPhysicalVirtual
            ? 'ai_scan'
            : txSource,
        group_id: targetGroupId,
        account_id: realAccountId,
      };

      try {
        if (!isDemoMode && isSuperadmin) {
          const res = await fetch('/api/superadmin/finance', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              table: 'transactions',
              id: editingTxId,
              updates: updatedFields,
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) {
            toast.error(json.error || 'Gagal memperbarui transaksi.');
            return;
          }
        } else if (!isDemoMode && supabase) {
          const { error } = await supabase
            .from('transactions')
            .update(updatedFields)
            .eq('id', editingTxId);
          if (error) {
            toast.error(error.message);
            return;
          }
        }

        // Sinkronkan perubahan saldo dompet (balikkan delta lama, terapkan delta baru)
        const oldAccId = prevTx?.account_id ?? null;
        const oldDelta = prevTx
          ? prevTx.type === 'inflow'
            ? Number(prevTx.amount)
            : -Number(prevTx.amount)
          : 0;
        const newDelta =
          updatedFields.type === 'inflow'
            ? Number(updatedFields.amount)
            : -Number(updatedFields.amount);

        if (oldAccId && oldAccId === realAccountId) {
          const diff = newDelta - oldDelta;
          if (diff !== 0) {
            const acc = assets.accounts.find((a) => a.id === oldAccId);
            if (acc) {
              await assets.saveAccount({
                id: acc.id,
                name: acc.name,
                kind: acc.kind,
                institution: acc.institution,
                currency: acc.currency,
                balance: Number(acc.balance) + diff,
              });
            }
          }
        } else {
          if (oldAccId) {
            const oldAcc = assets.accounts.find((a) => a.id === oldAccId);
            if (oldAcc) {
              await assets.saveAccount({
                id: oldAcc.id,
                name: oldAcc.name,
                kind: oldAcc.kind,
                institution: oldAcc.institution,
                currency: oldAcc.currency,
                balance: Number(oldAcc.balance) - oldDelta,
              });
            }
          }
          if (realAccountId) {
            const newAcc = assets.accounts.find((a) => a.id === realAccountId);
            if (newAcc) {
              await assets.saveAccount({
                id: newAcc.id,
                name: newAcc.name,
                kind: newAcc.kind,
                institution: newAcc.institution,
                currency: newAcc.currency,
                balance: Number(newAcc.balance) + newDelta,
              });
            }
          }
        }

        setTransactions((prev) =>
          prev.map((tx) =>
            tx.id === editingTxId ? { ...tx, ...updatedFields } : tx
          )
        );
        setEditingTxId(null);
        setQuickAdd(initialQuickAddState());
        setScanMsg(null);
        setShowQuickAdd(false);
        toast.success(isEn ? 'Transaction updated' : 'Transaksi berhasil diperbarui');
      } finally {
        setTxLoading(false);
      }
      return;
    }

    const newTx: Transaction = {
      id: crypto.randomUUID(),
      type: quickAdd.type,
      amount: amountNum,
      category: quickAdd.category,
      description: quickAdd.description || null,
      transaction_date: quickAdd.date || todayIso(),
      source: txSource,
      group_id: targetGroupId,
      account_id: realAccountId,
    };

    let createdTxId: string | null = null;
    try {
      if (!isDemoMode && isSuperadmin) {
        const res = await fetch('/api/superadmin/finance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            table: 'transactions',
            payload: {
              type: newTx.type,
              amount: newTx.amount,
              category: newTx.category,
              description: newTx.description,
              transaction_date: newTx.transaction_date,
              source: newTx.source,
              ...(targetGroupId ? { group_id: targetGroupId } : {}),
              ...(realAccountId ? { account_id: realAccountId } : {}),
            },
          }),
        });
        const json = await res.json();
        if (res.ok && json.data?.[0]) {
          createdTxId = json.data[0].id;
          setTransactions((prev) => [json.data[0], ...prev]);
        } else {
          toast.error(json.error || t('quickAdd.failed'));
          return;
        }
      } else if (!isDemoMode && supabase) {
        const { data: userData } = await supabase.auth.getUser();
        if (userData.user) {
          const { data, error } = await supabase
            .from('transactions')
            .insert({
              user_id: userData.user.id,
              type: newTx.type,
              amount: newTx.amount,
              category: newTx.category,
              description: newTx.description,
              transaction_date: newTx.transaction_date,
              source: newTx.source,
              ...(targetGroupId ? { group_id: targetGroupId } : {}),
              ...(realAccountId ? { account_id: realAccountId } : {}),
            })
            .select()
            .single();

          if (error) {
            toast.error(error.message);
            return;
          }
          if (data) {
            createdTxId = data.id;
            setTransactions((prev) => [data, ...prev]);
          }
        }
      } else {
        createdTxId = newTx.id;
        setTransactions((prev) => [newTx, ...prev]);
      }

      // Tautkan struk yang otomatis tersimpan dari Upload (AI) ke transaksi baru ini
      if (pendingReceiptId && createdTxId && !isDemoMode) {
        await receipts.linkToTransaction(
          pendingReceiptId,
          createdTxId,
          newTx.description || newTx.category
        );
        setPendingReceiptId(null);
      }

      // Sinkronkan saldo dompet spesifik jika pengguna memilih salah satu akun aset
      if (realAccountId) {
        const targetAcc = assets.accounts.find((a) => a.id === realAccountId);
        if (targetAcc) {
          const delta =
            newTx.type === 'inflow' ? Number(newTx.amount) : -Number(newTx.amount);
          await assets.saveAccount({
            id: targetAcc.id,
            name: targetAcc.name,
            kind: targetAcc.kind,
            institution: targetAcc.institution,
            currency: targetAcc.currency,
            balance: Number(targetAcc.balance) + delta,
          });
        }
      }

      setQuickAdd(initialQuickAddState());
      setScanMsg(null);
      setShowQuickAdd(false);
      toast.success(t('quickAdd.saved'));
    } finally {
      setTxLoading(false);
    }
  };

  /**
   * Hapus transaksi dengan jeda 5 detik.
   *
   * Baris langsung hilang dari layar supaya feels-nya responsif, tapi datanya
   * masih ada di state sampai:jeda habis. Kalau user menekan Batal, transaksi
   * dikembalikan tanpa perlu query ulang.
   */
  const handleDeleteTransaction = async (id: string) => {
    const tx = transactions.find((x) => x.id === id);
    if (!tx) return;

    const ok = await confirm({
      title: isEn ? 'Delete this transaction?' : 'Hapus transaksi ini?',
      description: `${tx.description || tx.category} (${tx.type === 'inflow' ? '+' : '-'}${tx.amount.toLocaleString('id-ID')})`,
      tone: 'danger',
      audit: {
        action: 'Hapus Transaksi',
        category: 'finance',
        detail: `${tx.category}: ${tx.description || '-'} (${tx.amount})`,
      },
    });
    if (!ok) return;

    setTransactions((prev) => prev.filter((x) => x.id !== id));

    // Hapus permanen setelah jeda undo habis.
    const timer = setTimeout(async () => {
      try {
        if (!isDemoMode && isSuperadmin) {
          const res = await fetch('/api/superadmin/finance', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ table: 'transactions', id }),
          });
          if (!res.ok) {
            const json = await res.json().catch(() => ({}));
            throw new Error(json.error || t('errors.generic'));
          }
        } else if (!isDemoMode && supabase) {
          // Supabase tidak melempar exception - ia mengembalikan { error }.
          // Kalau tidak dicek, baris hilang dari DB tapi user tidak diberi tahu.
          const { error: deleteError } = await supabase
            .from('transactions')
            .delete()
            .eq('id', id);

          if (deleteError) {
            // Kembalikan baris ke layar: penghapusan gagal, jadi data masih ada.
            setTransactions((prev) =>
              prev.some((x) => x.id === id) ? prev : [tx, ...prev]
            );
            reportDbError(deleteError, t('errors.generic'));
          }
        }
      } catch (e) {
        setTransactions((prev) =>
          prev.some((x) => x.id === id) ? prev : [tx, ...prev]
        );
        reportDbError(e, t('errors.generic'));
      }
    }, 5000);

    toast(tCashflow('deleted'), {
      action: {
        label: t('common.undo'),
        onClick: () => {
          clearTimeout(timer);
          setTransactions((prev) => [tx, ...prev]);
          toast.success(tCashflow('restored'));
        },
      },
      duration: 5000,
    });
  };

  const triggerAiReceiptScan = async () => {
    const consentKey = 'stashinme_ai_pdp_consent_v1';
    let alreadyConsented = false;
    try {
      alreadyConsented =
        typeof window !== 'undefined' &&
        Boolean(window.localStorage.getItem(consentKey));
    } catch {
      alreadyConsented = false;
    }

    if (alreadyConsented) {
      fileInputRef.current?.click();
      return;
    }

    const ok = await confirm({
      title: isEn
        ? 'AI Receipt Processing Consent (UU PDP)'
        : 'Persetujuan Pindai Struk AI (UU PDP)',
      description: isEn
        ? 'Your receipt photo is compressed on your device and sent transiently to Google Gemini AI (store: false, not retained on AI servers) solely to extract transaction fields under our Privacy Policy & UU PDP.'
        : 'Foto struk dikompresi di perangkat Anda lalu dikirim sementara ke Google Gemini AI (store: false, tanpa disimpan di server AI) khusus untuk membaca nominal, kategori, dan tanggal sesuai Kebijakan Privasi & UU PDP.',
      confirmLabel: isEn ? 'Agree & Pick Receipt' : 'Setuju & Pilih Struk',
      cancelLabel: isEn ? 'Cancel' : 'Batal',
      audit: {
        action: 'Persetujuan Pindai Struk AI (UU PDP)',
        category: 'settings',
        detail:
          'Pengguna menyetujui pemrosesan gambar struk sementara via Google Gemini API (store: false)',
      },
    });
    if (!ok) return;

    try {
      window.localStorage.setItem(consentKey, new Date().toISOString());
    } catch {
      // Abaikan bila localStorage tidak tersedia
    }
    fileInputRef.current?.click();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScanning(true);
    setScanMsg(null);
    setPendingReceiptId(null);
    setShowQuickAdd(true);

    try {
      // Kompresi maksimal di browser sebelum dikirim ke AI & disimpan ke Storage
      const compressed = await compressReceiptImage(file);
      const formData = new FormData();
      formData.append('image', compressed.file);

      const res = await fetch('/api/scan-receipt', {
        method: 'POST',
        body: formData,
      });

      const json = await res.json();
      if (!res.ok) {
        setScanMsg(json.error || t('tools.scanFailed'));
      } else if (json.data) {
        const d = json.data;
        setQuickAdd((prev) => ({
          ...prev,
          type: d.type === 'inflow' ? 'inflow' : 'outflow',
          amount: String(d.amount || ''),
          category: d.category || 'Lainnya',
          description: d.description || '',
          date: d.transaction_date || prev.date,
        }));

        // Otomatis simpan struk terkompresi ke Storage sesuai kuota tier
        let msg = t('tools.scanSuccess');
        if (!isDemoMode) {
          const uploaded = await receipts.uploadReceipt(compressed.file, {
            label: d.description || d.category || 'Struk AI',
          });
          if (uploaded.receipt) {
            setPendingReceiptId(uploaded.receipt.id);
            msg = `Struk dipindai & disimpan terkompresi (${formatFileBytes(uploaded.receipt.sizeBytes)}).`;
          } else if (uploaded.quotaExceeded) {
            toast.warning(
              uploaded.error ||
                'Kuota storage struk penuh. Transaksi tetap dapat disimpan tanpa lampiran struk.'
            );
            msg = 'Struk dipindai (kuota penyimpanan penuh — transaksi tetap siap disimpan).';
          }
          void receipts.refresh();
        }
        setScanMsg(msg);
      }
    } catch {
      setScanMsg(t('tools.scanFailed'));
    } finally {
      setScanning(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCSVImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !canEdit) return;

    const text = await file.text();
    const parsed = parseCSVTransactions(text);
    if (parsed.length === 0) {
      toast.error(t('tools.importFailed'));
      if (csvInputRef.current) csvInputRef.current.value = '';
      return;
    }

    if (!isDemoMode && isSuperadmin) {
      const res = await fetch('/api/superadmin/finance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: 'transactions',
          payload: parsed,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || t('tools.importFailed'));
      } else if (json.data) {
        setTransactions((prev) => [...(json.data as Transaction[]), ...prev]);
        toast.success(t('tools.importSuccess', { count: json.data.length }));
      }
    } else if (!isDemoMode && supabase) {
      const { data: userData } = await supabase.auth.getUser();
      if (userData.user) {
        const rows = parsed.map((p) => ({ ...p, user_id: userData.user!.id }));
        const { data, error } = await supabase
          .from('transactions')
          .insert(rows)
          .select();
        if (error) {
          toast.error(t('tools.importFailed'));
        } else if (data) {
          setTransactions((prev) => [...(data as Transaction[]), ...prev]);
          toast.success(t('tools.importSuccess', { count: data.length }));
        }
      }
    } else {
      const withIds: Transaction[] = parsed.map((p) => ({
        ...p,
        id: crypto.randomUUID(),
      }));
      setTransactions((prev) => [...withIds, ...prev]);
      toast.success(t('tools.importSuccess', { count: withIds.length }));
    }

    if (csvInputRef.current) csvInputRef.current.value = '';
  };

  // ------------------------------------------------------------------
  // Pinjaman
  // ------------------------------------------------------------------

  const openEditDebt = (debt: Debt) => {
    const parsed = parseDebtNotes(debt.notes);
    setEditingDebtId(debt.id);
    setDebtForm({
      installmentMode: parsed.meta.installmentMode,
      platform: debt.platform,
      contract: debt.contract_no || '',
      balance: String(debt.remaining_balance ?? ''),
      installment: String(debt.monthly_installment ?? ''),
      tenor: debt.remaining_tenor !== null ? String(debt.remaining_tenor) : '',
      dueDay: debt.due_day !== null ? String(debt.due_day) : '',
      groupId: debt.group_id || '',
      interestRate:
        parsed.meta.interestRate !== null ? String(parsed.meta.interestRate) : '',
      interestType: parsed.meta.interestType,
      autoPay: parsed.meta.autoPay,
      autoPayDay:
        parsed.meta.autoPayDay !== null
          ? String(parsed.meta.autoPayDay)
          : debt.due_day !== null
            ? String(debt.due_day)
            : '',
      autoPayAccountId: parsed.meta.autoPayAccountId || '__cash__',
      notes: parsed.text,
      scheduleOverrides: { ...parsed.meta.scheduleOverrides },
    });
    setShowDebtForm(true);
  };

  const handleAddDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const mode = debtForm.installmentMode || 'fixed';
    let balanceNum = Number(debtForm.balance) || 0;
    let installmentNum = Number(debtForm.installment) || 0;
    let tenorNum: number | null = Number(debtForm.tenor) || null;
    const dueNum = Number(debtForm.dueDay) || null;
    const targetGroupId = debtForm.groupId || null;

    const rawRate =
      mode === 'interest' &&
      debtForm.interestRate.trim() !== '' &&
      Number.isFinite(Number(debtForm.interestRate))
        ? Math.max(0, Number(debtForm.interestRate))
        : null;

    if (mode === 'lumpsum') {
      tenorNum = 1;
      installmentNum = balanceNum;
    } else if (mode === 'interest') {
      installmentNum = computeInstallmentFromInterest(
        balanceNum,
        tenorNum ?? 1,
        rawRate,
        debtForm.interestType
      );
    } else if (mode === 'custom') {
      const overrideEntries = Object.entries(debtForm.scheduleOverrides)
        .filter(([, v]) => Number.isFinite(v) && v >= 0)
        .sort(([a], [b]) => a.localeCompare(b));
      if (overrideEntries.length > 0) {
        const sumOverrides = overrideEntries.reduce((s, [, v]) => s + Math.round(v), 0);
        if (sumOverrides > 0) balanceNum = sumOverrides;
        installmentNum = Math.round(overrideEntries[0][1]);
        if (!tenorNum) tenorNum = overrideEntries.length;
      }
    }

    if (!debtForm.platform || !balanceNum) return;

    const rateNum = mode === 'interest' ? rawRate : null;
    const autoDayNum = debtForm.autoPay
      ? Math.min(31, Math.max(1, Number(debtForm.autoPayDay || debtForm.dueDay) || 1))
      : null;

    const now = appNow();
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const existingDebt = editingDebtId
      ? debts.find((d) => d.id === editingDebtId)
      : null;
    const existingMeta = existingDebt ? parseDebtNotes(existingDebt.notes).meta : null;

    // Safeguard: bila baru mengaktifkan auto-pay untuk tanggal yang <= hari ini di bulan ini,
    // mulai berlaku di tgl n periode bulan berikutnya agar tidak mendebet mendadak saat klik Simpan.
    let nextLastAutoPaidYm = existingMeta?.lastAutoPaidYm ?? null;
    if (
      debtForm.autoPay &&
      !existingMeta?.autoPay &&
      autoDayNum !== null &&
      autoDayNum <= now.getDate()
    ) {
      nextLastAutoPaidYm = currentYm;
    }

    const encodedNotes = serializeDebtNotes(debtForm.notes, {
      installmentMode: mode,
      interestRate: rateNum,
      interestType: debtForm.interestType,
      autoPay: debtForm.autoPay,
      autoPayDay: autoDayNum,
      autoPayAccountId: debtForm.autoPay
        ? debtForm.autoPayAccountId || '__cash__'
        : null,
      lastAutoPaidYm: nextLastAutoPaidYm,
      scheduleOverrides: mode === 'custom' ? debtForm.scheduleOverrides : {},
    });

    // MODE EDIT PINJAMAN EKSISTING
    if (editingDebtId && existingDebt) {
      const updates = {
        platform: debtForm.platform.trim(),
        contract_no: debtForm.contract.trim() || null,
        total_tenor:
          tenorNum !== null
            ? Math.max(existingDebt.total_tenor ?? tenorNum, tenorNum)
            : existingDebt.total_tenor,
        remaining_tenor: tenorNum,
        due_day: dueNum,
        remaining_balance: balanceNum,
        monthly_installment: installmentNum,
        notes: encodedNotes,
        group_id: targetGroupId,
      };

      if (!isDemoMode && isSuperadmin) {
        const res = await fetch('/api/superadmin/finance', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            table: 'debts',
            id: editingDebtId,
            updates,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          reportDbError(json.error, t('errors.generic'));
          return;
        }
      } else if (!isDemoMode && supabase) {
        const { error } = await supabase
          .from('debts')
          .update(updates)
          .eq('id', editingDebtId);
        if (error) {
          reportDbError(error, t('errors.generic'));
          return;
        }
      }

      setDebts((prev) =>
        prev.map((d) => (d.id === editingDebtId ? { ...d, ...updates } : d))
      );
      setEditingDebtId(null);
      setDebtForm(EMPTY_DEBT_FORM);
      setShowDebtForm(false);
      toast.success(isEn ? 'Loan updated' : 'Pengaturan pinjaman diperbarui');
      return;
    }

    // MODE TAMBAH PINJAMAN BARU
    const newDebt: Debt = {
      id: crypto.randomUUID(),
      platform: debtForm.platform.trim(),
      contract_no: debtForm.contract.trim() || null,
      total_tenor: tenorNum,
      remaining_tenor: tenorNum,
      due_day: dueNum,
      remaining_balance: balanceNum,
      monthly_installment: installmentNum,
      status: 'active',
      notes: encodedNotes,
      group_id: targetGroupId,
    };

    if (!isDemoMode && isSuperadmin) {
      const res = await fetch('/api/superadmin/finance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: 'debts',
          payload: {
            platform: newDebt.platform,
            contract_no: newDebt.contract_no,
            total_tenor: newDebt.total_tenor,
            remaining_tenor: newDebt.remaining_tenor,
            due_day: newDebt.due_day,
            remaining_balance: newDebt.remaining_balance,
            monthly_installment: newDebt.monthly_installment,
            status: 'active',
            notes: encodedNotes,
            ...(targetGroupId ? { group_id: targetGroupId } : {}),
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        setDebts((prev) => [json.data, ...prev]);
      } else {
        reportDbError(json.error, t('errors.generic'));
        return;
      }
    } else if (!isDemoMode && supabase) {
      const { data: userData } = await supabase.auth.getUser();
      if (userData.user) {
        const { data, error } = await supabase
          .from('debts')
          .insert({
            user_id: userData.user.id,
            platform: newDebt.platform,
            contract_no: newDebt.contract_no,
            total_tenor: newDebt.total_tenor,
            remaining_tenor: newDebt.remaining_tenor,
            due_day: newDebt.due_day,
            remaining_balance: newDebt.remaining_balance,
            monthly_installment: newDebt.monthly_installment,
            status: 'active',
            notes: encodedNotes,
            ...(targetGroupId ? { group_id: targetGroupId } : {}),
          })
          .select()
          .single();

        if (error) {
          reportDbError(error, t('errors.generic'));
          return;
        }
        if (data) setDebts((prev) => [data, ...prev]);
      }
    } else {
      setDebts((prev) => [newDebt, ...prev]);
    }

    setDebtForm(EMPTY_DEBT_FORM);
    setShowDebtForm(false);
    toast.success(tDebts('added'));
  };

  /**
   * Eksekusi pembayaran 1x cicilan (dipakai oleh klik manual & Auto-Payment bulanan).
   * Bila dompet sumber dikonfigurasi (`meta.autoPayAccountId`), saldo dompet ikut terpotong.
   */
  const executeDebtInstallment = async (
    debt: Debt,
    options: {
      isAutoPay?: boolean;
      stampYm?: string;
      balanceOverrides?: Map<string, number>;
    } = {}
  ): Promise<boolean> => {
    const parsed = parseDebtNotes(debt.notes);
    const dueDay = debt.due_day || parsed.meta.autoPayDay || 1;
    const nextDate = nextDebtScheduleDate(dueDay, debt.notes, appNow());
    const targetYm =
      options.stampYm ||
      `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;
    const scheduledAmount =
      parsed.meta.scheduleOverrides[targetYm] ?? debt.monthly_installment;
    const payAmount =
      scheduledAmount > 0
        ? Math.min(scheduledAmount, debt.remaining_balance)
        : debt.remaining_balance;
    if (payAmount <= 0) return false;

    const sourceAccId =
      parsed.meta.autoPayAccountId && parsed.meta.autoPayAccountId !== '__cash__'
        ? parsed.meta.autoPayAccountId
        : null;
    const sourceAcc = sourceAccId
      ? assets.accounts.find((a) => a.id === sourceAccId) ?? null
      : null;

    const newBalance = Math.max(0, debt.remaining_balance - payAmount);
    const newTenor = debt.remaining_tenor
      ? Math.max(0, debt.remaining_tenor - 1)
      : null;
    const newStatus = newBalance === 0 ? 'paid_off' : 'active';
    const updatedNotes = options.stampYm
      ? serializeDebtNotes(parsed.text, {
          ...parsed.meta,
          lastAutoPaidYm: options.stampYm,
        })
      : debt.notes;

    const txDescription = options.isAutoPay
      ? `Auto-payment cicilan ${debt.platform}`
      : `Bayar cicilan ${debt.platform}`;

    if (!isDemoMode && isSuperadmin) {
      const debtRes = await fetch('/api/superadmin/finance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: 'debts',
          id: debt.id,
          updates: {
            remaining_balance: newBalance,
            remaining_tenor: newTenor,
            status: newStatus,
            notes: updatedNotes,
          },
        }),
      });
      const debtJson = await debtRes.json().catch(() => ({}));
      if (!debtRes.ok) {
        if (!options.isAutoPay) toast.error(debtJson.error || t('errors.generic'));
        return false;
      }

      const txRes = await fetch('/api/superadmin/finance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: 'transactions',
          payload: {
            type: 'outflow',
            amount: payAmount,
            category: 'Tagihan & Cicilan',
            description: txDescription,
            transaction_date: todayIso(),
            source: 'debt_payment',
            ...(sourceAcc ? { account_id: sourceAcc.id } : {}),
            ...(debt.group_id ? { group_id: debt.group_id } : {}),
          },
        }),
      });
      const txJson = await txRes.json().catch(() => ({}));
      if (!txRes.ok || !txJson.data?.[0]) {
        if (!options.isAutoPay) toast.error(txJson.error || t('errors.generic'));
        await fetch('/api/superadmin/finance', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            table: 'debts',
            id: debt.id,
            updates: {
              remaining_balance: debt.remaining_balance,
              remaining_tenor: debt.remaining_tenor,
              status: debt.status,
              notes: debt.notes,
            },
          }),
        });
        return false;
      }
      setTransactions((prev) => [txJson.data[0], ...prev]);
    } else if (!isDemoMode && supabase) {
      const { error: debtError } = await supabase
        .from('debts')
        .update({
          remaining_balance: newBalance,
          remaining_tenor: newTenor,
          status: newStatus,
          notes: updatedNotes,
        })
        .eq('id', debt.id);

      if (debtError) {
        if (!options.isAutoPay) reportDbError(debtError, t('errors.generic'));
        return false;
      }

      const { data: userData } = await supabase.auth.getUser();
      if (userData.user) {
        const { data: txData, error: txError } = await supabase
          .from('transactions')
          .insert({
            user_id: userData.user.id,
            type: 'outflow',
            amount: payAmount,
            category: 'Tagihan & Cicilan',
            description: txDescription,
            transaction_date: todayIso(),
            source: 'debt_payment',
            ...(sourceAcc ? { account_id: sourceAcc.id } : {}),
            ...(debt.group_id ? { group_id: debt.group_id } : {}),
          })
          .select()
          .single();

        if (txError) {
          if (!options.isAutoPay) reportDbError(txError, t('errors.generic'));
          await supabase
            .from('debts')
            .update({
              remaining_balance: debt.remaining_balance,
              remaining_tenor: debt.remaining_tenor,
              status: debt.status,
              notes: debt.notes,
            })
            .eq('id', debt.id);
          return false;
        }

        if (txData) setTransactions((prev) => [txData, ...prev]);
      }
    } else {
      setTransactions((prev) => [
        {
          id: crypto.randomUUID(),
          type: 'outflow',
          amount: payAmount,
          category: 'Tagihan & Cicilan',
          description: txDescription,
          transaction_date: todayIso(),
          source: 'debt_payment',
          account_id: sourceAcc?.id ?? null,
          group_id: debt.group_id ?? null,
        },
        ...prev,
      ]);
    }

    // Potong saldo dompet sumber bila pembayaran terkait rekening/dompet spesifik
    if (sourceAcc) {
      const baseBal =
        options.balanceOverrides?.get(sourceAcc.id) ?? Number(sourceAcc.balance);
      const nextBal = Math.round((baseBal - payAmount) * 100) / 100;
      options.balanceOverrides?.set(sourceAcc.id, nextBal);
      try {
        await assets.saveAccount({
          id: sourceAcc.id,
          name: sourceAcc.name,
          kind: sourceAcc.kind,
          institution: sourceAcc.institution,
          currency: sourceAcc.currency,
          balance: nextBal,
        });
      } catch {
        // Biarkan transaksi cicilan tetap tersimpan
      }
    }

    setDebts((prev) =>
      prev.map((d) =>
        d.id === debt.id
          ? {
              ...d,
              remaining_balance: newBalance,
              remaining_tenor: newTenor,
              status: newStatus,
              notes: updatedNotes,
            }
          : d
      )
    );
    return true;
  };

  // Auto-Payment bulanan otomatis: jalan berurutan saat tanggal tiba & belum dibayar bulan ini
  useEffect(() => {
    if (isDemoMode || !canEdit || assets.loading) return;
    const now = appNow();
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const todayDay = now.getDate();

    const dueForAutoPay = debts.filter((d) => {
      if (d.status !== 'active' || d.remaining_balance <= 0) return false;
      const { meta } = parseDebtNotes(d.notes);
      if (!meta.autoPay) return false;
      const targetDay = meta.autoPayDay || d.due_day;
      if (!targetDay || todayDay < targetDay) return false;
      if (meta.lastAutoPaidYm === currentYm) return false;
      const key = `${d.id}:${currentYm}`;
      if (autoPayRanRef.current.has(key)) return false;
      return true;
    });

    if (dueForAutoPay.length === 0) return;

    for (const d of dueForAutoPay) {
      autoPayRanRef.current.add(`${d.id}:${currentYm}`);
    }

    void (async () => {
      const balanceOverrides = new Map<string, number>();
      for (const d of dueForAutoPay) {
        const ok = await executeDebtInstallment(d, {
          isAutoPay: true,
          stampYm: currentYm,
          balanceOverrides,
        });
        if (ok) {
          const { meta } = parseDebtNotes(d.notes);
          const accName =
            meta.autoPayAccountId && meta.autoPayAccountId !== '__cash__'
              ? assets.accounts.find((a) => a.id === meta.autoPayAccountId)?.name ??
                'Dompet'
              : 'Kas Tunai';
          const amt =
            d.monthly_installment > 0
              ? Math.min(d.monthly_installment, d.remaining_balance)
              : d.remaining_balance;
          toast.success(
            isEn
              ? `Auto-paid ${d.platform} (Rp ${amt.toLocaleString('id-ID')}) from ${accName}`
              : `Auto-payment ${d.platform} (Rp ${amt.toLocaleString('id-ID')}) tercatat dari ${accName}`
          );
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debts, assets.loading, isDemoMode, canEdit]);

  const handlePayDebt = async (debt: Debt) => {
    const payAmount =
      debt.monthly_installment > 0
        ? Math.min(debt.monthly_installment, debt.remaining_balance)
        : debt.remaining_balance;

    const { meta } = parseDebtNotes(debt.notes);
    const sourceLabel =
      meta.autoPayAccountId && meta.autoPayAccountId !== '__cash__'
        ? assets.accounts.find((a) => a.id === meta.autoPayAccountId)?.name ??
          'Dompet'
        : isEn
          ? 'Cash'
          : 'Kas Tunai';

    const ok = await confirm({
      title: isEn
        ? `Pay installment for ${debt.platform}?`
        : `Bayar cicilan ${debt.platform}?`,
      description: isEn
        ? `An outflow of Rp ${payAmount.toLocaleString('id-ID')} (${sourceLabel}) will be recorded and the remaining balance will be reduced.`
        : `Pengeluaran sebesar Rp ${payAmount.toLocaleString('id-ID')} (${sourceLabel}) akan dicatat dan sisa pinjaman berkurang.`,
      audit: {
        action: 'Bayar Cicilan',
        category: 'finance',
        detail: `${debt.platform} · Rp ${payAmount.toLocaleString('id-ID')} (${sourceLabel})`,
      },
    });
    if (!ok) return;

    const now = appNow();
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const done = await executeDebtInstallment(debt, {
      isAutoPay: false,
      stampYm: currentYm,
    });
    if (done) {
      toast.success(tDebts('card.paidToast'));
    }
  };

  const handleDeleteDebt = async (id: string) => {
    const target = debts.find((d) => d.id === id);
    const ok = await confirm({
      title: isEn
        ? `Delete loan "${target?.platform || ''}"?`
        : `Hapus pinjaman "${target?.platform || ''}"?`,
      description: isEn
        ? 'This loan record will be permanently removed.'
        : 'Catatan pinjaman ini akan dihapus secara permanen.',
      tone: 'danger',
      audit: {
        action: 'Hapus Pinjaman',
        category: 'finance',
        detail: target?.platform || id,
      },
    });
    if (!ok) return;

    try {
      if (!isDemoMode && isSuperadmin) {
        const res = await fetch('/api/superadmin/finance', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ table: 'debts', id }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || t('errors.generic'));
        }
      } else if (!isDemoMode && supabase) {
        const { error: deleteError } = await supabase
          .from('debts')
          .delete()
          .eq('id', id);

        if (deleteError) {
          reportDbError(deleteError, t('errors.generic'));
          return;
        }
      }
    } catch (e) {
      reportDbError(e, t('errors.generic'));
      return;
    }

    setDebts((prev) => prev.filter((d) => d.id !== id));
    toast.success(tDebts('deleted'));
  };

  // ------------------------------------------------------------------
  // Profil & keamanan
  // ------------------------------------------------------------------

  const openEditProfile = () => {
    setDraftUsername(profileUsername);
    setDraftEmail(profileEmail);
    setDraftClient(profileClient);
    setDraftBio(profileBio);
    setProfileNewPassword('');
    setEditingProfile(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);

    if (isSuperadmin) {
      const res = await fetch('/api/superadmin/finance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: 'profiles',
          updates: {
            client_name: draftClient,
            bio: draftBio,
            ...(draftEmail && draftEmail.includes('@') ? { email: draftEmail } : {}),
          },
        }),
      });
      if (!res.ok) {
        const j = await res.json();
        toast.error(j.error || tSettings('saveFailed'));
        setProfileSaving(false);
        return;
      }
      setProfileUsername(draftUsername);
      setProfileEmail(draftEmail);
      setProfileClient(draftClient);
      setProfileBio(draftBio);
      setProfileNewPassword('');
      setEditingProfile(false);
      toast.success(tSettings('saved'));
      setProfileSaving(false);
      return;
    }

    if (!supabase || isDemoMode) {
      setProfileUsername(draftUsername);
      setProfileEmail(draftEmail);
      setProfileClient(draftClient);
      setProfileBio(draftBio);
      setEditingProfile(false);
      toast.success(tSettings('saved'));
      setProfileSaving(false);
      return;
    }

    const updates: { email?: string; password?: string } = {};
    if (draftEmail && draftEmail !== profileEmail) updates.email = draftEmail;
    if (profileNewPassword.length >= 8) updates.password = profileNewPassword;

    if (Object.keys(updates).length > 0) {
      const { error } = await supabase.auth.updateUser(updates);
      if (error) {
        toast.error(error.message);
        setProfileSaving(false);
        return;
      }
    }

    const { data: userData } = await supabase.auth.getUser();
    if (userData.user) {
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ client_name: draftClient, bio: draftBio })
        .eq('id', userData.user.id);

      // Tanpa pengecekan ini, update yang gagal diam-diam dan user tetap
      // melihat "berhasil disimpan" padahal nama workspace tidak berubah.
      if (profileError) {
        reportDbError(profileError, tSettings('saveFailed'));
        setProfileSaving(false);
        return;
      }
    }

    setProfileUsername(draftUsername);
    setProfileEmail(draftEmail);
    setProfileClient(draftClient);
    setProfileBio(draftBio);
    setProfileNewPassword('');
    setEditingProfile(false);
    toast.success(tSettings('saved'));
    setProfileSaving(false);
  };

  const handleSavePin = () => {
    if (!/^\d{6}$/.test(newPinInput)) {
      toast.error(t('settings.security.pinInvalid'));
      return;
    }
    localStorage.setItem('stashinme_pin', newPinInput);
    setAppPin(newPinInput);
    setNewPinInput('');
    toast.success(t('settings.security.pinSaved'));
  };

  const handleRemovePin = () => {
    localStorage.removeItem('stashinme_pin');
    setAppPin('');
    setPinLocked(false);
    toast.success(t('settings.security.pinRemoved'));
  };

  const handleEnroll2FA = async () => {
    if (!supabase || isDemoMode) {
      toast.error(t('settings.security.twofaNeedLogin'));
      return;
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'StashinMe Authenticator',
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    setMfaFactorId(data.id);
    setMfaQr(data.totp.qr_code);
  };

  const handleVerify2FA = async () => {
    if (!supabase || !mfaFactorId || !mfaCode) return;
    const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
      factorId: mfaFactorId,
    });
    if (chErr) {
      toast.error(chErr.message);
      return;
    }
    const { error } = await supabase.auth.mfa.verify({
      factorId: mfaFactorId,
      challengeId: challenge.id,
      code: mfaCode,
    });
    if (error) {
      toast.error(error.message);
    } else {
      setMfaQr(null);
      setMfaCode('');
      toast.success(t('settings.security.twofaActive'));
    }
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: isEn ? 'Sign out from StashinMe?' : 'Keluar dari akun?',
      description: isEn
        ? 'You will return to the landing page and can sign back in anytime.'
        : 'Anda akan kembali ke halaman utama dan bisa masuk kembali kapan saja.',
      confirmLabel: isEn ? 'Sign Out' : 'Ya, Keluar',
      audit: isDemoMode
        ? undefined
        : {
            action: 'Keluar Akun',
            category: 'auth',
            detail: profileEmail || profileUsername,
          },
    });
    if (!ok) return;

    if (isDemoMode) {
      if (supabase) await supabase.auth.signOut().catch(() => {});
      router.push('/');
      router.refresh();
      return;
    }
    await fetch('/api/auth/superadmin', { method: 'DELETE' });
    if (supabase) await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  };

  const handleResetDemo = async () => {
    setTransactions(createDemoTransactions(isEn ? 'en' : 'id'));
    setDebts(createDemoDebts(isEn ? 'en' : 'id'));
    setActiveScope('personal');
    setSimSelectedIds([]);
    await assets.refresh();
    toast.success(
      isEn ? 'Demo data reset to initial state.' : 'Data demo dikembalikan ke awal.'
    );
  };

  // ------------------------------------------------------------------
  // Manajemen user (admin & superadmin)
  // ------------------------------------------------------------------

  const loadManagedUsers = useCallback(async () => {
    if (!isSuperadmin && userRole !== 'admin') return;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const res = await fetch('/api/admin/users');
      const json = await res.json();
      if (json.error) setUsersError(json.error);
      setManagedUsers(json.users || []);
    } catch {
      setUsersError(t('errors.generic'));
    } finally {
      setUsersLoading(false);
    }
  }, [isSuperadmin, userRole, t]);

  useEffect(() => {
    if (activeTab === 'users' && (isSuperadmin || userRole === 'admin')) {
      void loadManagedUsers();
    }
  }, [activeTab, isSuperadmin, userRole, loadManagedUsers]);

  const handleCreateUser = async (
    payload: CreateUserPayload
  ): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || t('errors.generic'));
        return false;
      }
      if (json.user) {
        setManagedUsers((prev) => [json.user, ...prev]);
      } else {
        await loadManagedUsers();
      }
      toast.success(`Akun ${payload.client_name} berhasil dibuat!`);
      return true;
    } catch {
      toast.error(t('errors.generic'));
      return false;
    }
  };

  const handleSaveUser = async (payload: SaveUserPayload): Promise<boolean> => {
    const durLabel =
      payload.membership_tier === 'free'
        ? 'Gratis'
        : payload.membership_expires_at
          ? `${payload.membership_tier.toUpperCase()} s/d ${payload.membership_expires_at}`
          : payload.membership_duration_months > 0
            ? `${payload.membership_tier.toUpperCase()} (${payload.membership_duration_months} bln)`
            : `${payload.membership_tier.toUpperCase()} (Permanen)`;

    const ok = await confirm({
      title: isEn
        ? `Save changes for ${payload.client_name || payload.email}?`
        : `Simpan perubahan untuk ${payload.client_name || payload.email}?`,
      description: isEn
        ? `Role: ${payload.role.toUpperCase()} · Plan: ${durLabel}${payload.membership_note ? ` · ${payload.membership_note}` : ''}`
        : `Peran: ${payload.role.toUpperCase()} · Paket: ${durLabel}${payload.membership_note ? ` · ${payload.membership_note}` : ''}`,
      audit: {
        action: 'Ubah Pengguna & Paket Membership',
        category: 'admin',
        detail: `${payload.client_name || payload.email} · Role: ${payload.role} · Paket: ${durLabel}${payload.membership_note ? ` · ${payload.membership_note}` : ''}`,
        targetUserId: payload.userId,
      },
    });
    if (!ok) return false;

    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      const m = json.membership as
        | {
            effectiveTier?: MembershipTier;
            storedTier?: MembershipTier;
            expiresAt?: string | null;
            durationMonths?: number | null;
            note?: string | null;
            isExpired?: boolean;
            daysLeft?: number | null;
          }
        | undefined;
      setManagedUsers((prev) =>
        prev.map((u) =>
          u.id === payload.userId
            ? {
                ...u,
                email: payload.email,
                client_name: payload.client_name,
                bio: payload.bio || null,
                role: payload.role,
                membership_tier: m?.effectiveTier ?? payload.membership_tier,
                membership_stored_tier: m?.storedTier ?? payload.membership_tier,
                membership_expires_at: m?.expiresAt ?? null,
                membership_duration_months:
                  m?.durationMonths ?? payload.membership_duration_months,
                membership_note: m?.note ?? (payload.membership_note || null),
                membership_is_expired: m?.isExpired ?? false,
                membership_days_left: m?.daysLeft ?? null,
              }
            : u
        )
      );
      toast.success(tUsers('saved'));
      return true;
    }
    toast.error(json.error || t('errors.generic'));
    return false;
  };

  const handleAdminResetPassword = async (email: string) => {
    const res = await fetch('/api/admin/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(tUsers('resetSent', { email }));
    } else {
      toast.error(json.error || t('errors.generic'));
    }
  };

  const handleImpersonate = async (u: ManagedUser) => {
    const res = await fetch('/api/admin/impersonate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: u.id,
        email: u.email,
        clientName: u.client_name,
      }),
    });
    if (res.ok) {
      // Muat ulang dari server supaya session impersonate langsung berlaku.
      router.refresh();
    }
  };

  const handleStopImpersonate = async () => {
    const res = await fetch('/api/admin/impersonate', { method: 'DELETE' });
    if (res.ok) {
      router.refresh();
    }
  };

  const handleDeleteUser = async (userId: string) => {
    const u = managedUsers.find((x) => x.id === userId);
    const ok = await confirm({
      title: isEn
        ? `Permanently delete ${u?.client_name || 'this user'}?`
        : `Hapus akun ${u?.client_name || 'ini'} secara permanen?`,
      description: isEn
        ? 'All data belonging to this user will be removed and cannot be undone.'
        : 'Seluruh data milik akun ini akan dihapus permanen dan tidak bisa dibatalkan.',
      tone: 'danger',
      audit: {
        action: 'Hapus Pengguna',
        category: 'admin',
        detail: `${u?.client_name || userId} (${u?.email || '-'})`,
        targetUserId: userId,
      },
    });
    if (!ok) return;

    const res = await fetch('/api/admin/users', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    if (res.ok) {
      setManagedUsers((prev) => prev.filter((u) => u.id !== userId));
      toast.success(tUsers('deleteUserDone'));
    }
  };

  // ------------------------------------------------------------------
  // Ekspor (Gaya E-Statement Bank + Logo StashinMe)
  // ------------------------------------------------------------------

  const buildExportOptions = (periodLabel?: string): ExportReportOptions => {
    const activeGroup = kolega.groups.find((g) => g.id === activeScope);
    const scopeLabel =
      activeScope === 'all'
        ? isEn
          ? 'All Spaces'
          : 'Semua Ruang'
        : activeScope === 'personal'
          ? isEn
            ? 'Personal'
            : 'Pribadi'
          : activeGroup
            ? `Grup: ${activeGroup.name}`
            : 'Semua Ruang';
    const walletMap: Record<string, string> = {};
    const walletKindMap: Record<string, string> = {};
    for (const acc of assets.accounts) {
      walletMap[acc.id] = acc.name;
      walletKindMap[acc.id] = acc.kind;
    }
    return {
      periodLabel: periodLabel || (isEn ? 'All Periods' : 'Semua Periode'),
      scopeLabel,
      walletMap,
      walletKindMap,
      totalBalance: computedTotals.total,
      cashBalance: computedTotals.physical,
      nonCashBalance: computedTotals.nonPhysical,
      budgets: budgets.budgets,
    };
  };

  const handleExportCsv = (rows?: Transaction[], periodLabel?: string) => {
    exportToCSV(
      rows ?? scopedTransactions,
      scopedDebts,
      profileClient || clientName,
      buildExportOptions(periodLabel)
    );
    toast.success(t('tools.exported'));
  };

  const handleExportPdf = (rows?: Transaction[], periodLabel?: string) => {
    void exportToPDF(
      rows ?? scopedTransactions,
      scopedDebts,
      profileClient || clientName,
      buildExportOptions(periodLabel)
    );
    toast.success(t('tools.exported'));
  };

  const handleExportExcel = (rows?: Transaction[], periodLabel?: string) => {
    exportToExcel(
      rows ?? scopedTransactions,
      scopedDebts,
      profileClient || clientName,
      buildExportOptions(periodLabel)
    );
    toast.success(t('tools.exported'));
  };

  const handleExportWord = (rows?: Transaction[], periodLabel?: string) => {
    void exportToWord(
      rows ?? scopedTransactions,
      scopedDebts,
      profileClient || clientName,
      buildExportOptions(periodLabel)
    );
    toast.success(t('tools.exported'));
  };

  // ------------------------------------------------------------------
  // Navigasi
  // ------------------------------------------------------------------

  const navigate = useCallback((tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const paletteActions: CommandAction[] = [
    {
      id: 'go-overview',
      label: tNav('overview'),
      group: 'navigate',
      onSelect: () => navigate('overview'),
    },
    {
      id: 'go-cashflow',
      label: tNav('cashflow'),
      group: 'navigate',
      onSelect: () => {
        setSaldoSub('cashflow');
        navigate('saldo');
      },
    },
    {
      id: 'go-debts',
      label: tNav('debts'),
      group: 'navigate',
      onSelect: () => navigate('debts'),
    },
    {
      id: 'go-budget',
      label: tBudget('title'),
      group: 'navigate',
      onSelect: () => {
        setSaldoSub('budget');
        navigate('saldo');
      },
    },
    {
      id: 'go-assets',
      label: tNav('assets'),
      group: 'navigate',
      onSelect: () => {
        setSaldoSub('assets');
        navigate('saldo');
      },
    },
    {
      id: 'go-settings',
      label: tNav('settings'),
      group: 'navigate',
      onSelect: () => navigate('settings'),
    },
    {
      id: 'go-profile',
      label: tNav('profile'),
      group: 'navigate',
      onSelect: () => navigate('profile'),
    },
    ...(isSuperadmin
      ? [
          {
            id: 'go-users',
            label: tNav('users'),
            group: 'navigate' as const,
            onSelect: () => navigate('users'),
          },
        ]
      : []),
    ...(canEdit
      ? [
          {
            id: 'scan',
            label: t('settings.data.scan'),
            group: 'action' as const,
            onSelect: () => void triggerAiReceiptScan(),
          },
          {
            id: 'quick-add',
            label: t('quickAdd.title'),
            group: 'action' as const,
            onSelect: () => setShowQuickAdd(true),
          },
        ]
      : []),
  ];

  useHotkey('mod+k', () => setCommandOpen(true));

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)] lg:flex-row lg:pb-0">
      <Sidebar
        activeTab={activeTab}
        onNavigate={navigate}
        socialSub={sosialSub}
        onSelectSocialSub={(sub) => {
          setSosialSub(sub);
          navigate('social');
        }}
        socialManageBadge={
          connections.incoming.length + kolega.pendingInvites.length
        }
        profileClient={profileClient}
        profileEmail={profileEmail}
        profileUsername={profileUsername}
        userRole={userRole}
        isSuperadmin={isSuperadmin}
        avatarUrl={profileAvatarUrl}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapse}
        unreadNotifications={notifications.unreadCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
        onOpenKyc={undefined}
        onOpenSecurity={openSecurityPage}
        onOpenSettings={() => navigate('settings')}
        onLogout={handleLogout}
      />

      <MobileHeader
        profileClient={profileClient}
        isSuperadmin={isSuperadmin || userRole === 'admin'}
        canEdit={canEdit}
        unreadNotifications={notifications.unreadCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
        onProfile={() => navigate('profile')}
        onOpenKyc={undefined}
        onOpenSecurity={openSecurityPage}
        onOpenSettings={() => navigate('settings')}
        onUsers={() => navigate('users')}
        onScan={() => void triggerAiReceiptScan()}
        onImport={() => csvInputRef.current?.click()}
        onExportPdf={handleExportPdf}
        onExportWord={handleExportWord}
        onExportCsv={handleExportCsv}
        onLogout={handleLogout}
      />

      <div
        className={`flex min-w-0 flex-1 flex-col pt-[calc(3.5rem+env(safe-area-inset-top))] transition-[padding] duration-200 lg:pt-0 ${
          sidebarCollapsed ? 'lg:pl-[4.5rem]' : 'lg:pl-60'
        }`}
      >
        {/* Pita pengumuman & pengingat nyata (pesan masuk, undangan, jatuh tempo) */}
        <AnnouncementBar
          liveAlerts={liveAlerts}
          onClickAlert={() => setNotificationsOpen(true)}
        />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))] pt-5 lg:px-8 lg:pb-10 lg:pt-10">
          {isDemoMode && (
            <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-[var(--due)]/30 bg-[var(--due-soft)] px-3 py-2 text-[12px] text-[var(--text)] sm:px-4 sm:py-2.5">
              <span className="flex min-w-0 items-center gap-2">
                <FlaskConical className="size-4 shrink-0 text-[var(--due)]" aria-hidden />
                <span className="truncate">
                  <strong>{isEn ? 'Demo' : 'Demo'}</strong>
                  <span className="hidden sm:inline">
                    {' · '}
                    {isEn
                      ? 'Changes reset automatically on reload.'
                      : 'Data sementara & reset saat dimuat ulang.'}
                  </span>
                </span>
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RotateCcw className="size-3.5" />}
                  onClick={handleResetDemo}
                  title={isEn ? 'Reset demo data' : 'Reset data demo'}
                  aria-label={isEn ? 'Reset demo data' : 'Reset data demo'}
                  className="px-2.5 sm:px-3"
                >
                  <span className="hidden sm:inline">Reset</span>
                </Button>
                <Button size="sm" onClick={handleLogout} className="px-2.5 sm:px-3">
                  <span className="sm:hidden">{isEn ? 'Sign Up' : 'Daftar'}</span>
                  <span className="hidden sm:inline">
                    {isEn ? 'Sign Up / Exit' : 'Daftar / Keluar'}
                  </span>
                </Button>
              </div>
            </div>
          )}

          {impersonatingEmail && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--info)]/30 bg-[var(--info-soft)] px-4 py-3 text-[12px] text-[var(--info)]">
              <span className="inline-flex items-center gap-2">
                <UserCheck className="size-4 shrink-0" aria-hidden />
                {tUsers('impersonating', { email: impersonatingEmail })}
              </span>
              <Button size="sm" onClick={handleStopImpersonate}>
                {tUsers('stopImpersonate')}
              </Button>
            </div>
          )}

          {/* Switcher Ruang Keuangan (#1 Semua, #2 Pribadi, #3 Grup) — adaptif 1 baris di semua gadget */}
          {(activeTab === 'overview' ||
            activeTab === 'saldo' ||
            activeTab === 'debts') && (() => {
            const activeGroup = kolega.groups.find((g) => g.id === activeScope);
            const isGroupScope = Boolean(activeGroup);
            return (
              <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface-1)] px-2 py-1.5 shadow-[var(--shadow-sm)] sm:px-2.5 sm:py-2">
                <div className="flex min-w-0 items-center gap-1">
                  <span className="hidden px-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-faint)] xl:inline">
                    {isEn ? 'Space' : 'Ruang'}
                  </span>

                  {/* #1 Semua Ruang */}
                  <button
                    type="button"
                    onClick={() => setActiveScope('all')}
                    aria-label={isEn ? 'All Spaces' : 'Semua Ruang'}
                    title={isEn ? 'All Spaces' : 'Semua Ruang'}
                    className={`relative inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12px] font-semibold whitespace-nowrap transition-colors sm:px-3 ${
                      activeScope === 'all'
                        ? 'text-[var(--brand-contrast)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                    }`}
                  >
                    {activeScope === 'all' && (
                      <motion.span
                        layoutId="workspace-scope-pill"
                        transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-[var(--brand)] shadow-sm"
                        aria-hidden
                      />
                    )}
                    <Layers className="relative z-10 size-3.5 shrink-0" aria-hidden />
                    <span
                      className={`relative z-10 ${
                        activeScope === 'all' ? 'inline' : 'hidden sm:inline'
                      }`}
                    >
                      {isEn ? 'All' : 'Semua'}
                    </span>
                  </button>

                  {/* #2 Pribadi */}
                  <button
                    type="button"
                    onClick={() => setActiveScope('personal')}
                    aria-label={isEn ? 'Personal' : 'Pribadi'}
                    title={isEn ? 'Personal' : 'Pribadi'}
                    className={`relative inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12px] font-semibold whitespace-nowrap transition-colors sm:px-3 ${
                      activeScope === 'personal'
                        ? 'text-[var(--brand-contrast)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                    }`}
                  >
                    {activeScope === 'personal' && (
                      <motion.span
                        layoutId="workspace-scope-pill"
                        transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-[var(--brand)] shadow-sm"
                        aria-hidden
                      />
                    )}
                    <User className="relative z-10 size-3.5 shrink-0" aria-hidden />
                    <span
                      className={`relative z-10 ${
                        activeScope === 'personal' ? 'inline' : 'hidden sm:inline'
                      }`}
                    >
                      {isEn ? 'Personal' : 'Pribadi'}
                    </span>
                  </button>

                  {/* #3 Grup — popover dropdown adaptif */}
                  <div ref={groupPickerRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setGroupPickerOpen((v) => !v)}
                      aria-haspopup="listbox"
                      aria-expanded={groupPickerOpen}
                      aria-label={
                        activeGroup
                          ? `${isEn ? 'Group' : 'Grup'}: ${activeGroup.name}`
                          : isEn
                            ? 'Groups'
                            : 'Grup'
                      }
                      title={
                        activeGroup
                          ? `${isEn ? 'Group' : 'Grup'}: ${activeGroup.name}`
                          : isEn
                            ? 'Groups'
                            : 'Grup'
                      }
                      className={`relative inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12px] font-semibold whitespace-nowrap transition-colors sm:px-3 ${
                        isGroupScope
                          ? 'text-[var(--brand-contrast)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                      }`}
                    >
                      {isGroupScope && (
                        <motion.span
                          layoutId="workspace-scope-pill"
                          transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                          className="absolute inset-0 rounded-xl bg-[var(--brand)] shadow-sm"
                          aria-hidden
                        />
                      )}
                      <Building2 className="relative z-10 size-3.5 shrink-0" aria-hidden />
                      {activeGroup ? (
                        <span className="relative z-10 max-w-[96px] truncate sm:max-w-[160px]">
                          {activeGroup.name}
                        </span>
                      ) : (
                        <span className="relative z-10 hidden sm:inline">
                          {isEn ? 'Groups' : 'Grup'}
                        </span>
                      )}
                      {kolega.groups.length > 0 && (
                        <span
                          className={`tnum relative z-10 rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                            isGroupScope
                              ? 'bg-black/20 text-[var(--brand-contrast)]'
                              : 'bg-[var(--surface-2)] text-[var(--text-muted)]'
                          }`}
                        >
                          {kolega.groups.length}
                        </span>
                      )}
                      <ChevronDown
                        className={`relative z-10 size-3.5 opacity-75 transition-transform duration-150 ${
                          groupPickerOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden
                      />
                    </button>

                    <AnimatePresence>
                      {groupPickerOpen && (
                        <motion.div
                          role="listbox"
                          aria-label={isEn ? 'Select Group Workspace' : 'Pilih Ruang Grup'}
                          initial={{ opacity: 0, y: -4, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.97 }}
                          transition={{ duration: 0.14, ease: 'easeOut' }}
                          className="fixed inset-x-4 top-28 z-50 overflow-hidden rounded-2xl border border-[var(--line-strong)] bg-[var(--surface-1)] p-2 shadow-[var(--shadow-lg)] sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-72"
                        >
                          <div className="mb-1.5 flex items-center justify-between px-2 pt-0.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              {isEn ? 'Group Workspaces' : 'Daftar Ruang Grup'}
                            </span>
                            <span className="tnum text-[10px] text-[var(--text-faint)]">
                              {kolega.groups.length} {isEn ? 'groups' : 'grup'}
                            </span>
                          </div>

                          {kolega.groups.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--surface-2)]/60 px-3 py-4 text-center text-[11px] text-[var(--text-muted)]">
                              {isEn
                                ? 'No groups yet. Create one in Social.'
                                : 'Belum ada grup. Buat grup di menu Sosial.'}
                            </div>
                          ) : (
                            <div className="max-h-60 space-y-1 overflow-y-auto pr-0.5">
                              {kolega.groups.map((g) => {
                                const selected = activeScope === g.id;
                                const txCount = transactions.filter(
                                  (tx) => tx.group_id === g.id
                                ).length;
                                const debtCount = debts.filter(
                                  (d) =>
                                    d.group_id === g.id && d.status === 'active'
                                ).length;
                                return (
                                  <button
                                    key={g.id}
                                    type="button"
                                    role="option"
                                    aria-selected={selected}
                                    onClick={() => {
                                      setActiveScope(g.id);
                                      setGroupPickerOpen(false);
                                    }}
                                    className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                                      selected
                                        ? 'bg-[var(--brand-soft)]/35 text-[var(--text)]'
                                        : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
                                    }`}
                                  >
                                    <div className="flex min-w-0 items-center gap-2">
                                      <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--brand)]">
                                        <Building2 className="size-3.5" aria-hidden />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="truncate text-[12px] font-semibold">
                                          {g.name}
                                        </p>
                                        <p className="tnum text-[10px] text-[var(--text-muted)]">
                                          {g.members.length} {isEn ? 'mbr' : 'org'} · {txCount} tx · {debtCount}{' '}
                                          {isEn ? 'loan' : 'pinj.'}
                                        </p>
                                      </div>
                                    </div>
                                    {selected && (
                                      <Check
                                        className="size-3.5 shrink-0 text-[var(--brand)]"
                                        aria-hidden
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="mt-2 border-t border-[var(--line)] pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                setGroupPickerOpen(false);
                                setSosialSub('kolega');
                                navigate('social');
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-[11px] font-semibold text-[var(--brand)] transition hover:bg-[var(--surface-3)]"
                            >
                              <Plus className="size-3.5" aria-hidden />
                              {isEn
                                ? 'Manage / Create Groups'
                                : 'Kelola / Buat Grup'}
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Indikator ringkas berbasis ikon — selalu 1 baris rapi di HP maupun desktop */}
                <div className="flex shrink-0 items-center gap-1.5 pr-1 text-[11px] text-[var(--text-muted)]">
                  <span
                    title={`${scopedTransactions.length.toLocaleString('id-ID')} ${isEn ? 'transactions' : 'transaksi'}`}
                    className="tnum inline-flex items-center gap-1 rounded-lg bg-[var(--surface-2)] px-2 py-1 font-medium"
                  >
                    <ArrowLeftRight className="size-3 text-[var(--brand)]" aria-hidden />
                    <span>{scopedTransactions.length.toLocaleString('id-ID')}</span>
                    <span className="hidden md:inline text-[var(--text-faint)]">
                      {isEn ? 'tx' : 'transaksi'}
                    </span>
                  </span>
                  <span
                    title={`${activeDebts.length} ${isEn ? 'active loans' : 'pinjaman aktif'}`}
                    className="tnum inline-flex items-center gap-1 rounded-lg bg-[var(--surface-2)] px-2 py-1 font-medium"
                  >
                    <Landmark className="size-3 text-[var(--due)]" aria-hidden />
                    <span>{activeDebts.length}</span>
                    <span className="hidden md:inline text-[var(--text-faint)]">
                      {isEn ? 'loans' : 'pinjaman'}
                    </span>
                  </span>
                  {isGroupScope && (
                    <button
                      type="button"
                      onClick={() => {
                        setSosialSub('kolega');
                        navigate('social');
                      }}
                      className="hidden items-center rounded-lg bg-[var(--brand-soft)] px-2 py-1 font-semibold text-[var(--brand)] transition hover:opacity-90 sm:inline-flex"
                    >
                      {isEn ? 'Social →' : 'Sosial →'}
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
              {activeTab === 'overview' && (
                <OverviewTab
                  transactions={scopedTransactions}
                  debts={scopedDebts}
                  assetTotals={{
                    physical: computedTotals.physical,
                    nonPhysical: computedTotals.nonPhysical,
                  }}
                  totalInflow={totalInflow}
                  totalOutflow={totalOutflow}
                  netCashflow={animatedBalance}
                  savingsRate={savingsRate}
                  totalDebt={totalDebt}
                  monthlyDebtBurden={monthlyDebtBurden}
                  activeDebtCount={activeDebts.length}
                  upcomingDueGroups={upcomingDueGroups}
                  budgetStatuses={budgetList}
                  canEdit={canEdit}
                  onOpenDebts={() => navigate('debts')}
                  onOpenCashflow={() => {
                    setSaldoSub('cashflow');
                    navigate('saldo');
                  }}
                  onOpenBudget={() => {
                    setSaldoSub('budget');
                    navigate('saldo');
                  }}
                />
              )}

              {activeTab === 'saldo' && (
                <SaldoTab
                  assets={assets}
                  receipts={receipts}
                  computedTotals={computedTotals}
                  sub={saldoSub}
                  onSubChange={setSaldoSub}
                  canEdit={canEdit}
                  budgets={budgets.budgets}
                  transactions={scopedTransactions}
                  onBudgetSave={budgets.saveBudget}
                  onBudgetRemove={budgets.removeBudget}
                  filteredTransactions={filteredTransactions}
                  filterType={filterType}
                  searchQuery={searchQuery}
                  onFilterTypeChange={setFilterType}
                  onSearchChange={setSearchQuery}
                  onEditTransaction={openEditTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                  sharedGroups={
                    !isDemoMode
                      ? kolega.groups.map((g) => ({ id: g.id, name: g.name }))
                      : []
                  }
                  onQuickAdd={() => {
                    setEditingTxId(null);
                    setQuickAdd(
                      initialQuickAddState(
                        activeScope !== 'personal' && activeScope !== 'all'
                          ? activeScope
                          : ''
                      )
                    );
                    setShowQuickAdd(true);
                  }}
                  onExportCsv={handleExportCsv}
                  onExportPdf={handleExportPdf}
                  onExportExcel={handleExportExcel}
                  onExportWord={handleExportWord}
                />
              )}

              {activeTab === 'debts' && (
                <DebtsTab
                  debts={scopedDebts}
                  transactions={scopedTransactions}
                  accounts={assets.accounts}
                  sharedGroups={
                    !isDemoMode
                      ? kolega.groups.map((g) => ({ id: g.id, name: g.name }))
                      : []
                  }
                  showDebtForm={showDebtForm}
                  editingDebtId={editingDebtId}
                  debtForm={debtForm}
                  canEdit={canEdit}
                  simSelectedIds={simSelectedIds}
                  simStats={simStats}
                  onToggleSim={(id) =>
                    setSimSelectedIds((prev) =>
                      prev.includes(id)
                        ? prev.filter((x) => x !== id)
                        : [...prev, id]
                    )
                  }
                  onClearSim={() => setSimSelectedIds([])}
                  onFormChange={setDebtForm}
                  onEdit={openEditDebt}
                  onToggleForm={() => {
                    if (showDebtForm) {
                      setEditingDebtId(null);
                      setDebtForm(EMPTY_DEBT_FORM);
                      setShowDebtForm(false);
                      return;
                    }
                    setEditingDebtId(null);
                    setDebtForm({
                      ...EMPTY_DEBT_FORM,
                      groupId:
                        activeScope !== 'personal' && activeScope !== 'all'
                          ? activeScope
                          : '',
                    });
                    setShowDebtForm(true);
                  }}
                  onSubmitForm={handleAddDebt}
                  onPay={handlePayDebt}
                  onDelete={handleDeleteDebt}
                />
              )}

              {activeTab === 'social' && (
                <SocialTab
                  sub={sosialSub}
                  onSubChange={setSosialSub}
                  kolega={kolega}
                  connections={connections}
                  transactions={transactions}
                  debts={debts}
                  selectedGroupId={
                    activeScope !== 'personal' && activeScope !== 'all'
                      ? activeScope
                      : null
                  }
                  onQuickAddForGroup={(groupId) => {
                    setQuickAdd((prev) => ({ ...prev, groupId }));
                    setShowQuickAdd(true);
                  }}
                  onAddDebtForGroup={(groupId) => {
                    setActiveScope(groupId);
                    setDebtForm((prev) => ({ ...prev, groupId }));
                    setShowDebtForm(true);
                    navigate('debts');
                  }}
                  onFocusGroupInDashboard={(groupId) => {
                    setActiveScope(groupId);
                    navigate('overview');
                  }}
                  onBackToMain={() => navigate('overview')}
                  quickActionOpen={socialQuickActionOpen}
                  onCloseQuickAction={() => setSocialQuickActionOpen(false)}
                  externalChatPeer={externalChatPeer}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsTab
                  canEdit={canEdit}
                  scanning={scanning}
                  hasTransactions={transactions.length > 0}
                  hasDebts={debts.length > 0}
                  onScan={() => void triggerAiReceiptScan()}
                  onImport={() => csvInputRef.current?.click()}
                  onExportCsv={handleExportCsv}
                  onExportPdf={handleExportPdf}
                  onExportWord={handleExportWord}
                  onSavePrimaryCurrency={assets.savePrimaryCurrency}
                  isAdmin={userRole === 'admin'}
                  isSuperadmin={isSuperadmin}
                  appPinSet={Boolean(appPin)}
                  kycStatus={kycStatus}
                  profileCompleteness={profileCompleteness}
                  onOpenSecurity={openSecurityPage}
                  onOpenKyc={undefined}
                  onOpenProfile={() => navigate('profile')}
                  onOpenUsers={() => navigate('users')}
                  onBackToMain={() => navigate('overview')}
                  controlledAdminMode={settingsAdminMode}
                  onControlledAdminModeChange={setSettingsAdminMode}
                  controlledPersonalSection={settingsPersonalSection}
                  onControlledPersonalSectionChange={setSettingsPersonalSection}
                  controlledAdminSection={settingsAdminSection}
                  onControlledAdminSectionChange={setSettingsAdminSection}
                  requestedSection={settingsSectionRequest}
                  securityProps={{
                    appPin,
                    newPinInput,
                    mfaQr,
                    mfaCode,
                    canEdit,
                    onNewPinChange: setNewPinInput,
                    onSavePin: handleSavePin,
                    onRemovePin: handleRemovePin,
                    onLockNow: () => setPinLocked(true),
                    onEnroll2FA: handleEnroll2FA,
                    onMfaCodeChange: setMfaCode,
                    onVerify2FA: handleVerify2FA,
                    onOpenEditProfile: openEditProfile,
                  }}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileTab
                  profileUsername={profileUsername}
                  profileEmail={profileEmail}
                  profileClient={profileClient}
                  profileBio={profileBio}
                  userRole={userRole}
                  profileCompleteness={profileCompleteness}
                  profileAvatarUrl={profileAvatarUrl}
                  profileBannerUrl={profileBannerUrl}
                  appPinSet={Boolean(appPin)}
                  kycStatus={kycStatus}
                  canEdit={canEdit}
                  onEditProfile={openEditProfile}
                  onOpenSecurity={openSecurityPage}
                  onOpenKyc={undefined}
                  onOpenSettings={() => navigate('settings')}
                  onProfileMediaChange={(avatar, banner) => {
                    if (avatar !== undefined) setProfileAvatarUrl(avatar);
                    if (banner !== undefined) setProfileBannerUrl(banner);
                  }}
                  kolega={kolega}
                  connections={connections}
                />
              )}

              {activeTab === 'users' && (isSuperadmin || userRole === 'admin') && (
                <UsersTab
                  users={managedUsers}
                  loading={usersLoading}
                  error={usersError}
                  onRefresh={loadManagedUsers}
                  onSaveUser={handleSaveUser}
                  onResetPassword={handleAdminResetPassword}
                  onImpersonate={handleImpersonate}
                  onDelete={handleDeleteUser}
                  onCreateUser={handleCreateUser}
                />
              )}
          </motion.div>

          {/* KYC Pihak Ketiga: modal terhubung dengan skor kelengkapan Profil */}
          <KycModal
            open={kycOpen}
            onClose={() => setKycOpen(false)}
            isSuperadmin={isSuperadmin}
            unifiedCompleteness={profileCompleteness}
            kycStatus={kycStatus}
            defaultFullName={profileClient}
            onStatusChange={setKycStatus}
            onOpenApiSettings={() => navigate('settings')}
          />

          {/* Notifikasi: modal dari menu profil (di bawah Profil, di atas KYC) */}
          <NotificationModal
            open={notificationsOpen}
            onClose={() => setNotificationsOpen(false)}
            api={notifications}
          />
        </main>
      </div>

      <BottomNav
        activeTab={activeTab}
        onNavigate={navigate}
        canEdit={canEdit}
        onAddMenu={() => setAddMenuOpen(true)}
        socialSub={sosialSub}
        onSocialSubChange={setSosialSub}
        onSocialQuickAction={() => setSocialQuickActionOpen(true)}
        socialPendingBadge={
          connections.incoming.length + kolega.pendingInvites.length
        }
        settingsAdminMode={settingsAdminMode}
        settingsPersonalSection={settingsPersonalSection}
        onSettingsPersonalChange={setSettingsPersonalSection}
        settingsAdminSection={settingsAdminSection}
        onSettingsAdminChange={setSettingsAdminSection}
      />

      {/* Input tersembunyi */}
      <input
        ref={fileInputRef}
        id="receipt-image-upload"
        name="receiptImage"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageUpload}
        aria-label={t('settings.data.scan')}
        className="hidden"
        aria-hidden
      />
      <input
        ref={csvInputRef}
        id="transactions-csv-upload"
        name="csvFile"
        type="file"
        accept=".csv"
        onChange={handleCSVImport}
        aria-label={t('settings.data.import')}
        className="hidden"
        aria-hidden
      />

      <QuickAddSheet
        open={showQuickAdd}
        onClose={() => {
          setShowQuickAdd(false);
          setEditingTxId(null);
        }}
        state={quickAdd}
        scanMsg={scanMsg}
        saving={txLoading}
        editing={Boolean(editingTxId)}
        sharedGroups={!isDemoMode ? kolega.groups.map((g) => ({ id: g.id, name: g.name })) : []}
        accounts={assets.accounts}
        onCreateAccount={async ({ name, kind }) =>
          assets.saveAccount({
            name,
            kind,
            institution: null,
            currency: assets.primaryCurrency || 'IDR',
            balance: 0,
          })
        }
        onStateChange={setQuickAdd}
        onSubmit={handleAddTransaction}
      />

      {/* Menu pilihan "+ catat": arus kas, pindai struk AI, anggaran, aset, atau pinjaman */}
      <Modal
        open={addMenuOpen}
        onClose={() => setAddMenuOpen(false)}
        title={tQuickAdd('choiceTitle')}
        size="sm"
      >
        <div className="grid gap-2">
          {[
            {
              id: 'cashflow' as const,
              label: tQuickAdd('choiceCashflow'),
              icon: <ArrowLeftRight className="size-4" aria-hidden />,
            },
            {
              id: 'scan' as const,
              label: isEn ? 'Upload Receipt (AI)' : 'Upload (AI) — Pindai Struk',
              icon: <Camera className="size-4" aria-hidden />,
            },
            {
              id: 'budget' as const,
              label: tQuickAdd('choiceBudget'),
              icon: <Wallet className="size-4" aria-hidden />,
            },
            {
              id: 'assets' as const,
              label: tQuickAdd('choiceAssets'),
              icon: <Bitcoin className="size-4" aria-hidden />,
            },
            {
              id: 'debts' as const,
              label: tQuickAdd('choiceDebts'),
              icon: <Landmark className="size-4" aria-hidden />,
            },
          ].map((choice) => (
            <button
              key={choice.id}
              type="button"
              onClick={() => {
                setAddMenuOpen(false);
                if (choice.id === 'cashflow') {
                  if (activeScope !== 'personal' && activeScope !== 'all') {
                    setQuickAdd((prev) => ({ ...prev, groupId: activeScope }));
                  }
                  setShowQuickAdd(true);
                } else if (choice.id === 'scan') {
                  void triggerAiReceiptScan();
                } else if (choice.id === 'budget') {
                  setSaldoSub('budget');
                  navigate('saldo');
                } else if (choice.id === 'assets') {
                  setSaldoSub('assets');
                  navigate('saldo');
                } else if (choice.id === 'debts') {
                  setShowDebtForm(true);
                  navigate('debts');
                }
              }}
              className="flex items-center gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-left text-[13px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--brand)]"
            >
              <span className="text-[var(--brand)]">{choice.icon}</span>
              {choice.label}
            </button>
          ))}
        </div>
      </Modal>

      {/* Modal edit profil */}
      <Modal
        open={editingProfile}
        onClose={() => setEditingProfile(false)}
        title={tSettings('editTitle')}
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditingProfile(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              size="sm"
              loading={profileSaving}
              onClick={handleSaveProfile}
            >
              {tSettings('save')}
            </Button>
          </>
        }
      >
        <form
          onSubmit={handleSaveProfile}
          autoComplete="off"
          className="space-y-3.5"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={tSettings('username')}
              value={draftUsername}
              onChange={(e) => setDraftUsername(e.target.value)}
              autoComplete="off"
            />
            <Input
              label={tSettings('email')}
              type="email"
              value={draftEmail}
              onChange={(e) => setDraftEmail(e.target.value)}
              placeholder="nama@email.com"
              autoComplete="off"
            />
          </div>

          <Input
            label={tSettings('workspace')}
            value={draftClient}
            onChange={(e) => setDraftClient(e.target.value)}
            autoComplete="off"
          />

          <Input
            label={tSettings('bio')}
            value={draftBio}
            onChange={(e) => setDraftBio(e.target.value)}
            placeholder={tSettings('bioPlaceholder')}
          />

          <PasswordInput
            label={tSettings('newPassword')}
            hint={tSettings('newPasswordHint')}
            value={profileNewPassword}
            onChange={(e) => setProfileNewPassword(e.target.value)}
            autoComplete="new-password"
          />
        </form>
      </Modal>

      {/* Overlay kunci PIN */}
      {pinLocked && appPin && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--bg)]/95 p-4 backdrop-blur-xl">
          <div className="w-full max-w-xs space-y-4 rounded-xl border border-[var(--line)] bg-[var(--surface-1)] p-6 text-center">
            <div>
              <h3 className="text-[15px] font-semibold text-[var(--text)]">
                {t('settings.security.locked')}
              </h3>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                {t('settings.security.unlock')}
              </p>
            </div>
            <input
              id="app-pin-unlock"
              name="pinUnlock"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '');
                setPinInput(v);
                if (v === appPin) {
                  setPinLocked(false);
                  setPinInput('');
                }
              }}
              placeholder="••••••"
              aria-label={t('settings.security.unlock')}
              className="tnum w-full rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3 py-3 text-center text-[18px] tracking-[0.5em] focus:border-[var(--brand)] focus:outline-none"
              autoFocus
            />
          </div>
        </div>
      )}

      {/* Floating Action Stack kanan bawah: Obrolan Cepat (mengambang di semua menu kecuali Obrolan) + Tombol Catat/Upload AI */}
      <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-30 flex flex-col items-end gap-2.5 [backface-visibility:hidden] [transform:translate3d(0,0,0)] lg:bottom-6 lg:right-6">
        {!(activeTab === 'social' && sosialSub === 'chat') && !isDemoMode && (
          <FloatingQuickChat
            contacts={connections.accepted.map((c) => ({
              id: c.user_id,
              client_name: c.profile?.client_name || c.profile?.email || 'Kolega',
              email: c.profile?.email || '',
              avatar_url: c.profile?.avatar_url ?? null,
            }))}
            onOpenFullChat={(peer) => {
              if (peer) {
                setExternalChatPeer({
                  id: peer.id,
                  client_name: peer.client_name,
                  avatar_url: peer.avatar_url ?? null,
                });
              }
              setSosialSub('chat');
              navigate('social');
            }}
            onFindColleague={() => {
              setSosialSub('find');
              navigate('social');
            }}
          />
        )}

        {canEdit && (
          <div className="hidden flex-col items-end gap-2.5 lg:flex">
          <AnimatePresence>
            {fabOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setFabOpen(false)}
                  aria-hidden
                />
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="relative z-40 w-48 overflow-hidden rounded-xl border border-[var(--line-strong)] bg-[var(--surface-1)] p-1.5 shadow-2xl"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFabOpen(false);
                      if (activeScope !== 'personal' && activeScope !== 'all') {
                        setQuickAdd((prev) => ({ ...prev, groupId: activeScope }));
                      }
                      setShowQuickAdd(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-2)]"
                  >
                    <span className="flex size-7 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
                      <Plus className="size-4" aria-hidden />
                    </span>
                    <span>{isEn ? 'Record' : 'Catat'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => {
                      setFabOpen(false);
                      void triggerAiReceiptScan();
                    }}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] disabled:opacity-60"
                  >
                    <span className="flex size-7 items-center justify-center rounded-lg bg-[var(--info-soft)] text-[var(--info)]">
                      {scanning ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <Camera className="size-4" aria-hidden />
                      )}
                    </span>
                    <span>{isEn ? 'Upload (AI)' : 'Upload (AI)'}</span>
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={() => setFabOpen((v) => !v)}
            aria-label={isEn ? 'Quick actions' : 'Aksi cepat catat atau pindai'}
            aria-expanded={fabOpen}
            className="relative z-40 flex size-13 items-center justify-center rounded-full bg-[var(--brand)] text-[var(--brand-contrast)] shadow-xl transition-transform hover:scale-105 active:scale-95"
          >
            {fabOpen ? (
              <X className="size-6" aria-hidden />
            ) : (
              <Plus className="size-6" aria-hidden />
            )}
          </button>
          </div>
        )}
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        actions={paletteActions}
      />
    </div>
  );
}
