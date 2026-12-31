import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Calendar, Camera, Check, CornerDownRight, FileText, X } from 'lucide-react';
import { getComplianceMatrixApi, getNeracaApi, getTPSChecklistApi } from '../../lib/api/silinkApi';
import { getYearOptions, isUnitWithin, sortUnitsHierarchically, unitOptionPrefix } from '../../lib/format';
import { useToast } from '../../lib/alert';
import UnitSearchBox from './UnitSearchBox';

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const SEMESTERS = ['Semester I (Januari - Juni)', 'Semester II (Juli - Desember)'];

const FIELD_CLASS = 'px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-md';

function StatCard({ label, value, hint, icon: Icon, color }) {
  return (
    <div className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
      <div>
        <div className="text-xs text-zinc-500">{label}</div>
        <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{value}</div>
        <div className="text-[11px] text-zinc-400 mt-1">{hint}</div>
      </div>
      <div className={`w-8 h-8 shrink-0 rounded flex items-center justify-center ${color}`}>
        <Icon className="w-4 h-4" />
      </div>
    </div>
  );
}

function SectionShell({ title, path, filters, cards }) {
  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-zinc-900">{title}</h2>
        <Link to={path} className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline">
          <span>Buka menu</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-3">{filters}</div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <StatCard key={card.label} {...card} />
        ))}
      </div>
    </section>
  );
}

