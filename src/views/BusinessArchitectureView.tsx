import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { PageHeader, SectionCard } from '../components/ui';
import { BusinessLogicWorkflowView } from './BusinessLogicWorkflowView';
import type { ModelResponse, NavModuleId, UserRole } from '../types/platform';

type ArchitectureSection = 'overview' | 'data' | 'workflows';

interface BusinessArchitectureViewProps {
  data: ModelResponse;
  darkMode: boolean;
  onNavigate: (id: NavModuleId) => void;
  onInspectTrace: (key: string) => void;
  availableModules: ReadonlySet<NavModuleId>;
  activeRole: UserRole;
}

const businessFlow = [
  {
    title: 'Pesanan dicatat',
    detail: 'Kasir memilih menu, mencatat kanal penjualan, lalu menerima pembayaran. Sistem menyimpan pesanan, baris item, sesi kasir, dan pembayaran.',
    tables: ['sales_orders', 'sales_order_items', 'sales_payments'],
    module: 'pos' as NavModuleId,
    action: 'Buka kasir',
  },
  {
    title: 'Dapur menyiapkan',
    detail: 'Pesanan diteruskan ke tiket dapur. Kru mengubah status dari baru, disiapkan, hingga siap diserahkan.',
    tables: ['kitchen_order_tickets', 'kitchen_ticket_items'],
    module: 'kds' as NavModuleId,
    action: 'Buka layar dapur',
  },
  {
    title: 'Bahan dan stok diperbarui',
    detail: 'Resep menghubungkan produk dengan bahan. Penjualan, penerimaan barang, pemindahan, dan waste tercatat sebagai pergerakan stok.',
    tables: ['recipes', 'ingredients', 'inventory_ledger'],
    module: 'inventory' as NavModuleId,
    action: 'Buka persediaan',
  },
  {
    title: 'Pembelian dipantau',
    detail: 'Kebutuhan stok menjadi permintaan pembelian, lalu diteruskan ke pemasok, purchase order, penerimaan (GRN), dan pencocokan tagihan.',
    tables: ['purchase_requisitions', 'purchase_orders', 'goods_receipts'],
    module: 'procurement' as NavModuleId,
    action: 'Buka pengadaan',
  },
  {
    title: 'Keuangan dirapikan',
    detail: 'Pembayaran dan penerimaan barang dapat ditautkan ke jurnal. Setiap jurnal memiliki baris debit-kredit dan akun buku besar.',
    tables: ['journal_entries', 'journal_lines', 'chart_of_accounts'],
    module: 'accounting' as NavModuleId,
    action: 'Buka akuntansi',
  },
  {
    title: 'Pemilik mengambil keputusan',
    detail: 'Ringkasan penjualan, biaya, tenaga kerja, dan stok membantu pemilik membandingkan gerai serta menentukan langkah berikutnya.',
    tables: ['outlets', 'sales_orders', 'inventory_ledger'],
    module: 'bi' as NavModuleId,
    action: 'Buka analitik',
  },
];

const businessModules: Array<{
  title: string;
  purpose: string;
  handoff: string;
  workspaces: Array<{ id: NavModuleId; label: string }>;
}> = [
  {
    title: 'Penjualan dan pelanggan',
    purpose: 'Mencatat pesanan, kanal, pembayaran, diskon, dan hubungan pelanggan.',
    handoff: 'Pesanan diteruskan ke dapur dan menjadi sumber angka penjualan.',
    workspaces: [
      { id: 'pos', label: 'Kasir' },
      { id: 'pos_orders', label: 'Pesanan' },
      { id: 'pos_payments', label: 'Pembayaran' },
      { id: 'crm', label: 'Pelanggan' },
    ],
  },
  {
    title: 'Menu dan dapur',
    purpose: 'Mengelola produk, resep, tiket dapur, waktu persiapan, dan kualitas makanan.',
    handoff: 'Resep menentukan bahan yang digunakan; tiket dapur menunjukkan pekerjaan yang harus disiapkan.',
    workspaces: [
      { id: 'product_menu', label: 'Katalog menu' },
      { id: 'recipe_bom', label: 'Resep dan bahan' },
      { id: 'kds', label: 'Layar dapur' },
      { id: 'food_qa', label: 'Mutu makanan' },
    ],
  },
  {
    title: 'Persediaan dan pemasok',
    purpose: 'Melacak stok, lokasi simpan, kebutuhan pembelian, penerimaan, dan tagihan pemasok.',
    handoff: 'Barang yang lolos pemeriksaan menambah saldo stok dan menjadi dokumen pendukung utang.',
    workspaces: [
      { id: 'inventory', label: 'Persediaan' },
      { id: 'warehouse', label: 'Gudang' },
      { id: 'procurement', label: 'Pengadaan' },
    ],
  },
  {
    title: 'Tim dan gerai',
    purpose: 'Mengatur tenaga kerja, jadwal, kesiapan gerai, dan pemeliharaan peralatan.',
    handoff: 'Data shift dan kondisi gerai membantu manajer menjaga layanan tetap berjalan.',
    workspaces: [
      { id: 'workforce', label: 'Tim dan jadwal' },
      { id: 'operations', label: 'Operasi gerai' },
      { id: 'maintenance', label: 'Pemeliharaan' },
    ],
  },
  {
    title: 'Keuangan dan kendali',
    purpose: 'Menyatukan biaya, kas, pajak, jurnal, persetujuan, dan laporan.',
    handoff: 'Dokumen operasional yang lengkap memudahkan rekonsiliasi dan penutupan periode.',
    workspaces: [
      { id: 'accounting', label: 'Akuntansi' },
      { id: 'finance', label: 'Keuangan' },
      { id: 'expenses', label: 'Biaya operasional' },
      { id: 'approvals', label: 'Persetujuan' },
    ],
  },
  {
    title: 'Analitik dan pertumbuhan',
    purpose: 'Membaca performa gerai, risiko, peluang pasar, dan kesiapan ekspansi.',
    handoff: 'Angka yang berasal dari transaksi dan operasi menjadi dasar keputusan pemilik.',
    workspaces: [
      { id: 'bi', label: 'Analitik bisnis' },
      { id: 'executive', label: 'Ringkasan bisnis' },
      { id: 'expansion', label: 'Ekspansi' },
    ],
  },
];

