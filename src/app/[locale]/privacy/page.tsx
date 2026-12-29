import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing, type Locale } from '@/i18n/routing';
import {
  LegalDocumentLayout,
  type LegalSection,
} from '@/components/legal/LegalDocumentLayout';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === 'en';
  return {
    title: isEn ? 'Privacy Policy — StashinMe' : 'Kebijakan Privasi — StashinMe',
    description: isEn
      ? 'How StashinMe collects, uses, and protects your account and financial records at https://stashinme.biz.id.'
      : 'Penjelasan mengenai cara StashinMe mengumpulkan, menggunakan, dan menjaga data akun serta catatan keuangan Anda di https://stashinme.biz.id.',
    alternates: {
      canonical: `https://stashinme.biz.id/${locale === 'id' ? '' : `${locale}/`}privacy`,
      languages: {
        id: 'https://stashinme.biz.id/privacy',
        en: 'https://stashinme.biz.id/en/privacy',
      },
    },
  };
}

export default async function PrivacyPolicyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  if (!routing.locales.includes(rawLocale as Locale)) notFound();
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const isEn = locale === 'en';

  const sections: LegalSection[] = isEn
    ? [
        {
          title: '1. Information You Share With Us',
          body: [
            'When you create an account using your email or Google account, we receive basic profile details — your email address, display name, and profile photo — so we can identify your account and personalize your workspace.',
            'We also store the financial records you choose to enter, such as transactions, wallets, budgets, savings goals, shared group notes, and receipt photos you upload.',
          ],
        },
        {
          title: '2. Sign In With Google',
          body: [
            'If you choose to continue with Google, StashinMe only requests access to your email address and basic profile name/photo. We never ask for access to your emails, Google Drive files, contacts, or calendar.',
            'Information received from Google is used strictly to sign you in and manage your StashinMe account in accordance with the Google API Services User Data Policy, including Limited Use requirements. We never sell your Google data or use it for advertising.',
          ],
        },
        {
          title: '3. How We Use Your Data',
          body: [
            'We use your information only to run your personal and shared financial workspaces, display currency conversions, and send important account emails (such as verification codes or password resets) from noreply@stashinme.biz.id.',
            'We also keep basic activity records inside your account settings so you can review changes and keep your workspace secure.',
          ],
        },
        {
          title: '4. AI Receipt Scanning (Google Gemini)',
          body: [
            'AI receipt scanning is completely optional and only runs when you explicitly choose a receipt image and give your consent. Before upload, images are compressed in your browser to minimize data size.',
            'Receipt images are sent transiently to the Google Gemini API with server-side interaction storage disabled (store: false) solely to extract transaction fields (amount, date, category, and merchant summary). Your receipts are never sold or used for advertising.',
            'When saved under your plan quota, compressed receipt files are stored privately inside encrypted cloud storage accessible only to your authenticated account.',
          ],
        },
        {
          title: '5. Keeping Your Records Private & Data Processors',
          body: [
            'Your financial notes belong strictly to you. Personal records are private to your account (enforced by Row-Level Security), and group records are only visible to colleagues you explicitly invite and approve.',
            'To operate StashinMe reliably, we use trusted infrastructure sub-processors — Vercel (web hosting), Supabase (encrypted PostgreSQL database, authentication, and private storage), Google Gemini API (optional AI receipt extraction), and Midtrans/PayPal (voluntary paid plan checkouts) — which may involve cross-border data processing under equivalent technical safeguards.',
          ],
        },
        {
          title: '6. Indonesian PDP Law (UU No. 27/2022) & Your Rights',
          body: [
            'Under Indonesia’s Personal Data Protection Law (UU No. 27 Tahun 2022 / UU PDP) and its implementing regulations, personal financial records are classified as Specific Personal Data and are processed strictly on the basis of your explicit consent and contractual service delivery.',
            'You have the full right to access and export your records (PDF, Excel, Word, CSV, or full account JSON), rectify inaccurate entries, withdraw consent (including opting out of optional AI features at any time), and permanently erase your account and data directly from Settings.',
            'If a personal data security incident ever occurs, StashinMe will notify affected users and relevant authorities within 3×24 hours in accordance with UU PDP obligations. For data protection inquiries or manual requests, contact support@stashinme.biz.id (handled within 3–7 business days).',
          ],
        },
        {
          title: '7. Preferences & Cookies',
          body: [
            'We use essential browser storage to keep you signed in and remember your chosen language, display theme, primary currency, and AI consent preference. We do not use third-party advertising trackers.',
          ],
        },
        {
          title: '8. Updates to This Policy',
          body: [
            'We may update this Privacy Policy from time to time as StashinMe and applicable regulations evolve. When we do, we will update the date at the top of this page.',
          ],
        },
      ]
    : [
        {
          title: '1. Informasi yang Anda Berikan',
          body: [
            'Saat Anda mendaftar menggunakan email atau akun Google, kami menerima informasi dasar berupa alamat email, nama, dan foto profil agar kami dapat mengenali akun serta menyesuaikan tampilan ruang kerja Anda.',
            'Kami juga menyimpan catatan keuangan yang Anda masukkan sendiri, seperti transaksi, daftar dompet, anggaran, target tabungan, catatan grup bersama, serta foto struk yang Anda unggah.',
          ],
        },
        {
          title: '2. Masuk Menggunakan Akun Google',
          body: [
            'Jika Anda memilih masuk dengan Google, StashinMe hanya meminta alamat email serta nama dan foto profil dasar Anda. Kami tidak pernah meminta akses ke isi Gmail, file Google Drive, kontak, maupun kalender Anda.',
            'Data yang diterima dari Google hanya digunakan untuk proses masuk dan pengelolaan akun StashinMe sesuai dengan Google API Services User Data Policy, termasuk ketentuan Limited Use. Kami tidak pernah menjual data akun Google Anda atau menggunakannya untuk iklan.',
          ],
        },
        {
          title: '3. Cara Kami Menggunakan Data Anda',
          body: [
            'Data Anda digunakan semata-mata untuk menjalankan pencatatan keuangan pribadi dan grup, menampilkan konversi mata uang, serta mengirimkan email penting terkait akun (seperti verifikasi atau atur ulang kata sandi) dari noreply@stashinme.biz.id.',
            'Kami juga menyimpan riwayat aktivitas penting agar Anda dapat memantau perubahan dan menjaga keamanan akun.',
          ],
        },
        {
          title: '4. Pemrosesan Struk dengan AI (Google Gemini)',
          body: [
            'Fitur pindai struk AI bersifat opsional dan hanya berjalan saat Anda memilih gambar struk serta memberikan persetujuan eksplisit. Sebelum diunggah, gambar dikompresi langsung di browser perangkat Anda untuk meminimalkan ukuran data.',
            'Gambar struk dikirim sementara ke Google Gemini API dengan penyimpanan interaksi sisi server dinonaktifkan (store: false) semata-mata untuk mengekstrak nominal, tanggal, kategori, dan ringkasan transaksi. Foto struk Anda tidak pernah dijual atau dipakai untuk iklan.',
            'Jika disimpan sesuai kuota paket Anda, arsip struk terkompresi disimpan pada penyimpanan privat terenkripsi yang hanya dapat diakses oleh akun Anda.',
          ],
        },
        {
          title: '5. Kerahasiaan Catatan & Pemroses Data',
          body: [
            'Seluruh catatan keuangan Anda sepenuhnya milik Anda. Catatan pribadi terisolasi ketat pada akun Anda (melalui Row-Level Security), sedangkan catatan grup hanya dapat diakses oleh kolega yang Anda undang dan setujui.',
            'Untuk mengoperasikan StashinMe secara andal, kami bekerja sama dengan penyedia infrastruktur terpercaya — Vercel (hosting aplikasi), Supabase (basis data PostgreSQL terenkripsi, autentikasi, dan penyimpanan privat), Google Gemini API (ekstraksi struk AI opsional), serta Midtrans/PayPal (pembayaran paket berbayar sukarela) — yang dapat melibatkan pemrosesan lintas batas negara dengan standar perlindungan keamanan setara.',
          ],
        },
        {
          title: '6. Kepatuhan UU PDP (UU No. 27 Tahun 2022) & Hak Subjek Data',
          body: [
            'Sesuai Undang-Undang Pelindungan Data Pribadi (UU No. 27 Tahun 2022 / UU PDP) beserta peraturan pelaksananya, data keuangan pribadi termasuk Data Pribadi yang Bersifat Spesifik dan diproses secara sah semata-mata berdasarkan persetujuan eksplisit Anda serta pemenuhan layanan aplikasi.',
            'Anda memiliki hak penuh atas data Anda: hak mengakses dan mengekspor salinan data (PDF E-Statement, Excel, Word, CSV, maupun JSON akun), hak memperbaiki data yang tidak akurat, hak menarik kembali persetujuan (termasuk tidak menggunakan fitur AI kapan saja), serta hak menghapus akun dan seluruh data secara permanen langsung dari menu Pengaturan.',
            'Apabila terjadi insiden kegagalan pelindungan data pribadi, StashinMe berkomitmen menyampaikan pemberitahuan tertulis kepada pengguna terdampak dan otoritas berwenang paling lambat 3×24 jam sesuai ketentuan UU PDP. Untuk pertanyaan pelindungan data atau permintaan manual, hubungi support@stashinme.biz.id (diproses maksimal 3–7 hari kerja).',
          ],
        },
        {
          title: '7. Preferensi & Cookie',
          body: [
            'Kami hanya menyimpan informasi penting di browser agar Anda tetap masuk ke akun serta mengingat pilihan bahasa, tema tampilan, mata uang utama, dan status persetujuan pemindaian AI Anda. Kami tidak memasang pelacak iklan pihak ketiga.',
          ],
        },
        {
          title: '8. Perubahan Kebijakan',
          body: [
            'Kebijakan Privasi ini dapat diperbarui sewaktu-waktu seiring perkembangan layanan StashinMe maupun peraturan perundang-undangan yang berlaku. Setiap pembaruan akan ditandai dengan perubahan tanggal di bagian atas halaman ini.',
          ],
        },
      ];

  return (
    <LegalDocumentLayout
      isEn={isEn}
      activePage="privacy"
      title={isEn ? 'Privacy Policy' : 'Kebijakan Privasi'}
      updatedLabel={
        isEn
          ? 'Last updated: December 29, 2026 · stashinme.biz.id'
          : 'Terakhir diperbarui: 29 Desember 2026 · stashinme.biz.id'
      }
      intro={
        isEn
          ? 'Your financial records are personal. This page explains in plain language what information StashinMe collects, how we use it, and how you stay in control of your data.'
          : 'Catatan keuangan bersifat pribadi. Halaman ini menjelaskan secara sederhana data apa saja yang dikumpulkan StashinMe, bagaimana kami menggunakannya, serta kendali penuh yang Anda miliki atas data Anda.'
      }
      sections={sections}
    />
  );
}