function YearSelect({ value, onChange }) {
  return (
    <label className="flex items-center gap-2 text-xs text-zinc-600">
      <span>Tahun upload</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={`${FIELD_CLASS} font-mono`}>
        {getYearOptions().map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </label>
  );
}

function UnitOptions({ units }) {
  return units.map((u) => (
    <option key={u.id} value={u.id}>
      {unitOptionPrefix(u.depth)}
      {u.name}
    </option>
  ));
}

/** Tahun section mengikuti tahun dashboard, tetapi tetap bisa diganti sendiri. */
function useSectionYear(dashboardYear) {
  const [override, setOverride] = useState(null);
  const year = override?.base === dashboardYear ? override.year : dashboardYear;
  return [year, (next) => setOverride({ base: dashboardYear, year: next })];
}

/** Baris matriks satu kategori. Data dashboard dipakai ulang bila tahunnya sama. */
function useMatrixRows(category, year, dashboardYear, shared) {
  const { showToast } = useToast();
  const [own, setOwn] = useState(null);
  const useShared = year === dashboardYear;

  useEffect(() => {
    if (useShared) return undefined;
    let active = true;
    getComplianceMatrixApi(category, year)
      .then((rows) => active && setOwn({ year, rows: rows || [] }))
      .catch((err) => active && showToast(err.message || 'Gagal memuat data pelaporan.', 'err'));
    return () => {
      active = false;
    };
  }, [category, year, useShared, showToast]);

  if (useShared) return shared.year === year ? shared.rows : [];
  return own?.year === year ? own.rows : [];
}

/** Ringkasan menu berbentuk matriks: Dokumen Lingkungan, RKL RPL, Sampah B3, dan Audit Energi. */
export function MatrixSection({ title, path, category, frequencyLabel, dashboardYear, shared }) {
  const [year, setYear] = useSectionYear(dashboardYear);
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [freqFilter, setFreqFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const rows = useMatrixRows(category, year, dashboardYear, shared);

  const allUnits = rows.map((r) => r.unit);
  const assignedRows = rows.filter((r) => r.assigned);
  const unitOptions = sortUnitsHierarchically(assignedRows.map((r) => r.unit));
  // Unit yang dipilih bisa saja tidak ditugaskan di tahun/kategori ini
  const activeUnit = unitOptions.some((u) => u.id === unitFilter) ? unitFilter : 'ALL';
  const query = search.trim().toLowerCase();
  const filteredRows = assignedRows.filter(
    (r) =>
      (activeUnit === 'ALL' || isUnitWithin(r.unit.id, activeUnit, allUnits)) &&
      (freqFilter === 'ALL' || r.schedule?.frequency === freqFilter) &&
      (!query || r.unit.name.toLowerCase().includes(query) || r.unit.code.toLowerCase().includes(query))
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const kpi = { scheduled: 0, required: 0, uploaded: 0, verified: 0, late: 0 };
  filteredRows.forEach((r) => {
    const deadlines = Object.entries(r.schedule?.deadlines || {});
    if (deadlines.length > 0) kpi.scheduled++;
    deadlines.forEach(([key, deadline]) => {
      kpi.required++;
      const report = (r.reports || []).find((x) => x.periodKey === key);
      if (report) {
        kpi.uploaded++;
        if (report.status === 'DISETUJUI') kpi.verified++;
      } else if (deadline && todayStr > deadline) {
        kpi.late++;
      }
    });
  });

  return (
    <SectionShell
      title={title}
      path={path}
      filters={
        <>
          <YearSelect value={year} onChange={setYear} />
          <select
            aria-label={`Filter unit ${title}`}
            value={activeUnit}
            onChange={(e) => setUnitFilter(e.target.value)}
            className={FIELD_CLASS}
          >
            <option value="ALL">Semua Unit</option>
            <UnitOptions units={unitOptions} />
          </select>
          {frequencyLabel && (
            <select
              aria-label={`Filter ${frequencyLabel} ${title}`}
              value={freqFilter}
              onChange={(e) => setFreqFilter(e.target.value)}
              className={FIELD_CLASS}
            >
              <option value="ALL">Semua {frequencyLabel}</option>
              <option value="Tahunan">Tahunan</option>
              <option value="Semester">Semester</option>
              <option value="Triwulan">Triwulan</option>
            </select>
          )}
          <UnitSearchBox
            label={`Cari unit ${title}`}
            units={unitOptions}
            search={search}
            onSearch={setSearch}
            onSelect={setUnitFilter}
            inputClass={FIELD_CLASS}
          />
        </>
      }
      cards={[
        { label: 'Unit dengan Jadwal', value: `${kpi.scheduled}/${filteredRows.length}`, hint: 'Unit dalam filter aktif', icon: Calendar, color: 'bg-indigo-50 text-indigo-600' },
        { label: 'Kewajiban Pelaporan', value: kpi.required, hint: 'Periode yang diwajibkan', icon: FileText, color: 'bg-emerald-50 text-emerald-700' },
        { label: 'Sudah Diunggah', value: `${kpi.uploaded}/${kpi.required}`, hint: `${kpi.verified} laporan terverifikasi`, icon: Check, color: 'bg-[#E6F4F1] text-[#0F766E]' },
        { label: 'Terlambat', value: kpi.late, hint: 'Belum unggah melewati tenggat', icon: AlertCircle, color: 'bg-rose-50 text-crimson' },
      ]}
    />
  );
}

/** Pilihan satu unit beserta pencariannya, untuk laporan yang dihitung per unit. */
function useUnitPicker(rows, user) {
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const units = sortUnitsHierarchically(rows.filter((r) => r.assigned).map((r) => r.unit));
  const preferred = [selectedId, user?.unitId].find((id) => id && units.some((u) => u.id === id));
  return { units, unitId: preferred || units[0]?.id || '', setSelectedId, search, setSearch };
}

function UnitPicker({ title, picker }) {
  return (
    <select
      aria-label={`Pilih unit ${title}`}
      value={picker.unitId}
      onChange={(e) => picker.setSelectedId(e.target.value)}
      className={FIELD_CLASS}
    >
      {picker.units.length === 0 && <option value="">Belum ada unit</option>}
      <UnitOptions units={picker.units} />
    </select>
  );
}

function UnitSearch({ title, picker }) {
  return (
    <UnitSearchBox
      label={`Cari unit ${title}`}
      units={picker.units}
      search={picker.search}
      onSearch={picker.setSearch}
      onSelect={picker.setSelectedId}
      inputClass={FIELD_CLASS}
    />
  );
}

/** Memuat laporan satu unit untuk satu periode; hasil lama tidak ditampilkan saat filter berganti. */
function useUnitReport(fetchReport, unitId, year, period) {
  const { showToast } = useToast();
  const [result, setResult] = useState(null);
  const key = `${unitId}|${year}|${period}`;

  useEffect(() => {
    if (!unitId) return undefined;
    let active = true;
    fetchReport(unitId, year, period)
      .then((data) => active && setResult({ key, data }))
      .catch((err) => active && showToast(err.message || 'Gagal memuat laporan unit.', 'err'));
    return () => {
      active = false;
    };
  }, [fetchReport, unitId, year, period, key, showToast]);

  return result?.key === key ? result.data : null;
}

function StatusPill({ report }) {
  return (
    <span className="px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-700 font-mono text-[11px] font-semibold">
      • {report?.status || 'BELUM_DIISI'}
    </span>
  );
}

function fmtTon(value) {
  return `${Number(value || 0).toFixed(3).replace('.', ',')} t`;
}

// Perhitungan sama dengan menu Neraca Limbah: akumulasi sampai bulan terpilih, satuan KG dikonversi ke TON
function summarizeNeraca(items, month) {
  const sum = { saldoAwal: 0, dihasilkan: 0, dikelola: 0, tidakDikelola: 0 };
  items.forEach((it) => {
    const factor = it.satuan === 'KG' ? 0.001 : 1;
    const valueOf = (m) => Number(it.bulan?.[String(m)] || 0) * factor;
    let total = 0;
    for (let m = 1; m <= month; m++) total += valueOf(m);
    sum.saldoAwal += Number(it.saldoAwal || 0) * factor;
    if (it.perlakuan === 'DIHASILKAN') sum.dihasilkan += total;
    else if (it.perlakuan === 'TIDAK_DIKELOLA') sum.tidakDikelola += total;
    else if (it.perlakuan === 'DISIMPAN_TPS') sum.dikelola += valueOf(month); // stok akhir bulan
    else if (['DIMANFAATKAN', 'DIOLAH', 'DITIMBUN', 'PIHAK_KETIGA'].includes(it.perlakuan)) sum.dikelola += total;
  });
  const tersedia = sum.saldoAwal + sum.dihasilkan;
  return {
    ...sum,
    selisih: tersedia - sum.dikelola - sum.tidakDikelola,
    pctDikelola: tersedia > 0 ? `${((sum.dikelola / tersedia) * 100).toFixed(1)}%` : '—',
  };
}

export function NeracaSection({ title, path, category, user, dashboardYear, shared }) {
  const [year, setYear] = useSectionYear(dashboardYear);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const picker = useUnitPicker(useMatrixRows(category, year, dashboardYear, shared), user);
  const neraca = useUnitReport(getNeracaApi, picker.unitId, year, month);
  const rekap = summarizeNeraca(neraca?.items || [], month);

  return (
    <SectionShell
      title={title}
      path={path}
      filters={
        <>
          <YearSelect value={year} onChange={setYear} />
          <UnitPicker title={title} picker={picker} />
          <select
            aria-label={`Periode ${title}`}
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className={FIELD_CLASS}
          >
            {MONTHS.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
          <UnitSearch title={title} picker={picker} />
          <StatusPill report={neraca} />
        </>
      }
      cards={[
        { label: 'Saldo awal', value: fmtTon(rekap.saldoAwal), hint: 'Sisa periode sebelumnya', icon: CornerDownRight, color: 'bg-indigo-50 text-indigo-600' },
        { label: 'Limbah dihasilkan', value: fmtTon(rekap.dihasilkan), hint: `Akumulasi hingga ${MONTHS[month - 1]}`, icon: FileText, color: 'bg-emerald-50 text-emerald-700' },
        { label: 'Limbah dikelola', value: fmtTon(rekap.dikelola), hint: `${rekap.pctDikelola} dari total tersedia`, icon: Check, color: 'bg-[#E6F4F1] text-[#0F766E]' },
        { label: 'Selisih neraca', value: fmtTon(rekap.selisih), hint: Math.abs(rekap.selisih) < 0.0005 ? 'Neraca seimbang' : 'Periksa selisih pengelolaan', icon: AlertCircle, color: 'bg-emerald-50 text-emerald-700' },
      ]}
    />
  );
}

export function ChecklistSection({ title, path, category, user, dashboardYear, shared }) {
  const [year, setYear] = useSectionYear(dashboardYear);
  const [semester, setSemester] = useState(new Date().getMonth() < 6 ? 1 : 2);
  const picker = useUnitPicker(useMatrixRows(category, year, dashboardYear, shared), user);
  const checklist = useUnitReport(getTPSChecklistApi, picker.unitId, year, semester);
  const items = checklist?.items || [];

  return (
    <SectionShell
      title={title}
      path={path}
      filters={
        <>
          <YearSelect value={year} onChange={setYear} />
          <UnitPicker title={title} picker={picker} />
          <select
            aria-label={`Periode ${title}`}
            value={semester}
            onChange={(e) => setSemester(Number(e.target.value))}
            className={FIELD_CLASS}
          >
            {SEMESTERS.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
          <UnitSearch title={title} picker={picker} />
          <StatusPill report={checklist} />
        </>
      }
      cards={[
        { label: 'Total Ketentuan', value: items.length, hint: 'Butir yang diperiksa', icon: FileText, color: 'bg-indigo-50 text-indigo-600' },
        { label: 'Sesuai (YA)', value: items.filter((i) => i.answer === 'YA').length, hint: 'Ketentuan terpenuhi', icon: Check, color: 'bg-emerald-50 text-emerald-700' },
        { label: 'Tidak Sesuai (TIDAK)', value: items.filter((i) => i.answer === 'TIDAK').length, hint: 'Perlu diperbaiki', icon: X, color: 'bg-rose-50 text-crimson' },
        { label: 'Eviden Foto Terpasang', value: `${items.filter((i) => i.photoUrl).length}/${items.length}`, hint: 'Foto bukti lapangan', icon: Camera, color: 'bg-[#E6F4F1] text-[#0F766E]' },
      ]}
    />
  );
}
