import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Building2, Check, ChevronDown, ChevronRight } from 'lucide-react';
import { isUnitAssigned, isUnitWithin, sortUnitsHierarchically, unitOptionPrefix } from '../../lib/format';
import { UnitLevelBadge } from '../common/UnitLabel';
import UnitSearchBox from './UnitSearchBox';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const RKL_DOCUMENTS = { LAPORAN: 'Laporan RKL RPL', BAST: 'BAST' };
const FIELD_CLASS = 'px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-md';

// Arti setiap warna di rekap
const STATUSES = {
  belum: { label: 'Belum diunggah', hint: 'Laporan belum diunggah dan belum terlambat.', chip: 'bg-zinc-200 text-zinc-700', dot: 'bg-zinc-400' },
  terlambat: { label: 'Terlambat', hint: 'Laporan belum diunggah dan tenggatnya sudah lewat.', chip: 'bg-red-100 text-red-800', dot: 'bg-red-600' },
  verifikasi: { label: 'Sedang diverifikasi', hint: 'Laporan sudah diunggah dan sedang menunggu diperiksa verifikator.', chip: 'bg-yellow-100 text-yellow-800', dot: 'bg-yellow-400' },
  revisi: { label: 'Perlu revisi', hint: 'Laporan dikembalikan oleh pemeriksa. Perbaiki, lalu ajukan lagi.', chip: 'bg-violet-100 text-violet-800', dot: 'bg-violet-500' },
  disetujui: { label: 'Disetujui', hint: 'Laporan sudah diperiksa dan disetujui.', chip: 'bg-green-100 text-green-800', dot: 'bg-green-600' },
  draft: { label: 'Draft', hint: 'Laporan sudah disimpan, tetapi belum diajukan untuk diperiksa.', chip: 'bg-white text-zinc-600 ring-1 ring-inset ring-zinc-300', dot: 'bg-white ring-1 ring-inset ring-zinc-400' },
};
const STATUS_KEYS = Object.keys(STATUSES);
const REPORT_STATUS = { DISETUJUI: 'disetujui', MENUNGGU: 'verifikasi', REVISI: 'revisi', DRAFT: 'draft' };
const isMissing = (item) => item.status === 'belum' || item.status === 'terlambat';
const matchesStatus = (item, filter) =>
  filter === 'ALL' || (filter === 'belum' ? isMissing(item) : item.status === filter);

/** Status laporan yang sudah diunggah. Bila ada beberapa, yang paling maju yang dipakai. */
function uploadedStatus(reports) {
  const found = reports.map((r) => REPORT_STATUS[r.status]);
  return ['disetujui', 'verifikasi', 'revisi', 'draft'].find((s) => found.includes(s)) || 'verifikasi';
}

/** Label berwarna dengan tooltip. Tooltip digambar di luar tabel supaya tidak terpotong. */
function StatusTip({ status, title, detail, className = '', focusable = false, children }) {
  const [pos, setPos] = useState(null);
  const show = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const below = rect.top < 110;
    setPos({
      left: Math.min(Math.max(rect.left + rect.width / 2, 130), window.innerWidth - 130),
      top: below ? rect.bottom + 6 : rect.top - 6,
      below,
    });
  };
  const hide = () => setPos(null);
  const { label, hint, dot } = STATUSES[status];
  return (
    <span
      className={`cursor-help ${className}`}
      tabIndex={focusable ? 0 : undefined}
      onMouseEnter={show}
      onMouseLeave={hide}
      onClick={show}
      onFocus={focusable ? show : undefined}
      onBlur={focusable ? hide : undefined}
      onWheel={hide}
    >
      {children}
      {pos &&
        createPortal(
          <div
            role="tooltip"
            style={{ left: pos.left, top: pos.top, transform: `translate(-50%, ${pos.below ? '0' : '-100%'})` }}
            className="fixed z-50 w-60 pointer-events-none rounded-md bg-zinc-900 px-3 py-2 text-[11px] leading-snug text-white shadow-lg"
          >
            {title && <div className="mb-1 text-zinc-300">{title}</div>}
            <div className="flex items-center gap-1.5 font-semibold">
              <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
              {label}
            </div>
            <div className="mt-0.5">{hint}</div>
            {detail && <div className="mt-1 text-zinc-300">{detail}</div>}
          </div>,
          document.body
        )}
    </span>
  );
}

function periodLabel(category, key, row) {
  const document = (row.documents || []).find((d) => d.key === key);
  if (category === 'dokumen_lingkungan') return document?.name || 'Dokumen Lingkungan';
  if (category === 'rkl_rpl') {
    const [period, doc] = key.includes('|') ? key.split('|') : ['', key];
    return `${period} ${RKL_DOCUMENTS[doc] || doc}`.trim();
  }
  if (category === 'neraca_limbah') return MONTHS[Number(key.replace(/\D/g, '')) - 1] || key;
  return key === 'TAHUNAN' ? 'Tahunan' : key;
}

