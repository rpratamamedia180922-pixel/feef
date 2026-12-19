import { Database, GitBranch, Network, Workflow } from 'lucide-react';
import { PageHeader, SectionCard } from '../components/ui';

interface ErdEntity {
  name: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  fields: string[];
  tone?: 'core' | 'ops' | 'finance' | 'master';
}

interface ErdRelation {
  from: string;
  to: string;
  label: string;
  path?: string;
}

const toneFill: Record<NonNullable<ErdEntity['tone']>, { bg: string; border: string; title: string; chip: string }> = {
  core:    { bg: '#eff6ff', border: '#0a6ed1', title: '#0854a0', chip: '#dbeafe' },
  ops:     { bg: '#f0fdf4', border: '#107e3e', title: '#0b5d2e', chip: '#dcfce7' },
  finance: { bg: '#fff7ed', border: '#e9730c', title: '#c85a00', chip: '#ffedd5' },
  master:  { bg: '#f5f3ff', border: '#6c32a9', title: '#50257e', chip: '#ede9fe' },
};

const entities: ErdEntity[] = [
  { name: 'organizations', x: 40, y: 40, tone: 'master', fields: ['id (PK)', 'name', 'business_category', 'forecast_months'] },
  { name: 'outlets', x: 320, y: 40, tone: 'master', fields: ['id (PK)', 'org_id (FK)', 'code', 'name', 'status'] },
  { name: 'users', x: 600, y: 40, tone: 'master', fields: ['id (PK)', 'name', 'email', 'role', 'outlet_id (FK)'] },

  { name: 'products', x: 40, y: 220, tone: 'core', fields: ['id (PK)', 'sku', 'name', 'category', 'price'] },
  { name: 'recipe_bom', x: 320, y: 220, tone: 'core', fields: ['id (PK)', 'product_id (FK)', 'ingredient_id (FK)', 'qty', 'unit_cost'] },
  { name: 'ingredients', x: 600, y: 220, tone: 'core', fields: ['id (PK)', 'code', 'name', 'stock', 'unit_cost'] },

  { name: 'sales_orders', x: 40, y: 420, tone: 'ops', fields: ['id (PK)', 'outlet_id (FK)', 'customer_id (FK)', 'status', 'total'] },
  { name: 'sales_order_items', x: 320, y: 420, tone: 'ops', fields: ['id (PK)', 'order_id (FK)', 'product_id (FK)', 'qty', 'price'] },
  { name: 'inventory_movements', x: 600, y: 420, tone: 'ops', fields: ['id (PK)', 'outlet_id (FK)', 'ingredient_id (FK)', 'type', 'qty'] },

  { name: 'customers', x: 40, y: 620, tone: 'master', fields: ['id (PK)', 'name', 'phone', 'tier', 'loyalty_points'] },
  { name: 'payments', x: 320, y: 620, tone: 'finance', fields: ['id (PK)', 'order_id (FK)', 'method', 'amount', 'status'] },
  { name: 'journal_entries', x: 600, y: 620, tone: 'finance', fields: ['id (PK)', 'outlet_id (FK)', 'source_type', 'debit', 'credit'] },
];

const relations: ErdRelation[] = [
  { from: 'organizations', to: 'outlets', label: '1 : N' },
  { from: 'outlets', to: 'users', label: '1 : N' },
  { from: 'products', to: 'recipe_bom', label: '1 : N' },
  { from: 'ingredients', to: 'recipe_bom', label: '1 : N' },
  { from: 'outlets', to: 'sales_orders', label: '1 : N' },
  { from: 'customers', to: 'sales_orders', label: '1 : N' },
  { from: 'sales_orders', to: 'sales_order_items', label: '1 : N' },
  { from: 'products', to: 'sales_order_items', label: '1 : N' },
  { from: 'sales_orders', to: 'payments', label: '1 : N' },
  { from: 'ingredients', to: 'inventory_movements', label: '1 : N' },
  { from: 'outlets', to: 'inventory_movements', label: '1 : N' },
  { from: 'sales_orders', to: 'journal_entries', label: '1 : N', path: 'M 170 560 C 170 590, 730 590, 730 620' },
  { from: 'inventory_movements', to: 'journal_entries', label: 'posting', path: 'M 730 560 L 730 620' },
];

