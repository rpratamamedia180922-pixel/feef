import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { EChartBox } from '../components/EChartBox';
import { InteractiveDriverTree } from '../components/diagrams/InteractiveDriverTree';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { PageHeader, SectionCard, StatCard } from '../components/ui';
import { formatIDR, formatPct } from '../lib/formatters';
import type { ModelResponse, NavModuleId } from '../types/platform';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  GitBranch,
  Layers,
  Network,
  SlidersHorizontal,
  Workflow,
} from 'lucide-react';

interface SubmoduleLogic {
  name: string;
  inputFrom: string;
  logicSummary: string;
  outputTo: string;
}

interface ModuleLogicNode {
  code: string;
  title: string;
  layer: 'STRATEGY' | 'COMMERCIAL_OPS' | 'FINANCE_CAPITAL' | 'DECISION_BI';
  layerLabel: string;
  navId: NavModuleId;
  x: number;
  y: number;
  upstream: string[];
  downstream: string[];
  persuasiveNarrative: string;
  technicalFormulaNote: string;
  submodules: SubmoduleLogic[];
}

const MODULE_LOGIC_NODES: ModuleLogicNode[] = [
  {
    code: 'MOD-00',
    title: '00 · Central Assumptions Hub',
    layer: 'STRATEGY',
    layerLabel: 'Fondasi & Kontrol',
    navId: 'assumptions',
    x: 80,
    y: 120,
    upstream: ['Kebijakan Manajemen & Target Pemilik'],
    downstream: ['MOD-01', 'MOD-03', 'MOD-06', 'MOD-08', 'MOD-09', 'MOD-10', 'MOD-11', 'MOD-12', 'MOD-13'],
    persuasiveNarrative:
      'Semua angka di platform ini berawal dari satu pintu kendali yang disiplin. Ketika Anda mengubah satu driver di Assumptions Hub—seperti tingkat inflasi menu, target Debt Weight, atau DSO aggregator—sistem langsung menyebarkan perubahan tersebut secara deterministik ke seluruh proyeksi 36 bulan tanpa risiko formula terputus atau input ganda.',
    technicalFormulaNote: 'Single Source of Truth · Versioned Parameters · Model Lock Guard',
    submodules: [
      {
        name: 'Global Model Control Panel',
        inputFrom: 'Kebijakan Perusahaan',
        logicSummary: 'Mengunci Horizon Forecast (12–60 bulan), Active Scenario, Calculation Version (vA/vB), dan Model Lock.',
        outputTo: 'Seluruh Calculation Engine',
      },
      {
        name: 'Cross-Module Parametric Grid',
        inputFrom: 'Owner, FP&A, Ops, Tax Lead',
        logicSummary: 'Menyimpan 30+ driver numerik terklasifikasi (INPUT, ASSUMPTION, SOURCE-DERIVED) lengkap dengan version_number.',
        outputTo: 'MOD-01 s.d. MOD-14',
      },
    ],
  },
  {
    code: 'MOD-01',
    title: '01 · Business Strategy & Architecture',
    layer: 'STRATEGY',
    layerLabel: 'Fondasi & Kontrol',
    navId: 'strategy',
    x: 240,
    y: 60,
    upstream: ['MOD-00'],
    downstream: ['MOD-02', 'MOD-03', 'MOD-12', 'MOD-14'],
    persuasiveNarrative:
      'Strategi bukan sekadar dokumen presentasi, melainkan cetak biru ekonomi yang terhubung langsung ke angka keuangan. Modul ini menerjemahkan Business Model Canvas, Problem-Solution Mapping, dan fase Lifecycle menjadi target EBITDA Margin dan ambang KPI yang terukur di seluruh fase pertumbuhan.',
    technicalFormulaNote: 'Business Model Canvas → Value Driver Tree → KPI Thresholds (Target / Warning / Critical)',
    submodules: [
      {
        name: 'Business Model Designer & Canvas',
        inputFrom: 'MOD-00 Profile',
        logicSummary: 'Merumuskan Value Proposition, Channel Strategy, dan Target Margin jangka panjang.',
        outputTo: 'MOD-03 Commercial Mix & MOD-12 Expansion',
      },
      {
        name: 'KPI Library & Lifecycle Phases',
        inputFrom: 'Live Model Output',
        logicSummary: 'Membandingkan KPI aktual (Food Cost %, Labor %, EBITDA %, Liquidity) terhadap batas target per fase bulan.',
        outputTo: 'MOD-14 Business Intelligence Scorecard',
      },
    ],
  },
  {
    code: 'MOD-02',
    title: '02 · Feasibility & Market Intelligence',
    layer: 'STRATEGY',
    layerLabel: 'Fondasi & Kontrol',
    navId: 'feasibility',
    x: 240,
    y: 190,
    upstream: ['MOD-00', 'MOD-01'],
    downstream: ['MOD-03', 'MOD-04', 'MOD-12'],
    persuasiveNarrative:
      'Sebelum modal ditanamkan pada gerai baru, kelayakan pasar harus dibuktikan dengan data. Modul ini menyaring potensi pasar TAM/SAM/SOM, menghitung rasio sehat LTV terhadap CAC, serta memberi skor objektif pada kandidat lokasi agar setiap keputusan ekspansi berdiri di atas bukti riset yang dapat ditelusuri sumbernya.',
    technicalFormulaNote: 'SOM = SAM × Penetration % · LTV = AOV × Freq × 12 × Repeat % × Gross Margin · LTV:CAC > 3x',
    submodules: [
      {
        name: 'Market Sizing & Customer Intelligence',
        inputFrom: 'Riset Pasar & Data Historis',
        logicSummary: 'Menghitung kapasitas serapan SOM, frekuensi belanja bulanan, dan kelayakan akuisisi pelanggan (LTV vs CAC).',
        outputTo: 'MOD-03 Transaction Forecasting',
      },
      {
        name: 'Location Scoring & Industry Benchmarks',
        inputFrom: 'Survei Foot Traffic & Kompetitor',
        logicSummary: 'Menghitung Composite Score lokasi dari aksesibilitas, kepadatan target, dan estimasi sewa terhadap benchmark industri.',
        outputTo: 'MOD-04 Outlet Registration & MOD-12 Pipeline',
      },
    ],
  },
  {
    code: 'MOD-03',
    title: '03 · Commercial, Sales & Revenue',
    layer: 'COMMERCIAL_OPS',
    layerLabel: 'Komersial & Operasi',
    navId: 'commercial',
    x: 420,
    y: 75,
    upstream: ['MOD-00', 'MOD-01', 'MOD-02'],
    downstream: ['MOD-04', 'MOD-06', 'MOD-08'],
    persuasiveNarrative:
      'Omzet yang sehat tidak terjadi secara kebetulan; ia dibentuk oleh kombinasi menu, harga, promosi, dan kanal penjualan yang presisi. Melalui Menu Engineering (Star, Plowhorse, Puzzle, Dog) dan alokasi Channel Mix, modul ini tidak hanya menghitung Net Revenue, tetapi juga membongkar apakah kenaikan omzet berasal dari volume transaksi, AOV, atau pengorbanan diskon.',
    technicalFormulaNote: 'Weighted ASP = Σ(Price × Mix %) · Net Revenue = Gross Revenue × (1 − Promo Discount %) · Channel Fee = Mix × (Comm + MDR)',
    submodules: [
      {
        name: 'Product SKU & Menu Engineering',
        inputFrom: 'MOD-05 Recipe BOM Cost',
        logicSummary: 'Mengklasifikasikan menu berdasarkan popularitas dan Contribution Margin untuk mengoptimalkan Weighted ASP.',
        outputTo: 'MOD-06 Revenue & Packaging Engine',
      },
      {
        name: 'Sales Channel, Promo ROI & Revenue Intelligence',
        inputFrom: 'MOD-00 Promo Depth & Traffic',
        logicSummary: 'Mengukur incremental lift promosi, biaya komisi GoFood/GrabFood, serta melakukan dekomposisi varians omzet 9 faktor.',
        outputTo: 'MOD-06 COGS Channel Fees & MOD-08 Top-Line',
      },
    ],
  },
  {
    code: 'MOD-04',
    title: '04 · Outlet Operations & Workforce',
    layer: 'COMMERCIAL_OPS',
    layerLabel: 'Komersial & Operasi',
    navId: 'operations',
    x: 420,
    y: 205,
    upstream: ['MOD-00', 'MOD-02', 'MOD-03'],
    downstream: ['MOD-05', 'MOD-06', 'MOD-07'],
    persuasiveNarrative:
      'Di sinilah rencana bisnis bertemu realitas lantai operasional setiap hari. Setiap outlet memiliki kurva ramp-up awal, batas kapasitas dapur per jam, jadwal shift kru, dan rekonsiliasi kas harian. Ketika transaksi POS tercatat, sistem otomatis memeriksa batas kapasitas dapur sekaligus menyambungkan beban gaji plus BPJS ke engine biaya.',
    technicalFormulaNote: 'Eff Daily Tx = MIN(Mature Tx × RampFactor, KitchenCap/hr × OpHours) · Loaded Payroll = Base Salary × (1 + Employer Load %)',
    submodules: [
      {
        name: 'Outlet Capacity, Ramp-Up & Checklists',
        inputFrom: 'MOD-02 Lokasi & MOD-00 Jam Operasional',
        logicSummary: 'Mengukur bottleneck kapasitas kursi vs dapur dan menampung log opening/closing serta selisih kas shift.',
        outputTo: 'MOD-06 Store Opex & MOD-14 Scorecard',
      },
      {
        name: 'POS Terminal & Workforce Payroll',
        inputFrom: 'MOD-03 SKU & Roster Karyawan',
        logicSummary: 'Mencatat transaksi kasir, refund/void, jadwal shift, lembur, dan eskalasi upah tahunan (UMR).',
        outputTo: 'MOD-05 Deplesi Stok & MOD-07 Jurnal POS',
      },
    ],
  },
  {
    code: 'MOD-05',
    title: '05 · Inventory, BOM & Procurement',
    layer: 'COMMERCIAL_OPS',
    layerLabel: 'Komersial & Operasi',
    navId: 'inventory',
    x: 590,
    y: 205,
    upstream: ['MOD-00', 'MOD-03', 'MOD-04'],
    downstream: ['MOD-06', 'MOD-07', 'MOD-08'],
    persuasiveNarrative:
      'Kebocoran margin restoran sering bersembunyi di dapur dan gudang bahan baku. Modul ini menghubungkan setiap SKU menu dengan Recipe BOM (gramasi & yield %), memicu peringatan Reorder Point saat stok mendekati Safety Stock, serta meneruskan siklus Purchase Order hingga Goods Receipt ke buku besar akuntansi secara otomatis.',
    technicalFormulaNote: 'BOM Cost = Σ((Qty / Yield %) × Ingredient Cost) · Effective Food Cost % = (Base Food % + Δ) × (1 + Waste %) − CK Savings %',
    submodules: [
      {
        name: 'Recipe BOM, Yield & Waste Control',
        inputFrom: 'MOD-04 POS Sales & Bahan Baku',
        logicSummary: 'Menghitung pemakaian teoritis bahan baku per porsi terjual serta mencatat waste/spoilage.',
        outputTo: 'MOD-06 Theoretical Food Cost & MOD-03 Margin SKU',
      },
      {
        name: 'Procurement Cycle (PR → PO → GRN → AP)',
        inputFrom: 'Safety Stock & Terms Supplier',
        logicSummary: 'Mengelola persetujuan PO, penerimaan barang ke stok gudang, retur supplier, dan termin utang (DPO).',
        outputTo: 'MOD-07 Jurnal Pembelian & MOD-08 Persediaan/AP',
      },
    ],
  },
  {
    code: 'MOD-06',
    title: '06 · Cost & Margin Engine',
    layer: 'FINANCE_CAPITAL',
    layerLabel: 'Keuangan, Pajak & Modal',
    navId: 'costengine',
    x: 590,
    y: 75,
    upstream: ['MOD-00', 'MOD-03', 'MOD-04', 'MOD-05', 'MOD-12'],
    downstream: ['MOD-08', 'MOD-11', 'MOD-13'],
    persuasiveNarrative:
      'Modul ini bertindak sebagai jantung kalkulasi profitabilitas operasional. Seluruh komponen COGS (bahan pangan, kemasan, komisi aggregator, MDR) bertemu dengan Opex toko, beban Central Kitchen, dan overhead kantor pusat—lengkap dengan pemisahan porsi biaya tetap vs variabel—untuk melahirkan angka Gross Profit dan EBITDA yang bersih.',
    technicalFormulaNote: 'Gross Profit = Net Revenue − Total COGS · EBITDA = Gross Profit − (Store Opex + HQ Opex + CK Opex)',
    submodules: [
      {
        name: 'COGS & Operating Leverage Engine',
        inputFrom: 'MOD-03 Revenue, MOD-04 Payroll/Rent, MOD-05 BOM',
        logicSummary: 'Mengagregasi biaya variabel dan tetap 36 bulan dengan eskalasi tahunan sewa, upah, dan HQ.',
        outputTo: 'MOD-08 Income Statement',
      },
      {
        name: 'Cost Intelligence Diagnostics',
        inputFrom: 'Perbandingan M1 vs M36 & Antar-Outlet',
        logicSummary: 'Mengukur sensitivitas EBITDA terhadap kenaikan 1% Food Cost dan pergeseran titik Break-Even transaksi.',
        outputTo: 'MOD-14 Management Decisions',
      },
    ],
  },
  {
    code: 'MOD-07',
    title: '07 · Accounting, GL & Period Control',
    layer: 'FINANCE_CAPITAL',
    layerLabel: 'Keuangan, Pajak & Modal',
    navId: 'accounting',
    x: 760,
    y: 205,
    upstream: ['MOD-04', 'MOD-05', 'MOD-09', 'MOD-10'],
    downstream: ['MOD-08', 'MOD-10', 'MOD-14'],
    persuasiveNarrative:
      'Kecepatan bisnis tetap membutuhkan disiplin pembukuan ganda yang ketat. Setiap transaksi POS, penerimaan barang gudang, hingga jurnal manual dan rekonsiliasi pajak wajib seimbang (Total Debit = Total Credit) sebelum masuk ke Chart of Accounts dan terkunci oleh Period Lock agar laporan historis tidak berubah tanpa jejak audit.',
    technicalFormulaNote: 'Σ Debit = Σ Credit · Unbalanced Rejection · Period Lock Guard (CLOSED Period Blocks Posting)',
    submodules: [
      {
        name: 'Automated Sub-Ledger & Manual Journals',
        inputFrom: 'MOD-04 POS & MOD-05 GRN',
        logicSummary: 'Membentuk entri jurnal berpasangan (Kas/AR, Persediaan, Utang, Pendapatan, COGS) serta jurnal penyesuaian/reversing.',
        outputTo: 'General Ledger & Trial Balance',
      },
      {
        name: 'Chart of Accounts & Period Lock',
        inputFrom: 'Kontrol Finance Controller',
        logicSummary: 'Menyediakan buku besar per kode akun dan mengunci periode tutup buku bulanan.',
        outputTo: 'MOD-08 Laporan Aktual & MOD-14 Audit Compliance',
      },
    ],
  },
  {
    code: 'MOD-08',
    title: '08 · Financial Statements & NWC',
    layer: 'FINANCE_CAPITAL',
    layerLabel: 'Keuangan, Pajak & Modal',
    navId: 'statements',
    x: 760,
    y: 75,
    upstream: ['MOD-00', 'MOD-06', 'MOD-07', 'MOD-09', 'MOD-10'],
    downstream: ['MOD-11', 'MOD-12', 'MOD-14'],
    persuasiveNarrative:
      'Tiga laporan keuangan utama terhubung dalam satu sirkuit akuntansi yang saling mengunci. Laba bersih dari Income Statement mengalir ke Retained Earnings di Balance Sheet, sementara perubahan modal kerja (DSO, DIO, DPO), CapEx, dan pendanaan membentuk Cash Flow Statement sehingga selisih neraca selalu nol.',
    technicalFormulaNote: 'NWC = AR(DSO) + Inv(DIO) − AP(DPO) · CFO = Net Income + D&A − ΔNWC · Balance Check = Assets − (Liab + Equity) = 0',
    submodules: [
      {
        name: '3-Statement Integrated Engine',
        inputFrom: 'MOD-06 EBITDA, MOD-09 D&A/Debt, MOD-10 Tax',
        logicSummary: 'Menyusun P&L, Balance Sheet, dan Cash Flow 36 bulan beserta pemeriksaan Balance Sheet Check = 0.',
        outputTo: 'MOD-11 Free Cash Flow & MOD-14 Reports',
      },
      {
        name: 'Working Capital & Budget vs Actual Variance',
        inputFrom: 'DSO/DIO/DPO & Target Anggaran',
        logicSummary: 'Menghitung perputaran kas operasional serta varians aktual terhadap budget dan forecast.',
        outputTo: 'MOD-12 Liquidity Gate & MOD-14 BI',
      },
    ],
  },
  {
    code: 'MOD-09',
    title: '09 · CapEx, Debt & Equity',
    layer: 'FINANCE_CAPITAL',
    layerLabel: 'Keuangan, Pajak & Modal',
    navId: 'capital',
    x: 930,
    y: 205,
    upstream: ['MOD-00', 'MOD-04', 'MOD-12'],
    downstream: ['MOD-07', 'MOD-08', 'MOD-11'],
    persuasiveNarrative:
      'Ekspansi gerai membutuhkan belanja modal yang terencana dan struktur pembiayaan yang aman. Modul ini mengonversi rencana CapEx gerai dan Central Kitchen menjadi beban penyusutan Straight-Line, menjadwalkan cicilan pokok serta bunga pinjaman bank, sekaligus melacak porsi kepemilikan pemegang saham dan kebijakan dividen.',
    technicalFormulaNote: 'Monthly Depr = Σ(Active CapEx / Useful Life Months) · Interest_m = Remaining Principal × (Rate / 12)',
    submodules: [
      {
        name: 'CapEx Register & Depreciation Schedule',
        inputFrom: 'MOD-04 Outlet CapEx & Aset Tambahan',
        logicSummary: 'Membandingkan Budget vs Realisasi CapEx serta menghitung akumulasi penyusutan per bulan.',
        outputTo: 'MOD-08 EBIT & Fixed Assets Net',
      },
      {
        name: 'Debt Amortization & Equity Cap Table',
        inputFrom: 'MOD-00 Initial Equity & Fasilitas Kredit',
        logicSummary: 'Menghitung arus kas pendanaan (CFF), beban bunga, dan struktur kepemilikan saham.',
        outputTo: 'MOD-08 Cash Flow & MOD-11 Net Debt',
      },
    ],
  },
  {
    code: 'MOD-10',
    title: '10 · Tax Management & Compliance',
    layer: 'FINANCE_CAPITAL',
    layerLabel: 'Keuangan, Pajak & Modal',
    navId: 'tax',
    x: 930,
    y: 75,
    upstream: ['MOD-00', 'MOD-03', 'MOD-07', 'MOD-08'],
    downstream: ['MOD-08', 'MOD-11', 'MOD-14'],
    persuasiveNarrative:
      'Kepatuhan pajak di industri F&B Indonesia memiliki aturan berlapis yang sering memicu salah hitung. Mesin pajak vB memisahkan PBJT daerah 10% agar tidak tercampur dengan PPN, lalu secara otomatis mengalihkan pajak penghasilan dari PPh Final UMKM 0,5% ke tarif PPh Badan Pasal 31E (11%) begitu omzet kumulatif tahunan menembus batas Rp 4,8 miliar.',
    technicalFormulaNote: 'Annual Turnover ≤ 4.8B → 0.5% × Net Rev (PP 55/2022) · > 4.8B → 11% × EBT (Pasal 31E) · Plus PPh 21/23/4(2)',
    submodules: [
      {
        name: 'Taxpayer Profile, PBJT & UMKM Cliff Engine',
        inputFrom: 'MOD-03 Net Revenue & MOD-08 EBT',
        logicSummary: 'Menerapkan transisi rezim pajak otomatis dan memonitor batas omzet fiskal.',
        outputTo: 'MOD-08 Income Tax & Cash Outflow',
      },
      {
        name: 'Withholding, Fiscal Reconciliation & Calendar',
        inputFrom: 'Payroll, Sewa Outlet & Koreksi Fiskal',
        logicSummary: 'Menghitung PPh 21/23/4(2), rekonsiliasi laba komersial ke fiskal, serta status setor/lapor SPT bulanan.',
        outputTo: 'MOD-14 Governance & Audit',
      },
    ],
  },
  {
    code: 'MOD-11',
    title: '11 · Investment & DCF Valuation',
    layer: 'DECISION_BI',
    layerLabel: 'Valuasi, Ekspansi & BI',
    navId: 'valuation',
    x: 1100,
    y: 75,
    upstream: ['MOD-00', 'MOD-06', 'MOD-08', 'MOD-09', 'MOD-10'],
    downstream: ['MOD-12', 'MOD-13', 'MOD-14'],
    persuasiveNarrative:
      'Pada akhirnya, pemilik dan investor menilai bisnis dari kemampuannya menciptakan nilai tunai di atas biaya modalnya. Modul ini mendiskontokan Free Cash Flow to Firm (FCFF) 36 bulan beserta Terminal Value menggunakan WACC berbasis CAPM, lalu menyajikan NPV, IRR, ROIC, dan Payback Period secara transparan lengkap dengan matriks sensitivitas.',
    technicalFormulaNote: 'FCFF = EBIT(1 − t) + D&A − CapEx − ΔNWC · EV = PV(FCFF) + PV(Terminal Value @ WACC) · Equity = EV − Net Debt',
    submodules: [
      {
        name: 'WACC (CAPM) & Discounted Cash Flow',
        inputFrom: 'MOD-00 Rf/ERP/Beta & MOD-08 FCFF',
        logicSummary: 'Menghitung Cost of Equity, After-tax Cost of Debt, WACC, Enterprise Value, dan NPV.',
        outputTo: 'MOD-12 Investment Gate & MOD-14 Executive',
      },
      {
        name: 'Unit Economics & WACC × Terminal Growth Matrix',
        inputFrom: 'MOD-06 Margin & MOD-09 CapEx',
        logicSummary: 'Menghitung Contribution Margin/Tx, Break-Even Point outlet, Payback Period, dan uji sensitivitas valuasi.',
        outputTo: 'MOD-13 Risk Lab & MOD-14 Verdict',
      },
    ],
  },
  {
    code: 'MOD-12',
    title: '12 · Expansion & Central Kitchen',
    layer: 'DECISION_BI',
    layerLabel: 'Valuasi, Ekspansi & BI',
    navId: 'expansion',
    x: 1100,
    y: 205,
    upstream: ['MOD-01', 'MOD-02', 'MOD-04', 'MOD-08', 'MOD-11'],
    downstream: ['MOD-06', 'MOD-09', 'MOD-14'],
    persuasiveNarrative:
      'Ekspansi cepat tanpa kendali likuiditas adalah jebakan klasik bisnis kuliner. Modul ini menguji setiap rencana penambahan outlet terhadap 4 Expansion Gates (stabilitas EBITDA gerai lama, cadangan kas minimum Rp 450 juta, NPV positif, dan utilisasi kapasitas), sekaligus menghitung apakah investasi Central Kitchen memberi penghematan Food Cost yang lebih besar daripada Opex bulanannya.',
    technicalFormulaNote: 'CK Net Benefit = (Net Rev × Food Savings %) − CK Monthly Opex · Gate Check = PASS / CONDITIONAL / FAIL',
    submodules: [
      {
        name: 'Central Kitchen Economics Configurator',
        inputFrom: 'Total Net Revenue & Kapasitas Produksi',
        logicSummary: 'Memodelkan CapEx & Opex dapur pusat serta efisiensi Food Cost % pada mesin vB.',
        outputTo: 'MOD-06 Food Cost % & MOD-09 CapEx',
      },
      {
        name: 'Multi-Outlet P&L & Expansion Gates',
        inputFrom: 'MOD-08 Cash Runway & MOD-11 NPV',
        logicSummary: 'Menilai kelayakan pembukaan gerai ke-4, ke-5, dan seterusnya berdasarkan ambang gate yang dapat dikonfigurasi.',
        outputTo: 'MOD-14 Expansion Verdict',
      },
    ],
  },
  {
    code: 'MOD-13',
    title: '13 · Scenario & Risk Lab',
    layer: 'DECISION_BI',
    layerLabel: 'Valuasi, Ekspansi & BI',
    navId: 'risk',
    x: 1270,
    y: 205,
    upstream: ['MOD-00', 'MOD-06', 'MOD-11'],
    downstream: ['MOD-14'],
    persuasiveNarrative:
      'Proyeksi satu garis lurus jarang bertahan menghadapi gejolak pasar nyata. Di laboratorium ini, Anda dapat menguji skenario CUSTOM, memetakan pengungkit paling sensitif lewat Tornado Chart, menjalankan Stress Test ekstrem, hingga memutar 1.000+ simulasi Monte Carlo untuk melihat probabilitas NPV negatif dan risiko kekurangan kas sebelum terjadi.',
    technicalFormulaNote: 'Monte Carlo (Seeded PRNG) → P5/P50/P95 NPV · Prob(NPV < 0) · Prob(Cash < 0) · Tornado Sensitivity Δ',
    submodules: [
      {
        name: 'Custom Scenario, Tornado & Stress Test',
        inputFrom: 'Multiplier Tx, AOV, Food Cost, Labor, Rent, WACC',
        logicSummary: 'Mengukur rentang dampak setiap asumsi terhadap NPV dan ketahanan arus kas dalam skenario krisis.',
        outputTo: 'MOD-14 Risk-Adjusted Decision',
      },
      {
        name: 'Monte Carlo & Risk Register',
        inputFrom: 'Volatilitas & Korelasi Antar-Variabel',
        logicSummary: 'Menghasilkan distribusi probabilitas NPV/IRR serta melacak mitigasi dan Residual Score risiko operasional.',
        outputTo: 'MOD-14 Governance & Board Pack',
      },
    ],
  },
  {
    code: 'MOD-14',
    title: '14 · BI, Scorecard & Reporting',
    layer: 'DECISION_BI',
    layerLabel: 'Valuasi, Ekspansi & BI',
    navId: 'bi',
    x: 1270,
    y: 75,
    upstream: ['MOD-01', 'MOD-07', 'MOD-08', 'MOD-10', 'MOD-11', 'MOD-12', 'MOD-13'],
    downstream: ['Keputusan Eksekutif & Ekspor Dokumen'],
    persuasiveNarrative:
      'Seluruh kompleksitas operasional, akuntansi, pajak, valuasi, dan risiko bermuara menjadi satu kokpit keputusan eksekutif yang jernih. Modul ini mengklasifikasikan kesehatan tiap outlet (HEALTHY, WATCH, REVIEW), menyusun narasi terstruktur WHAT–WHY–SO WHAT–NOW WHAT, memvalidasi 9+ integritas model, dan mengekspor 15 jenis laporan siap audit ke XLSX, CSV, dan PDF.',
    technicalFormulaNote: 'Verdict Engine (PROCEED / CONDITIONAL / HOLD / REJECT) · 9 Model Integrity Checks · 15 Exportable Reports',
    submodules: [
      {
        name: '15-Category BI & Outlet Health Scorecard',
        inputFrom: 'Seluruh Model & Ambang Kesehatan Outlet',
        logicSummary: 'Mengevaluasi performa setiap gerai terhadap target Margin & BEP serta menyajikan 15 kategori analitik.',
        outputTo: 'Keputusan Operasional & Manajemen',
      },
      {
        name: 'Model Audit, Investment Decision Log & Report Center',
        inputFrom: 'Balance Check, Tax Recon & Financial Statements',
        logicSummary: 'Mencatat keputusan investasi resmi dan mengekspor laporan manajerial lintas modul.',
        outputTo: 'Owner, Investor, Auditor & Regulator',
      },
    ],
  },
];