const erdRelationships = [
  { from: 'outlets', relation: '1 gerai memiliki banyak sesi kasir', to: 'pos_sessions', note: 'Sesi mencatat kas awal, transaksi, dan penutupan.' },
  { from: 'outlets', relation: '1 gerai menerima banyak pesanan', to: 'sales_orders', note: 'Setiap pesanan memiliki outlet asal.' },
  { from: 'pos_sessions', relation: '1 sesi memuat banyak pesanan (opsional)', to: 'sales_orders', note: 'Pesanan dapat ditautkan ke sesi kasir yang sedang berjalan.' },
  { from: 'sales_orders', relation: '1 pesanan memiliki banyak item', to: 'sales_order_items', note: 'Item menyimpan produk, jumlah, harga, dan instruksi.' },
  { from: 'products', relation: '1 produk muncul di banyak item pesanan', to: 'sales_order_items', note: 'Nama dan SKU juga disimpan sebagai snapshot pada item.' },
  { from: 'sales_orders', relation: '1 pesanan dapat memiliki banyak pembayaran', to: 'sales_payments', note: 'Mendukung pembayaran bertahap dan status settlement.' },
  { from: 'products', relation: 'banyak produk memakai banyak bahan melalui resep', to: 'recipes → ingredients', note: 'Tabel recipes menyimpan takaran dan yield per produk.' },
  { from: 'sales_orders', relation: '1 pesanan dapat memiliki tiket dapur', to: 'kitchen_order_tickets', note: 'Tiket menyimpan status persiapan dan antrean.' },
  { from: 'suppliers', relation: '1 pemasok melayani banyak pesanan pembelian', to: 'purchase_orders', note: 'Purchase order mencatat gerai, bahan, jumlah, dan biaya.' },
  { from: 'purchase_orders', relation: '1 pesanan pembelian memiliki banyak baris', to: 'purchase_order_items', note: 'Baris memecah bahan, jumlah, harga, dan nilai.' },
  { from: 'purchase_orders', relation: '1 pesanan pembelian dapat diterima beberapa kali', to: 'goods_receipts', note: 'Penerimaan mencatat hasil pemeriksaan dan jumlah yang diterima.' },
  { from: 'goods_receipts', relation: '1 penerimaan memiliki banyak item', to: 'goods_receipt_items', note: 'Item mencatat jumlah diterima, ditolak, batch, dan masa kedaluwarsa.' },
  { from: 'ingredients', relation: '1 bahan memiliki banyak catatan mutasi', to: 'inventory_ledger', note: 'Ledger menyimpan pembelian, pemakaian, transfer, waste, dan koreksi stok.' },
  { from: 'journal_entries', relation: '1 jurnal memiliki banyak baris akun', to: 'journal_lines → chart_of_accounts', note: 'Setiap baris merujuk ke akun dan mencatat debit atau kredit.' },
];

const architectureSections: Array<{ id: ArchitectureSection; label: string }> = [
  { id: 'overview', label: 'Alur dan modul' },
  { id: 'data', label: 'Hubungan data (ERD)' },
  { id: 'workflows', label: 'Rincian workflow' },
];