function getEntity(name: string) {
  return entities.find((e) => e.name === name)!;
}

function entityCenter(e: ErdEntity) {
  const w = e.w ?? 220;
  const h = e.h ?? 132;
  return { cx: e.x + w / 2, cy: e.y + h / 2, w, h };
}

function relationPath(r: ErdRelation): { d: string; lx: number; ly: number } {
  if (r.path) {
    // rough label position for custom path
    const from = getEntity(r.from);
    const to = getEntity(r.to);
    return { d: r.path, lx: (from.x + to.x) / 2 + 120, ly: (from.y + to.y) / 2 + 70 };
  }
  const a = entityCenter(getEntity(r.from));
  const b = entityCenter(getEntity(r.to));
  // choose sides
  let x1 = a.cx, y1 = a.cy, x2 = b.cx, y2 = b.cy;
  if (Math.abs(a.cx - b.cx) > Math.abs(a.cy - b.cy)) {
    // horizontal
    if (a.cx < b.cx) { x1 = a.cx + a.w / 2; x2 = b.cx - b.w / 2; } else { x1 = a.cx - a.w / 2; x2 = b.cx + b.w / 2; }
    y1 = a.cy; y2 = b.cy;
  } else {
    // vertical
    if (a.cy < b.cy) { y1 = a.cy + a.h / 2; y2 = b.cy - b.h / 2; } else { y1 = a.cy - a.h / 2; y2 = b.cy + b.h / 2; }
    x1 = a.cx; x2 = b.cx;
  }
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const d = Math.abs(a.cx - b.cx) > Math.abs(a.cy - b.cy)
    ? `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
    : `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
  return { d, lx: mx, ly: my };
}