const CROSS_MODULE_STORIES = [
  {
    id: 'story-1',
    title: 'Alur 1 · Dari Strategi & Asumsi ke Proyeksi Omzet Terukur',
    chain: 'MOD-00 → MOD-01 / MOD-02 → MOD-03 → MOD-04',
    narrative:
      'Setiap angka pendapatan dimulai dengan disiplin dari MOD-00 (Assumptions Hub) dan MOD-01 (Strategy), di mana horizon proyeksi dan target margin ditetapkan. MOD-02 (Market Intelligence) memvalidasi daya serap pasar lewat TAM/SAM/SOM serta skor lokasi, lalu diteruskan ke MOD-03 (Commercial) untuk membentuk Weighted Average Selling Price dan komposisi Channel Mix. Akhirnya, MOD-04 (Outlet Operations) menerapkan kurva Ramp-Up dan batas kapasitas dapur per jam sehingga Gross Revenue dan Net Revenue yang terbentuk benar-benar realistis secara fisik.',
    keyTerms: ['TAM/SAM/SOM', 'Weighted ASP', 'Channel Mix', 'Menu Engineering', 'Ramp-Up Curve', 'Kitchen Capacity Cap'],
  },
  {
    id: 'story-2',
    title: 'Alur 2 · Dari Transaksi Kasir POS ke Stok BOM & Jurnal Otomatis',
    chain: 'MOD-04 (POS) → MOD-05 (BOM & Gudang) → MOD-07 (General Ledger)',
    narrative:
      'Begitu kasir mencatat transaksi di MOD-04, sistem tidak berhenti pada catatan penjualan semata. Mesin inventaris di MOD-05 langsung membaca komposisi Recipe BOM setiap SKU beserta faktor Yield % dan Waste Rate untuk menghitung pengurangan stok bahan baku secara presisi. Pada detik yang sama, modul akuntansi MOD-07 membentuk entri Double-Entry Journal secara otomatis—mendebit Cash atau Aggregator AR, mengkredit Sales Revenue, serta mengakui Theoretical COGS terhadap Inventory—yang seluruhnya dilindungi oleh Period Lock.',
    keyTerms: ['POS Transaction', 'Recipe BOM', 'Yield %', 'Waste & Shrinkage', 'Double-Entry Journal', 'Period Lock'],
  },
  {
    id: 'story-3',
    title: 'Alur 3 · Dari Mesin Biaya ke Arus Kas & Neraca yang Seimbang',
    chain: 'MOD-06 (Cost Engine) + MOD-09 (CapEx/Debt) → MOD-08 (3-Statement & NWC)',
    narrative:
      'Seluruh biaya variabel (Food Cost, Packaging, Aggregator Commission, MDR) dan biaya tetap (Store Labor plus BPJS Load, Sewa, Utilitas, HQ Opex, serta penghematan Central Kitchen) dirangkum oleh MOD-06 menjadi EBITDA. Angka ini kemudian digabungkan dengan penyusutan Straight-Line dan jadwal bunga pinjaman dari MOD-09, lalu disesuaikan dengan perputaran modal kerja DSO, DIO, dan DPO di MOD-08. Hasilnya adalah tiga laporan keuangan yang terhubung rapat sehingga neraca selalu seimbang (Balance Sheet Check = 0).',
    keyTerms: ['Gross Profit', 'EBITDA', 'Straight-Line Depreciation', 'DSO / DIO / DPO', 'Delta NWC', 'CFO / CFI / CFF'],
  },
  {
    id: 'story-4',
    title: 'Alur 4 · Dari Kepatuhan Pajak Otomatis ke Valuasi DCF & Gate Ekspansi',
    chain: 'MOD-10 (Tax) + MOD-08 (FCFF) → MOD-11 (DCF Valuation) → MOD-12 (Expansion Gates)',
    narrative:
      'Pajak di bisnis F&B sering menjadi titik buta proyeksi. MOD-10 memastikan PBJT 10% terpisah dari omzet bersih dan secara otomatis mengalihkan PPh Final UMKM 0,5% menjadi PPh Badan Pasal 31E (11%) tepat ketika omzet tahunan melampaui Rp 4,8 miliar. Setelah pajak diperhitungkan, MOD-11 mendiskontokan Unlevered FCFF dan Terminal Value menggunakan WACC berbasis CAPM untuk menghasilkan NPV, IRR, dan Payback Period—yang selanjutnya menjadi syarat mutlak sebelum MOD-12 meloloskan Expansion Gate pembukaan gerai baru.',
    keyTerms: ['PBJT 10%', 'PP 55/2022 UMKM 4.8B', 'Pasal 31E', 'WACC (CAPM)', 'FCFF & Terminal Value', 'Expansion Gates'],
  },
  {
    id: 'story-5',
    title: 'Alur 5 · Dari Uji Risiko & Monte Carlo ke Keputusan Eksekutif',
    chain: 'MOD-13 (Scenario & Risk Lab) → MOD-14 (BI Scorecard & Report Center)',
    narrative:
      'Angka Base Case yang optimistis tidak cukup untuk mengambil keputusan modal. MOD-13 menguji ketahanan model melalui Tornado Sensitivity, skenario CUSTOM, Stress Testing ekstrem, hingga 1.000+ simulasi Monte Carlo guna memetakan probabilitas NPV negatif maupun defisit kas. Seluruh sinyal risiko tersebut disatukan ke MOD-14 menjadi status kesehatan tiap outlet (HEALTHY / WATCH / REVIEW), narasi manajerial WHAT–WHY–SO WHAT–NOW WHAT, serta paket laporan ekspor siap audit.',
    keyTerms: ['Tornado Sensitivity', 'Stress Testing', 'Monte Carlo P10/P50/P95', 'Outlet Scorecard', 'Model Check', 'Investment Verdict'],
  },
];