/** Status setiap laporan wajib: { unitId: [{ category, label, items: [{ label, deadline, status }] }] } */
function collectReports({ categories, matrixRows, tasks, submissions, units, year }) {
  const today = new Date().toISOString().slice(0, 10);
  const byUnit = new Map();
  const add = (unitId, entry) => byUnit.set(unitId, [...(byUnit.get(unitId) || []), entry]);

  categories.forEach(({ key: category, label }) => {
    (matrixRows[category] || []).forEach((row) => {
      if (!row.assigned) return;
      const deadlines = Object.entries(row.schedule?.deadlines || {});
      if (deadlines.length === 0) return;
      const items = deadlines
        .sort(
          ([keyA, a], [keyB, b]) =>
            String(a).localeCompare(String(b)) || keyA.localeCompare(keyB, undefined, { numeric: true })
        )
        .map(([key, deadline]) => {
          const reports = (row.reports || []).filter((r) => r.periodKey === key);
          const missingStatus = deadline && today > deadline ? 'terlambat' : 'belum';
          return {
            label: periodLabel(category, key, row),
            deadline,
            status: reports.length > 0 ? uploadedStatus(reports) : missingStatus,
          };
        });
      add(row.unit.id, { category, label, items });
    });
  });

  units.forEach((unit) => {
    const assigned = tasks.filter((t) => isUnitAssigned(t.targetUnits, unit.id));
    if (assigned.length === 0) return;
    const items = assigned.map((t) => {
      const latest = submissions
        .filter((s) => s.taskId === t.id && s.unitId === unit.id && String(s.submittedAt || '').startsWith(String(year)))
        .sort((a, b) => (b.version || 0) - (a.version || 0))[0];
      return { label: t.title, deadline: '', status: latest ? uploadedStatus([latest]) : 'belum' };
    });
    add(unit.id, { category: 'lainnya', label: 'Laporan Lainnya', items });
  });

  return byUnit;
}