function ErdDiagram() {
  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 860 790" className="w-full min-w-[860px] h-auto" role="img" aria-label="Diagram ERD relasi data sistem">
        <defs>
          <marker id="erd-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L8,4 L0,8 z" fill="#5b738b" />
          </marker>
          <filter id="erd-shadow" x="-2%" y="-2%" width="104%" height="110%">
            <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#0f172a" floodOpacity="0.08" />
          </filter>
        </defs>

        {/* relation lines */}
        {relations.map((r, i) => {
          const p = relationPath(r);
          return (
            <g key={i}>
              <path d={p.d} fill="none" stroke="#7b8fa3" strokeWidth="1.4" markerEnd="url(#erd-arrow)" />
              <rect x={p.lx - 18} y={p.ly - 9} width={36} height={18} rx={9} fill="#ffffff" stroke="#d5dde5" />
              <text x={p.lx} y={p.ly + 3} textAnchor="middle" fontSize="9" fill="#475e75" fontFamily="DM Sans, system-ui, sans-serif">{r.label}</text>
            </g>
          );
        })}

        {/* entities */}
        {entities.map((e) => {
          const w = e.w ?? 220;
          const h = e.h ?? 132;
          const t = toneFill[e.tone ?? 'core'];
          return (
            <g key={e.name} filter="url(#erd-shadow)">
              <rect x={e.x} y={e.y} width={w} height={h} rx={10} fill={t.bg} stroke={t.border} strokeWidth="1.4" />
              <rect x={e.x} y={e.y} width={w} height={30} rx={10} fill={t.border} />
              <rect x={e.x} y={e.y + 20} width={w} height={10} fill={t.border} />
              <text x={e.x + 12} y={e.y + 20} fontSize="12" fontWeight="700" fill="#ffffff" fontFamily="DM Sans, system-ui, sans-serif">{e.name}</text>
              {e.fields.map((f, idx) => (
                <text key={f} x={e.x + 12} y={e.y + 50 + idx * 18} fontSize="10" fill="#334155" fontFamily="JetBrains Mono, ui-monospace, monospace">
                  {f}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

interface FlowStep {
  id: string;
  label: string;
  sub?: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  tone: 'blue' | 'green' | 'orange' | 'purple' | 'slate';
}

const flowTones: Record<FlowStep['tone'], { fill: string; stroke: string; text: string; sub: string }> = {
  blue:   { fill: '#eff6ff', stroke: '#0a6ed1', text: '#0854a0', sub: '#556b82' },
  green:  { fill: '#f0fdf4', stroke: '#107e3e', text: '#0b5d2e', sub: '#556b82' },
  orange: { fill: '#fff7ed', stroke: '#e9730c', text: '#c85a00', sub: '#556b82' },
  purple: { fill: '#f5f3ff', stroke: '#6c32a9', text: '#50257e', sub: '#556b82' },
  slate:  { fill: '#f8fafc', stroke: '#5b738b', text: '#334e68', sub: '#556b82' },
};

const flowSteps: FlowStep[] = [
  { id: 'master', label: 'Master Data & Setup', sub: 'Organisasi, outlet, user, role, produk, resep/BOM', x: 30, y: 40, w: 210, tone: 'slate' },
  { id: 'demand', label: 'Perencanaan & Demand', sub: 'Forecast, target sales, promo, kapasitas', x: 290, y: 40, w: 210, tone: 'purple' },
  { id: 'procure', label: 'Procurement & Stok Masuk', sub: 'PR/PO, penerimaan, supplier, harga beli', x: 550, y: 40, w: 220, tone: 'blue' },

  { id: 'inventory', label: 'Inventory & Produksi', sub: 'Stok bahan, transfer, waste, produksi dapur', x: 550, y: 170, w: 220, tone: 'green' },
  { id: 'pos', label: 'Penjualan POS / Channel', sub: 'Order, pembayaran, diskon, refund, struk', x: 290, y: 170, w: 210, tone: 'blue' },
  { id: 'crm', label: 'Customer & Loyalty', sub: 'Member, poin, histori kunjungan, feedback', x: 30, y: 170, w: 210, tone: 'orange' },

  { id: 'settlement', label: 'Settlement & Rekonsiliasi', sub: 'Kas, gateway, selisih, close shift', x: 30, y: 300, w: 210, tone: 'orange' },
  { id: 'cogs', label: 'Kalkulasi COGS / Margin', sub: 'Pemakaian bahan, HPP aktual vs teoritis', x: 290, y: 300, w: 210, tone: 'green' },
  { id: 'finance', label: 'Akuntansi & Keuangan', sub: 'Jurnal otomatis, P&L, arus kas, neraca', x: 550, y: 300, w: 220, tone: 'purple' },

  { id: 'control', label: 'Kontrol & Risiko', sub: 'Approval, fraud/anomali, audit trail, alert', x: 160, y: 430, w: 220, tone: 'slate' },
  { id: 'bi', label: 'BI, Insight & Keputusan', sub: 'Dashboard KPI, forecast, aksi manajemen', x: 430, y: 430, w: 230, tone: 'blue' },
];

const flowArrows: Array<[string, string, string?]> = [
  ['master', 'demand', 'data dasar'],
  ['demand', 'procure', 'kebutuhan'],
  ['procure', 'inventory', 'barang masuk'],
  ['master', 'pos', 'harga/menu'],
  ['inventory', 'pos', 'stok siap jual'],
  ['pos', 'crm', 'transaksi customer'],
  ['pos', 'settlement', 'pembayaran'],
  ['pos', 'cogs', 'item terjual'],
  ['inventory', 'cogs', 'pemakaian bahan'],
  ['settlement', 'finance', 'kas/bank'],
  ['cogs', 'finance', 'HPP'],
  ['pos', 'finance', 'pendapatan'],
  ['finance', 'control', 'posting & review'],
  ['control', 'bi', 'status kontrol'],
  ['finance', 'bi', 'kinerja'],
  ['cogs', 'bi', 'margin'],
  ['crm', 'bi', 'perilaku pelanggan'],
];

function flowPath(from: FlowStep, to: FlowStep): string {
  const fx = from.x + (from.w ?? 200) / 2;
  const fy = from.y + (from.h ?? 74) / 2;
  const tx = to.x + (to.w ?? 200) / 2;
  const ty = to.y + (to.h ?? 74) / 2;
  if (Math.abs(fy - ty) < 20) {
    const leftToRight = fx < tx;
    const x1 = leftToRight ? from.x + (from.w ?? 200) : from.x;
    const x2 = leftToRight ? to.x : to.x + (to.w ?? 200);
    const y = fy;
    const mx = (x1 + x2) / 2;
    return `M ${x1} ${y} C ${mx} ${y}, ${mx} ${y}, ${x2} ${y}`;
  }
  if (Math.abs(fx - tx) < 20) {
    const topToBottom = fy < ty;
    const y1 = topToBottom ? from.y + (from.h ?? 74) : from.y;
    const y2 = topToBottom ? to.y : to.y + (to.h ?? 74);
    const x = fx;
    const my = (y1 + y2) / 2;
    return `M ${x} ${y1} C ${x} ${my}, ${x} ${my}, ${x} ${y2}`;
  }
  const x1 = fx;
  const y1 = fy < ty ? from.y + (from.h ?? 74) : from.y;
  const x2 = tx;
  const y2 = fy < ty ? to.y : to.y + (to.h ?? 74);
  const my = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
}

function BusinessFlowDiagram() {
  const byId = new Map(flowSteps.map((s) => [s.id, s]));
  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 800 540" className="w-full min-w-[800px] h-auto" role="img" aria-label="Diagram alur bisnis sistem">
        <defs>
          <marker id="flow-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L8,4 L0,8 z" fill="#64748b" />
          </marker>
          <linearGradient id="flow-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f8fbff" />
            <stop offset="100%" stopColor="#f8fafc" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="800" height="540" rx="14" fill="url(#flow-bg)" stroke="#e2e8f0" />

        {/* swimlane hints */}
        <text x="20" y="24" fontSize="10" fill="#64748b" fontFamily="DM Sans, system-ui, sans-serif">Alur end-to-end: perencanaan - operasi - keuangan - kontrol - insight</text>

        {flowArrows.map(([a, b, label], i) => {
          const from = byId.get(a)!;
          const to = byId.get(b)!;
          const d = flowPath(from, to);
          // label position
          const fx = from.x + (from.w ?? 200) / 2;
          const fy = from.y + (from.h ?? 74) / 2;
          const tx = to.x + (to.w ?? 200) / 2;
          const ty = to.y + (to.h ?? 74) / 2;
          const lx = (fx + tx) / 2;
          const ly = (fy + ty) / 2;
          return (
            <g key={i}>
              <path d={d} fill="none" stroke="#94a3b8" strokeWidth="1.3" markerEnd="url(#flow-arrow)" />
              {label && (
                <>
                  <rect x={lx - (label.length * 2.7)} y={ly - 8} width={label.length * 5.4} height={14} rx={7} fill="#ffffff" fillOpacity="0.95" />
                  <text x={lx} y={ly + 2} textAnchor="middle" fontSize="8.5" fill="#64748b" fontFamily="DM Sans, system-ui, sans-serif">{label}</text>
                </>
              )}
            </g>
          );
        })}

        {flowSteps.map((s) => {
          const t = flowTones[s.tone];
          const w = s.w ?? 200;
          const h = s.h ?? 74;
          return (
            <g key={s.id}>
              <rect x={s.x} y={s.y} width={w} height={h} rx={12} fill={t.fill} stroke={t.stroke} strokeWidth="1.5" />
              <text x={s.x + 14} y={s.y + 24} fontSize="12" fontWeight="700" fill={t.text} fontFamily="DM Sans, system-ui, sans-serif">{s.label}</text>
              {s.sub && <text x={s.x + 14} y={s.y + 42} fontSize="9.5" fill={t.sub} fontFamily="DM Sans, system-ui, sans-serif">{s.sub}</text>}
              {s.sub && s.sub.length > 42 && (
                <text x={s.x + 14} y={s.y + 56} fontSize="9.5" fill={t.sub} fontFamily="DM Sans, system-ui, sans-serif">{/* wrapped by manual split not needed */}</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function InfoPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-100">{value}</div>
    </div>
  );
}

export function SystemInformationView() {
  return (
    <div className="space-y-4">
      <PageHeader
        icon={Network}
        title="Informasi Sistem"
        subtitle="Peta struktur data (ERD) dan alur bisnis end-to-end untuk memahami bagaimana modul saling terhubung."
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <InfoPill label="Domain utama" value="12 domain" />
        <InfoPill label="Entitas inti (ERD)" value={`${entities.length} entitas`} />
        <InfoPill label="Relasi utama" value={`${relations.length} relasi`} />
        <InfoPill label="Alur bisnis" value={`${flowSteps.length} tahap`} />
      </div>

      <SectionCard
        title="ERD - Relasi Antar Entitas"
        subtitle="Gambaran relasi inti antar data master, operasi, dan keuangan. PK = primary key, FK = foreign key."
      >
        <div className="mb-3 flex flex-wrap gap-2 text-[10px]">
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-800"><span className="h-2 w-2 rounded-full bg-[#0a6ed1]" />Master</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-violet-800"><span className="h-2 w-2 rounded-full bg-[#6c32a9]" />Master/CRM</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800"><span className="h-2 w-2 rounded-full bg-[#107e3e]" />Operasi</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-orange-800"><span className="h-2 w-2 rounded-full bg-[#e9730c]" />Keuangan</span>
        </div>
        <ErdDiagram />
        <div className="mt-3 grid gap-2 md:grid-cols-3 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="rounded-md border border-slate-200 dark:border-slate-800 p-2.5"><span className="font-semibold text-slate-800 dark:text-slate-100">Master ke Operasi:</span> organisasi/outlet/user menjadi konteks transaksi; produk + resep/BOM menentukan struktur item dan biaya.</div>
          <div className="rounded-md border border-slate-200 dark:border-slate-800 p-2.5"><span className="font-semibold text-slate-800 dark:text-slate-100">Operasi ke Keuangan:</span> order menghasilkan pembayaran dan jurnal; pergerakan stok menghasilkan posting persediaan/HPP.</div>
          <div className="rounded-md border border-slate-200 dark:border-slate-800 p-2.5"><span className="font-semibold text-slate-800 dark:text-slate-100">Kontrol jejak data:</span> setiap transaksi membawa referensi outlet, user/aktor, waktu, dan status untuk audit.</div>
        </div>
      </SectionCard>

      <SectionCard
        title="Diagram Alur Bisnis (End-to-End)"
        subtitle="Alur menyeluruh dari setup master sampai insight manajemen, termasuk kontrol dan loop perbaikan."
      >
        <BusinessFlowDiagram />
        <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-4 text-[11px]">
          <div className="rounded-lg border border-sky-100 bg-sky-50/70 p-3 dark:border-sky-900/50 dark:bg-sky-950/20">
            <div className="flex items-center gap-1.5 font-semibold text-sky-800 dark:text-sky-300"><Database className="h-3.5 w-3.5" />Input & Master</div>
            <p className="mt-1 text-slate-700 dark:text-slate-200">Data master (outlet, menu, resep, harga, user) menjadi sumber kebenaran untuk semua transaksi.</p>
          </div>
          <div className="rounded-lg border border-emerald-100 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300"><Workflow className="h-3.5 w-3.5" />Operasi Harian</div>
            <p className="mt-1 text-slate-700 dark:text-slate-200">Pembelian, stok, produksi, dan penjualan berjalan terhubung sehingga pemakaian bahan dan HPP bisa dilacak.</p>
          </div>
          <div className="rounded-lg border border-amber-100 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
            <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300"><GitBranch className="h-3.5 w-3.5" />Kontrol & Keuangan</div>
            <p className="mt-1 text-slate-700 dark:text-slate-200">Setiap transaksi penting membentuk jejak approval/jurnal, lalu direkonsiliasi ke kas, margin, dan laporan.</p>
          </div>
          <div className="rounded-lg border border-violet-100 bg-violet-50/70 p-3 dark:border-violet-900/50 dark:bg-violet-950/20">
            <div className="flex items-center gap-1.5 font-semibold text-violet-800 dark:text-violet-300"><Network className="h-3.5 w-3.5" />Insight & Aksi</div>
            <p className="mt-1 text-slate-700 dark:text-slate-200">Dashboard membaca data yang sudah tervalidasi untuk monitoring KPI, deteksi anomali, dan keputusan tindak lanjut.</p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