const LAYER_COLORS: Record<ModuleLogicNode['layer'], string> = {
  STRATEGY: '#1D4ED8',
  COMMERCIAL_OPS: '#0284C7',
  FINANCE_CAPITAL: '#0F766E',
  DECISION_BI: '#7C3AED',
};

export function BusinessLogicWorkflowView({
  data,
  darkMode,
  onNavigate,
  onInspectTrace,
}: {
  data: ModelResponse;
  darkMode: boolean;
  onNavigate: (nav: NavModuleId) => void;
  onInspectTrace?: (key?: string) => void;
}) {
  const [selectedCode, setSelectedCode] = useState<string>('MOD-00');
  const [layerFilter, setLayerFilter] = useState<'ALL' | ModuleLogicNode['layer']>('ALL');
  const [activeTab, setActiveTab] = useState<'topology' | 'narratives' | 'drivertree'>('topology');

  const selectedNode = useMemo(
    () => MODULE_LOGIC_NODES.find((m) => m.code === selectedCode) ?? MODULE_LOGIC_NODES[0],
    [selectedCode]
  );

  const visibleNodes = useMemo(
    () => (layerFilter === 'ALL' ? MODULE_LOGIC_NODES : MODULE_LOGIC_NODES.filter((m) => m.layer === layerFilter)),
    [layerFilter]
  );

  const topologyChartOption = useMemo<EChartsOption>(() => {
    const graphNodes = MODULE_LOGIC_NODES.map((m) => {
      const isSelected = m.code === selectedCode;
      const isConnected =
        selectedNode.upstream.includes(m.code) || selectedNode.downstream.includes(m.code);
      const dimmed = layerFilter !== 'ALL' && m.layer !== layerFilter;
      return {
        name: m.code,
        value: m.title,
        x: m.x,
        y: m.y,
        symbolSize: isSelected ? 46 : isConnected ? 36 : 30,
        itemStyle: {
          color: LAYER_COLORS[m.layer],
          opacity: dimmed ? 0.25 : 1,
          borderColor: isSelected ? '#F59E0B' : '#FFFFFF',
          borderWidth: isSelected ? 3 : 1.5,
        },
        label: {
          show: true,
          formatter: m.code,
          fontSize: 10,
          fontWeight: isSelected ? ('bold' as const) : ('normal' as const),
          color: darkMode ? '#E2E8F0' : '#0F172A',
          position: 'bottom' as const,
        },
      };
    });

    const edges: Array<{ source: string; target: string; lineStyle?: { color?: string; width?: number; opacity?: number } }> = [];
    for (const m of MODULE_LOGIC_NODES) {
      for (const dst of m.downstream) {
        if (MODULE_LOGIC_NODES.some((n) => n.code === dst)) {
          const highlighted = m.code === selectedCode || dst === selectedCode;
          edges.push({
            source: m.code,
            target: dst,
            lineStyle: {
              color: highlighted ? '#2563EB' : darkMode ? '#475569' : '#CBD5E1',
              width: highlighted ? 2.2 : 1.1,
              opacity: highlighted ? 0.95 : 0.55,
            },
          });
        }
      }
    }

    return {
      tooltip: {
        trigger: 'item' as const,
        formatter: (params: unknown) => {
          const p = params as { dataType?: string; name?: string; data?: { source?: string; target?: string } };
          if (p.dataType === 'edge' && p.data) {
            return `${p.data.source} → ${p.data.target}`;
          }
          const found = MODULE_LOGIC_NODES.find((n) => n.code === p.name);
          if (!found) return p.name ?? '';
          return `<strong>${found.title}</strong><br/>Upstream: ${found.upstream.join(', ')}<br/>Downstream: ${found.downstream.join(', ')}`;
        },
      },
      series: [
        {
          type: 'graph',
          layout: 'none',
          roam: true,
          edgeSymbol: ['none', 'arrow'],
          edgeSymbolSize: [4, 8],
          data: graphNodes,
          links: edges,
          lineStyle: {
            curveness: 0.12,
          },
          emphasis: {
            focus: 'adjacency',
          },
        },
      ],
    };
  }, [selectedCode, selectedNode, layerFilter, darkMode]);

  const totalSubmodules = useMemo(
    () => MODULE_LOGIC_NODES.reduce((sum, n) => sum + n.submodules.length, 0),
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Architecture & Causal Map · End-to-End Business Logic"
        title="Business Logic & Cross-Module Workflow Atlas"
        subtitle="Peta hubungan sebab-akibat antara seluruh 15 modul (MOD-00 s.d. MOD-14) dan submodulnya, dari input asumsi hingga keputusan investasi"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('assumptions')}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Open Assumptions Hub</span>
            </button>
            <button
              type="button"
              onClick={() => onInspectTrace?.('ENTERPRISE_VALUE')}
              className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 hover:bg-blue-800 text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Trace Live Formula</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Arsitektur Terhubung"
          value="15 Modul Inti"
          subtext="MOD-00 Assumptions Hub s.d. MOD-14 BI"
          icon={<Network className="w-4 h-4" />}
        />
        <StatCard
          label="Kelompok Submodul Kunci"
          value={`${totalSubmodules} Alur`}
          subtext="Setiap submodul terikat ke engine & DB"
          icon={<Layers className="w-4 h-4" />}
        />
        <StatCard
          label="Output EBITDA (36M)"
          value={formatIDR(data.model.kpis.total36MEbitda, true)}
          subtext={`Margin ${formatPct(data.model.kpis.avgEbitdaMarginPct)} dari ${formatIDR(data.model.kpis.total36MRevenue, true)}`}
          tone="primary"
        />
        <StatCard
          label="Output Akhir Equity Value"
          value={formatIDR(data.model.valuation.equityValue, true)}
          subtext={`NPV ${formatIDR(data.model.valuation.npv, true)} · IRR ${formatPct(data.model.valuation.irrPct)}`}
          tone={data.model.valuation.npv >= 0 ? 'success' : 'danger'}
          icon={<Workflow className="w-4 h-4" />}
        />
      </div>

      {/* End-to-End 5-Stage Causal Flow */}
      <WorkflowDiagram
        title="Alur Logika Bisnis Utama: Dari Asumsi Dasar Hingga Keputusan Eksekutif"
        subtitle="Klik salah satu tahap untuk langsung menyorot modul inti pada peta arsitektur di bawah"
        steps={[
          {
            id: 'wf-stage-1',
            stepNumber: 'TAHAP 01 · FONDASI',
            title: 'Asumsi, Strategi & Pasar',
            subtitle: 'MOD-00 Control Panel → MOD-01 KPI & BMC → MOD-02 TAM/SAM/SOM & Lokasi',
            metric: `${data.model.kpis.totalModeledOutlets} Outlet Terjadwal`,
            tone: 'primary',
            onClick: () => setSelectedCode('MOD-00'),
          },
          {
            id: 'wf-stage-2',
            stepNumber: 'TAHAP 02 · OPERASIONAL',
            title: 'Komersial, POS & BOM',
            subtitle: 'MOD-03 Pricing & Mix → MOD-04 POS & Shift → MOD-05 Recipe BOM & PO',
            metric: formatIDR(data.model.kpis.total36MRevenue, true),
            metricNote: '36M Net Revenue',
            tone: 'neutral',
            onClick: () => setSelectedCode('MOD-03'),
          },
          {
            id: 'wf-stage-3',
            stepNumber: 'TAHAP 03 · KEUANGAN',
            title: 'Cost Engine, GL & 3-Statement',
            subtitle: 'MOD-06 COGS/Opex → MOD-07 Double-Entry GL → MOD-08 P&L, BS & Cash Flow',
            metric: formatIDR(data.model.kpis.total36MEbitda, true),
            metricNote: '36M EBITDA',
            tone: 'warning',
            onClick: () => setSelectedCode('MOD-06'),
          },
          {
            id: 'wf-stage-4',
            stepNumber: 'TAHAP 04 · MODAL & PAJAK',
            title: 'CapEx, Pajak & Valuasi DCF',
            subtitle: 'MOD-09 Debt/Equity → MOD-10 UMKM/Pasal 31E → MOD-11 FCFF & WACC',
            metric: formatIDR(data.model.valuation.enterpriseValue, true),
            metricNote: `WACC ${formatPct(data.model.valuation.waccPct)}`,
            tone: 'primary',
            onClick: () => setSelectedCode('MOD-11'),
          },
          {
            id: 'wf-stage-5',
            stepNumber: 'TAHAP 05 · KEPUTUSAN',
            title: 'Ekspansi, Risiko & BI',
            subtitle: 'MOD-12 Expansion Gates → MOD-13 Monte Carlo → MOD-14 Verdict & Reports',
            metric: `IRR ${formatPct(data.model.valuation.irrPct)}`,
            metricNote: `Payback ${data.model.valuation.paybackMonths} Bulan`,
            tone: 'success',
            onClick: () => setSelectedCode('MOD-14'),
          },
        ]}
      />

      {/* Mode Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Business logic view modes"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'topology'}
          onClick={() => setActiveTab('topology')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
            activeTab === 'topology'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Diagram Relasi Antar-Modul & Detail
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'narratives'}
          onClick={() => setActiveTab('narratives')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
            activeTab === 'narratives'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          5 Alur Cerita Logika Bisnis (End-to-End)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'drivertree'}
          onClick={() => setActiveTab('drivertree')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
            activeTab === 'drivertree'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Value Driver Tree & Rumus Langsung
        </button>
      </div>

      {activeTab === 'topology' && (
        <div className="space-y-5">
          {/* Interactive Topology Graph */}
          <SectionCard
            title="Diagram Aliran Data & Dependensi Sistem (MOD-00 → MOD-14)"
            subtitle="Arah panah menunjukkan aliran data dan asumsi dari modul hulu (Upstream) ke modul hilir (Downstream). Klik node modul di daftar sebelah kiri atau bawah untuk membaca logika bisnisnya."
            headerRight={
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {(
                  [
                    { id: 'ALL', label: 'Semua Layer' },
                    { id: 'STRATEGY', label: 'Fondasi' },
                    { id: 'COMMERCIAL_OPS', label: 'Komersial & Ops' },
                    { id: 'FINANCE_CAPITAL', label: 'Keuangan & Pajak' },
                    { id: 'DECISION_BI', label: 'Valuasi & BI' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLayerFilter(f.id)}
                    className={`px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap transition-colors ${
                      layerFilter === f.id
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            }
          >
            <EChartBox
              option={topologyChartOption}
              height={320}
              darkMode={darkMode}
              ariaLabel="Directed graph diagram showing dependencies across modules MOD-00 through MOD-14"
            />
          </SectionCard>

          {/* Split Selector + Narrative Detail */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1.5">
              <div className="px-2 py-1 text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-between">
                <span>Pilih Modul untuk Inspeksi Logika</span>
                <span className="font-mono text-[11px] text-slate-400">{visibleNodes.length}</span>
              </div>
              <div className="space-y-1 max-h-[540px] overflow-y-auto pr-1">
                {visibleNodes.map((m) => {
                  const active = m.code === selectedCode;
                  const isUp = selectedNode.upstream.includes(m.code);
                  const isDown = selectedNode.downstream.includes(m.code);
                  return (
                    <button
                      key={m.code}
                      type="button"
                      onClick={() => setSelectedCode(m.code)}
                      className={`w-full text-left px-3 py-2 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-blue-700 text-white font-medium'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate">{m.title}</span>
                      {!active && (isUp || isDown) && (
                        <span className="text-[10px] font-mono shrink-0 text-blue-700 dark:text-blue-400">
                          {isUp ? '← Input' : 'Output →'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <SectionCard
                title={selectedNode.title}
                subtitle={`${selectedNode.layerLabel} · ${selectedNode.technicalFormulaNote}`}
                headerRight={
                  <button
                    type="button"
                    onClick={() => onNavigate(selectedNode.navId)}
                    className="min-h-[32px] px-3 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <span>Buka Modul Ini</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                }
              >
                <div className="space-y-4">
                  {/* Persuasive Narrative Paragraph */}
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {selectedNode.persuasiveNarrative}
                  </p>

                  {/* Upstream & Downstream Relationship Boxes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1.5">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <ArrowDownRight className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                        <span>Sumber Input (Upstream Dependencies)</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedNode.upstream.map((up) => {
                          const clickable = MODULE_LOGIC_NODES.some((n) => n.code === up);
                          return clickable ? (
                            <button
                              key={up}
                              type="button"
                              onClick={() => setSelectedCode(up)}
                              className="px-2 py-1 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 hover:border-blue-500"
                            >
                              {up}
                            </button>
                          ) : (
                            <span key={up} className="text-[11px] text-slate-600 dark:text-slate-400">
                              {up}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1.5">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <ArrowRight className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>Penerima Dampak (Downstream Consumers)</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedNode.downstream.map((dn) => {
                          const clickable = MODULE_LOGIC_NODES.some((n) => n.code === dn);
                          return clickable ? (
                            <button
                              key={dn}
                              type="button"
                              onClick={() => setSelectedCode(dn)}
                              className="px-2 py-1 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 hover:border-emerald-500"
                            >
                              {dn}
                            </button>
                          ) : (
                            <span key={dn} className="text-[11px] text-slate-600 dark:text-slate-400">
                              {dn}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Submodule Logic Mapping Table */}
                  <div className="pt-2">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                      Rincian Logika & Keterkaitan Submodul
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                            <th scope="col" className="py-2 pr-3 text-left">Submodul</th>
                            <th scope="col" className="py-2 px-2 text-left">Input Masuk</th>
                            <th scope="col" className="py-2 px-2 text-left">Logika Proses Bisnis</th>
                            <th scope="col" className="py-2 pl-2 text-left">Output Keluar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {selectedNode.submodules.map((sub) => (
                            <tr key={sub.name}>
                              <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white align-top whitespace-nowrap">
                                {sub.name}
                              </td>
                              <td className="py-2.5 px-2 text-slate-600 dark:text-slate-400 align-top">
                                {sub.inputFrom}
                              </td>
                              <td className="py-2.5 px-2 text-slate-700 dark:text-slate-300 align-top leading-relaxed">
                                {sub.logicSummary}
                              </td>
                              <td className="py-2.5 pl-2 font-medium text-blue-700 dark:text-blue-400 align-top">
                                {sub.outputTo}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </SectionCard>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'narratives' && (
        <div className="space-y-4">
          <SectionCard
            title="5 Alur Logika Bisnis Terpadu (Bahasa Sederhana & Istilah Teknis)"
            subtitle="Bagaimana data bergerak dari keputusan operasional harian hingga menjadi valuasi perusahaan dan rekomendasi ekspansi"
          >
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {CROSS_MODULE_STORIES.map((story) => (
                <div key={story.id} className="py-5 first:pt-1 last:pb-1 space-y-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {story.title}
                    </h4>
                    <span className="font-mono text-xs text-blue-700 dark:text-blue-400">
                      {story.chain}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-4xl">
                    {story.narrative}
                  </p>
                  <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <span className="font-medium text-slate-700 dark:text-slate-300 mr-1.5">Istilah Teknis Kunci:</span>
                    <span>{story.keyTerms.join(' · ')}</span>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title="Ringkasan Alur Integrasi: Mengapa Versi Improved (vB) Lebih Unggul dari Original (vA)"
            subtitle="Perbedaan logika bisnis inti yang memengaruhi keandalan angka sebelum keputusan ekspansi diambil"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed">
              <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                  <span>1. Kapasitas Dapur & Central Kitchen</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Engine vB membatasi transaksi harian dengan kapasitas dapur fisik per jam (Kitchen Capacity Cap) serta memperhitungkan efisiensi Central Kitchen terhadap Food Cost %, sehingga pertumbuhan omzet tidak menembus batas realistis dapur.
                </p>
              </div>
              <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>2. Komisi Channel & Transisi Pajak 4,8M</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Alih-alih menggunakan tarif rata-rata statis, vB menghitung komisi aggregator (20%) dan MDR pembayaran sesuai Channel Mix aktual, sekaligus memicu tarif PPh Badan Pasal 31E secara otomatis setelah omzet tahunan melewati Rp 4,8 miliar.
                </p>
              </div>
              <div className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>3. Penyusutan per Batch & Gate Likuiditas</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Setiap CapEx gerai baru dan aset tambahan disusutkan per tranche pembukaan (Straight-Line) dan diuji terhadap Expansion Gates sebelum disetujui, menjaga cash runway tetap aman selama periode ekspansi multi-kota.
                </p>
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      {activeTab === 'drivertree' && (
        <InteractiveDriverTree data={data} onInspectTrace={onInspectTrace} />
      )}
    </div>
  );
}