/** Rekap laporan wajib setiap unit: mana yang belum diunggah, terlambat, sedang diverifikasi, atau disetujui. */
export default function MissingReportsSection({ categories, matrixRows, tasks, submissions, units, year }) {
  const [category, setCategory] = useState('ALL');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [toggled, setToggled] = useState({});

  const sortedUnits = sortUnitsHierarchically(units);
  const byUnit = collectReports({ categories, matrixRows, tasks, submissions, units, year });
  const query = search.trim().toLowerCase();

  const rows = sortedUnits
    .filter(
      (u) =>
        (unitFilter === 'ALL' || isUnitWithin(u.id, unitFilter, units)) &&
        (!query || u.name.toLowerCase().includes(query) || (u.code || '').toLowerCase().includes(query))
    )
    .map((unit) => {
      const reports = (byUnit.get(unit.id) || []).filter((r) => category === 'ALL' || r.category === category);
      const items = reports.flatMap((r) => r.items);
      const groups = reports
        .map((r) => ({ ...r, items: r.items.filter((i) => matchesStatus(i, statusFilter)) }))
        .filter((r) => r.items.length > 0);
      return {
        unit,
        total: items.length,
        missingAll: items.filter(isMissing).length,
        lateCount: items.filter((i) => i.status === 'terlambat').length,
        groups,
      };
    })
    .filter((r) => r.total > 0);

  const visible = rows.filter((r) => r.groups.length > 0);
  const parentNames = new Map(units.map((u) => [u.id, u.name]));
  const summary = [
    { label: 'Unit belum lengkap', value: rows.filter((r) => r.missingAll > 0).length, icon: Building2, color: 'bg-amber-50 text-amber-700' },
    { label: 'Unit sudah lengkap', value: rows.filter((r) => r.missingAll === 0).length, icon: Check, color: 'bg-emerald-50 text-emerald-700' },
    { label: 'Laporan belum diunggah', value: rows.reduce((s, r) => s + r.missingAll, 0), icon: AlertCircle, color: 'bg-zinc-100 text-zinc-600' },
    { label: 'Di antaranya terlambat', value: rows.reduce((s, r) => s + r.lateCount, 0), icon: AlertCircle, color: 'bg-rose-50 text-crimson' },
  ];

  return (
    <section aria-label="Rekap Upload Laporan per Unit" className="space-y-3">
      <div>
        <h2 className="text-base font-bold text-zinc-900">Rekap Upload Laporan per Unit ({year})</h2>
        <p className="text-xs text-zinc-500 mt-0.5">Laporan setiap unit: mana yang belum diunggah, terlambat, sedang diverifikasi, atau sudah disetujui.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Filter jenis laporan rekap" value={category} onChange={(e) => setCategory(e.target.value)} className={FIELD_CLASS}>
          <option value="ALL">Semua Laporan</option>
          {categories.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
          <option value="lainnya">Laporan Kepatuhan Lainnya</option>
        </select>
        <select aria-label="Filter unit rekap" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)} className={FIELD_CLASS}>
          <option value="ALL">Semua Unit</option>
          {sortedUnits.map((u) => (
            <option key={u.id} value={u.id}>
              {unitOptionPrefix(u.depth)}
              {u.name}
            </option>
          ))}
        </select>
        <select aria-label="Filter status rekap" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={FIELD_CLASS}>
          <option value="ALL">Semua Status</option>
          {STATUS_KEYS.map((key) => (
            <option key={key} value={key}>
              {key === 'belum' ? 'Belum diunggah (termasuk terlambat)' : STATUSES[key].label}
            </option>
          ))}
        </select>
        <UnitSearchBox
          label="Cari unit rekap"
          units={sortedUnits}
          search={search}
          onSearch={setSearch}
          onSelect={setUnitFilter}
          inputClass={FIELD_CLASS}
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {summary.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500">{label}</div>
              <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{value}</div>
            </div>
            <div className={`w-8 h-8 shrink-0 rounded flex items-center justify-center ${color}`}>
              <Icon className="w-4 h-4" />
            </div>
          </div>
        ))}
      </div>

      <div aria-label="Arti warna" className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="text-zinc-500">Arti warna:</span>
        {STATUS_KEYS.map((key) => (
          <StatusTip key={key} status={key} focusable className={`rounded-full px-2 py-0.5 font-medium ${STATUSES[key].chip}`}>
            {STATUSES[key].label}
          </StatusTip>
        ))}
      </div>

      <div className="bg-white border border-zinc-200 rounded-lg overflow-auto max-h-[560px]">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-zinc-50">
            <tr className="border-b border-zinc-200 font-mono text-[10px] uppercase text-zinc-500">
              <th className="px-4 py-2.5 min-w-[220px]">Unit</th>
              <th className="px-3 py-2.5 whitespace-nowrap">Sudah diunggah</th>
              <th className="px-3 py-2.5 min-w-[320px]">Status laporan</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {visible.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-zinc-500">
                  {rows.length === 0 ? 'Tidak ada unit yang sesuai filter.' : 'Tidak ada laporan dengan status ini.'}
                </td>
              </tr>
            )}
            {visible.map(({ unit, total, missingAll, groups }) => {
              // Rincian langsung terbuka bila satu jenis laporan dipilih
              const open = toggled[unit.id] ?? category !== 'ALL';
              return (
                <tr key={unit.id} className="align-top hover:bg-zinc-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-zinc-900">{unit.name}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <UnitLevelBadge level={unit.level} />
                      {parentNames.get(unit.parentId) && (
                        <span className="text-[10px] text-zinc-500">di bawah {parentNames.get(unit.parentId)}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums text-zinc-700">
                    {total - missingAll}/{total}
                  </td>
                  <td className="px-3 py-3">
                    {open ? (
                      <div className="space-y-2">
                        {groups.map((g) => (
                          <div key={g.category}>
                            <div className="font-semibold text-zinc-900">{g.label}</div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {g.items.map((item, i) => (
                                <StatusTip
                                  key={`${item.label}-${i}`}
                                  status={item.status}
                                  title={`${g.label}: ${item.label}`}
                                  detail={item.deadline ? `Tenggat ${item.deadline}` : ''}
                                  className={`rounded px-1.5 py-0.5 text-[11px] ${STATUSES[item.status].chip}`}
                                >
                                  {item.label}
                                </StatusTip>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                        {groups.map((g) => (
                          <span key={g.category} className="inline-flex items-center gap-1 text-[11px] text-zinc-700">
                            {g.label}
                            {STATUS_KEYS.map((key) => {
                              const count = g.items.filter((i) => i.status === key).length;
                              if (count === 0) return null;
                              return (
                                <StatusTip
                                  key={key}
                                  status={key}
                                  title={`${g.label}: ${count} laporan`}
                                  className={`rounded-full px-2 py-0.5 font-semibold tabular-nums ${STATUSES[key].chip}`}
                                >
                                  {count}
                                </StatusTip>
                              );
                            })}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-label={`${open ? 'Tutup' : 'Lihat'} rincian ${unit.name}`}
                      onClick={() => setToggled((prev) => ({ ...prev, [unit.id]: !open }))}
                      className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-semibold text-zinc-700 hover:border-[#0F766E] cursor-pointer"
                    >
                      {open ? 'Tutup' : 'Rincian'}
                      {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-zinc-400">
        Arahkan kursor ke label berwarna untuk melihat artinya. Angka menghitung semua periode wajib tahun {year}, termasuk yang tenggatnya belum tiba.
      </p>
    </section>
  );
}