export function BusinessArchitectureView({
  data,
  darkMode,
  onNavigate,
  onInspectTrace,
  availableModules,
  activeRole,
}: BusinessArchitectureViewProps) {
  const [section, setSection] = useState<ArchitectureSection>('overview');
  const visibleModules = useMemo(
    () => businessModules.map((module) => ({
      ...module,
      workspaces: module.workspaces.filter(({ id }) => availableModules.has(id)),
    })).filter((module) => module.workspaces.length > 0),
    [availableModules],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Peta sistem bisnis"
        title="Dari pesanan gerai sampai keputusan pemilik"
        subtitle="Ikuti bagaimana tim, menu, persediaan, pemasok, dan keuangan saling menyambungkan pekerjaan harian restoran."
      />

      <nav aria-label="Bagian arsitektur bisnis" className="flex flex-wrap gap-2">
        {architectureSections.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={section === id}
            onClick={() => setSection(id)}
            className={`min-h-10 rounded-md border px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              section === id
                ? 'border-blue-700 bg-blue-700 font-semibold text-white'
                : 'border-slate-400 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {section === 'overview' && (
        <div className="space-y-5">
          <SectionCard
            title="Siklus satu pesanan"
            subtitle="Setiap langkah meninggalkan catatan yang bisa ditelusuri oleh tim yang berwenang."
          >
            <ol className="divide-y divide-slate-200 dark:divide-slate-700">
              {businessFlow.map((step, index) => (
                <li key={step.title} className="grid gap-3 py-4 sm:grid-cols-[2rem_minmax(0,1fr)_auto] sm:items-start">
                  <span className="font-mono text-sm font-semibold tabular-nums text-blue-800 dark:text-blue-300">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{step.detail}</p>
                    <p className="mt-2 break-words font-mono text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      Tabel: {step.tables.join(' · ')}
                    </p>
                  </div>
                  {availableModules.has(step.module) && (
                    <button
                      type="button"
                      onClick={() => onNavigate(step.module)}
                      className="inline-flex min-h-10 items-center gap-1 self-start text-sm font-semibold text-blue-800 hover:underline dark:text-blue-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                    >
                      {step.action}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </SectionCard>

          <SectionCard
            title="Modul yang menyambungkan pekerjaan"
            subtitle={`Ditampilkan sesuai akses baca pada role preview ${activeRole.replaceAll('_', ' ')}.`}
          >
            {visibleModules.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Belum ada modul bisnis yang ditetapkan untuk role preview ini. Pemilik dapat mengaturnya di Access & system settings.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-700">
                {visibleModules.map((module) => (
                  <li key={module.title} className="grid gap-2 py-4 sm:grid-cols-[minmax(12rem,0.8fr)_minmax(0,1.4fr)]">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{module.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{module.purpose}</p>
                    </div>
                    <div>
                      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{module.handoff}</p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                        {module.workspaces.map(({ id, label }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onNavigate(id)}
                            className="min-h-10 text-sm font-semibold text-blue-800 hover:underline dark:text-blue-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Peta ini menjelaskan cara kerja bisnis dan modul yang ditampilkan. Role preview hanya simulasi antarmuka, bukan pengamanan API.
          </p>
        </div>
      )}

      {section === 'data' && (
        <div className="space-y-5">
          <SectionCard
            title="ERD bisnis inti"
            subtitle="Ringkasan relasi foreign key yang paling dekat dengan transaksi gerai. Ini bukan seluruh tabel dalam basis data."
          >
            <ol className="divide-y divide-slate-200 dark:divide-slate-700">
              {erdRelationships.map((relationship) => (
                <li key={`${relationship.from}-${relationship.to}`} className="grid gap-1 py-3 sm:grid-cols-[minmax(9rem,0.8fr)_minmax(15rem,1.5fr)_minmax(9rem,0.8fr)] sm:items-start">
                  <code className="break-words font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {relationship.from}
                  </code>
                  <div>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{relationship.relation}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{relationship.note}</p>
                  </div>
                  <code className="break-words font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {relationship.to}
                  </code>
                </li>
              ))}
            </ol>
          </SectionCard>

          <SectionCard title="Cara membaca hubungan">
            <ul className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <li><strong className="text-slate-900 dark:text-slate-100">Foreign key (FK)</strong> menghubungkan satu catatan ke catatan lain, misalnya pesanan ke outlet.</li>
              <li><strong className="text-slate-900 dark:text-slate-100">Satu-ke-banyak</strong> berarti satu sesi kasir dapat memuat banyak pesanan.</li>
              <li><strong className="text-slate-900 dark:text-slate-100">Banyak-ke-banyak</strong> antara produk dan bahan dijembatani oleh tabel resep, yang juga menyimpan takaran.</li>
              <li>Nama tabel teknis dipertahankan agar tim dapat mencocokkan peta ini dengan data dan API yang sudah berjalan.</li>
            </ul>
          </SectionCard>
        </div>
      )}

      {section === 'workflows' && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-blue-800 dark:text-blue-300" aria-hidden="true" />
            <p>
              Rincian ini memperlihatkan aturan dan perpindahan data antarproses bisnis. Untuk menjalankan pekerjaan harian, buka modul yang sudah diberikan pada role Anda.
            </p>
          </div>
          <BusinessLogicWorkflowView
            data={data}
            darkMode={darkMode}
            onNavigate={onNavigate}
            onInspectTrace={(key) => {
              if (key) onInspectTrace(key);
            }}
          />
        </div>
      )}

    </div>
  );
}
