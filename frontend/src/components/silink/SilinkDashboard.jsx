import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Download, ArrowRight } from 'lucide-react';
import SilinkLayout from '../SilinkLayout';
import AnalyticsCharts from '../common/AnalyticsCharts';
import { ChecklistSection, MatrixSection, NeracaSection } from './DashboardSections';
import MissingReportsSection from './MissingReportsSection';
import { getUnitsApi } from '../../lib/api/unitApi';
import { getComplianceMatrixApi } from '../../lib/api/silinkApi';
import { getTasksApi } from '../../lib/api/taskApi';
import { getSubmissionsApi } from '../../lib/api/submissionApi';
import { getYearOptions, isUnitAssigned, sortUnitsHierarchically } from '../../lib/format';
import { useUnitCollapse } from '../../lib/useUnitCollapse';
import UnitLabel, { UnitLevelBadge, unitRowClass } from '../common/UnitLabel';
import { exportRowsToExcel } from '../../lib/exportExcel';
import { useToast } from '../../lib/alert';

const CATEGORIES = [
  { key: 'dokumen_lingkungan', label: 'Dokumen Lingkungan', path: '/dokumen-lingkungan' },
  { key: 'rkl_rpl', label: 'Laporan RKL-RPL', path: '/laporan/rkl-rpl' },
  { key: 'neraca_limbah', label: 'Neraca Limbah B3', path: '/laporan/neraca-limbah' },
  { key: 'sampah_b3', label: 'Sampah B3 & Non B3', path: '/laporan/sampah-b3' },
  { key: 'audit_energi', label: 'Audit Energi', path: '/laporan/audit-energi' },
  { key: 'checklist_tps', label: 'Checklist TPS LB3', path: '/laporan/checklist-tps' },
];

// Dashboard setiap menu yang ditampilkan ulang di sini, urut sesuai menu samping
const MENU_SECTIONS = [
  { category: 'dokumen_lingkungan', title: 'Dashboard Dokumen Lingkungan', Section: MatrixSection },
  { category: 'rkl_rpl', title: 'Dashboard Laporan RKL-RPL', Section: MatrixSection, frequencyLabel: 'Durasi' },
  { category: 'neraca_limbah', title: 'Dashboard Neraca Limbah B3', Section: NeracaSection },
  { category: 'sampah_b3', title: 'Dashboard Laporan Sampah B3 dan Non B3', Section: MatrixSection, frequencyLabel: 'Frekuensi' },
  { category: 'audit_energi', title: 'Dashboard Laporan Audit Energi', Section: MatrixSection, frequencyLabel: 'Frekuensi' },
  { category: 'checklist_tps', title: 'Dashboard Checklist Gudang TPS LB3', Section: ChecklistSection },
];

// Laporan Kepatuhan Lainnya: satu kewajiban = satu jenis laporan untuk satu unit tujuan
function summarizeOtherReports(tasks, submissions, units, year) {
  const yearSubs = submissions.filter((s) => String(s.submittedAt || '').startsWith(String(year)));
  let required = 0;
  let uploaded = 0;
  let verified = 0;
  tasks.forEach((task) => {
    units.forEach((unit) => {
      const targets = task.targetUnits || [];
      if (!targets.includes('ALL') && !targets.includes(unit.id)) return;
      required++;
      const subs = yearSubs.filter((s) => s.taskId === task.id && s.unitId === unit.id);
      if (subs.length > 0) uploaded++;
      if (subs.some((s) => s.status === 'DISETUJUI')) verified++;
    });
  });
  return {
    key: 'lainnya',
    label: 'Laporan Kepatuhan Lainnya',
    path: '/laporan/lainnya',
    totalUnits: units.length,
    required,
    uploaded,
    verified,
    pending: yearSubs.filter((s) => s.status === 'MENUNGGU').length,
    late: 0,
  };
}

export default function SilinkDashboard({ user, onLogout }) {
  const { showToast } = useToast();
  const [year, setYear] = useState(new Date().getFullYear());
  const [units, setUnits] = useState([]);
  const [assignedUnits, setAssignedUnits] = useState([]); // unit dengan minimal satu tugas laporan
  const [statsByCategory, setStatsByCategory] = useState([]);
  const [matrixData, setMatrixData] = useState({ year: null, rows: {}, tasks: [], submissions: [] }); // matriks per kategori untuk dashboard tiap menu

  const monitoredUnits = sortUnitsHierarchically(assignedUnits);
  const unitCollapse = useUnitCollapse(monitoredUnits, units);

  const loadData = useCallback(async () => {
    try {
      const [unitsData, tasksData, subsData, ...matrices] = await Promise.all([
        getUnitsApi(),
        getTasksApi(),
        getSubmissionsApi(),
        ...CATEGORIES.map((c) => getComplianceMatrixApi(c.key, year)),
      ]);
      setUnits(unitsData || []);
      setMatrixData({
        year,
        rows: Object.fromEntries(CATEGORIES.map((c, i) => [c.key, matrices[i] || []])),
        tasks: tasksData || [],
        submissions: subsData || [],
      });
      setAssignedUnits(
        (unitsData || []).filter(
          (u) =>
            matrices.some((rows) => (rows || []).some((r) => r.assigned && r.unit.id === u.id)) ||
            (tasksData || []).some((t) => isUnitAssigned(t.targetUnits, u.id))
        )
      );

      const todayStr = new Date().toISOString().slice(0, 10);
      const computed = CATEGORIES.map((cat, idx) => {
        const rows = (matrices[idx] || []).filter((r) => r.assigned);
        let required = 0;
        let uploaded = 0;
        let verified = 0;
        let pending = 0;
        let late = 0;

        rows.forEach((row) => {
          const deadlines = row.schedule?.deadlines || {};
          const reports = row.reports || [];
          pending += reports.filter((r) => r.status === 'MENUNGGU').length;
          Object.entries(deadlines).forEach(([pKey, dDate]) => {
            required++;
            const periodReports = reports.filter((r) => r.periodKey === pKey);
            if (periodReports.length > 0) {
              uploaded++;
              if (periodReports.some((r) => r.status === 'DISETUJUI')) verified++;
            } else if (dDate && todayStr > dDate) {
              late++;
            }
          });
        });

        return { ...cat, totalUnits: rows.length, required, uploaded, verified, pending, late };
      });
      computed.push(summarizeOtherReports(tasksData || [], subsData || [], unitsData || [], year));
      setStatsByCategory(computed);
    } catch (err) {
      showToast(err.message || 'Gagal memuat dashboard SILINK.', 'err');
    }
  }, [year, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalRequired = statsByCategory.reduce((s, c) => s + c.required, 0);
  const totalUploaded = statsByCategory.reduce((s, c) => s + c.uploaded, 0);
  const totalVerified = statsByCategory.reduce((s, c) => s + c.verified, 0);
  const totalLate = statsByCategory.reduce((s, c) => s + c.late, 0);

  function handleExportSummary() {
    exportRowsToExcel(
      `SILINK_Ringkasan_${year}.xlsx`,
      `Ringkasan ${year}`,
      statsByCategory.map((c) => ({
        Kategori: c.label,
        Tahun: year,
        'Total Unit': c.totalUnits,
        'Kewajiban Periode': c.required,
        'Sudah Diunggah': c.uploaded,
        Terverifikasi: c.verified,
        'Menunggu Verifikasi': c.pending,
        Terlambat: c.late,
        'Kepatuhan Unggah': c.required > 0 ? c.uploaded / c.required : 0,
      })),
      {
        title: `Ringkasan Kepatuhan Pelaporan Lingkungan Tahun ${year}`,
        meta: [
          ['Total unit terdaftar', units.length],
          ['Sudah diunggah', `${totalUploaded} dari ${totalRequired} kewajiban`],
        ],
        centerColumns: ['Tahun'],
        numFmt: { 'Kepatuhan Unggah': '0%' },
      }
    ).catch((err) => showToast(err.message || 'Gagal membuat file Excel.', 'err'));
  }

  return (
    <SilinkLayout
      user={user}
      breadcrumb="SILINK / Dashboard"
      title="Dashboard Monitoring SILINK"
      onLogout={onLogout}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900">Dashboard</h1>
            <p className="text-sm text-zinc-500 mt-1">
              Halo, <span className="font-semibold text-zinc-800">{user?.username}</span>. Berikut ringkasan kepatuhan pelaporan lingkungan seluruh unit PLN tahun {year}.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded font-mono"
            >
              {getYearOptions().map((y) => (
                <option key={y} value={y}>
                  Tahun {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportSummary}
              className="flex items-center gap-1.5 px-3 py-2 bg-white border border-zinc-200 hover:border-[#0F766E] text-zinc-700 rounded text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Role guidance strip (plain and helpful) */}
        <div className="bg-white border border-zinc-200 border-l-4 border-l-[#0F766E] rounded-lg px-4 py-3 text-xs text-zinc-600">
          {user?.role === 'master' ? (
            <>
              Anda masuk sebagai <strong className="text-zinc-900">Master</strong>. Anda dapat mengatur jadwal, menambah jenis laporan kustom, mengunggah &amp; memverifikasi laporan, serta mengelola unit dan akun karyawan.
            </>
          ) : user?.role === 'verifikator' ? (
            <>
              Anda masuk sebagai <strong className="text-zinc-900">Verifikator</strong>. Anda dapat mengunggah, memeriksa, menilai, dan menyetujui laporan unit Anda dan unit di bawahnya.
            </>
          ) : (
            <>
              Anda masuk sebagai <strong className="text-zinc-900">Admin</strong>. Silakan pilih menu laporan di samping untuk mengunggah dokumen yang menjadi tugas Anda.
            </>
          )}
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-zinc-200 rounded-lg p-4">
            <div className="text-xs text-zinc-500">Total Unit Terdaftar</div>
            <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{units.length}</div>
            <div className="text-[11px] text-zinc-400 mt-1">Induk, Pelaksana &amp; Layanan</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg p-4">
            <div className="text-xs text-zinc-500">Total Kewajiban Pelaporan</div>
            <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{totalRequired}</div>
            <div className="text-[11px] text-zinc-400 mt-1">Periode wajib tahun {year}</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg p-4">
            <div className="text-xs text-zinc-500">Sudah Diunggah</div>
            <div className="text-2xl font-bold text-[#0F766E] mt-1 tabular-nums">
              {totalUploaded}/{totalRequired}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">{totalVerified} laporan terverifikasi</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg p-4">
            <div className="text-xs text-zinc-500">Terlambat</div>
            <div className="text-2xl font-bold text-crimson mt-1 tabular-nums">{totalLate}</div>
            <div className="text-[11px] text-zinc-400 mt-1">Belum unggah melewati tenggat</div>
          </div>
        </div>

        {/* Category Matrix Summary Cards */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900">
              Rekap Kepatuhan per Kategori ({year})
            </h2>
          </div>
          <div className="divide-y divide-zinc-200">
            {statsByCategory.map((c) => {
              const pct = c.required > 0 ? Math.round((c.uploaded / c.required) * 100) : 0;
              return (
                <div
                  key={c.key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/70"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-bold text-zinc-900">{c.label}</div>
                    <div className="text-xs text-zinc-500 flex flex-wrap gap-3 font-mono">
                      <span>Diunggah: {c.uploaded}/{c.required} ({pct}%)</span>
                      <span className="text-[#0F766E]">Disetujui: {c.verified}</span>
                      <span className="text-[#92400E]">Menunggu: {c.pending}</span>
                      <span className="text-crimson">Terlambat: {c.late}</span>
                    </div>
                  </div>
                  <Link
                    to={c.path}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F766E] hover:bg-[#0D2B27] text-white rounded text-xs font-semibold shrink-0"
                  >
                    <span>Buka Dashboard</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>

        {/* Unit mana saja yang laporannya masih kurang */}
        {matrixData.year !== null && (
          <MissingReportsSection
            categories={CATEGORIES}
            matrixRows={matrixData.rows}
            tasks={matrixData.tasks}
            submissions={matrixData.submissions}
            units={units}
            year={matrixData.year}
          />
        )}

        {/* Dashboard tiap menu, lengkap dengan filter dan pencariannya */}
        {matrixData.year !== null &&
          MENU_SECTIONS.map(({ category, title, Section, frequencyLabel }) => (
            <Section
              key={category}
              title={title}
              path={CATEGORIES.find((c) => c.key === category).path}
              category={category}
              frequencyLabel={frequencyLabel}
              user={user}
              dashboardYear={year}
              shared={{ year: matrixData.year, rows: matrixData.rows[category] || [] }}
            />
          ))}

        {/* Hierarchical Unit Overview */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-x-auto">
          <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50">
            <h2 className="text-sm font-bold text-zinc-900">Hirarki Unit Terpantau</h2>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50/70 font-mono text-[10px] uppercase text-zinc-500">
                <th className="px-4 py-2.5">Nama Unit</th>
                <th className="px-4 py-2.5">Tingkatan</th>
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Lokasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {monitoredUnits.filter((u) => unitCollapse.isVisible(u.id)).map((u) => (
                <tr key={u.id} className={unitRowClass(u.level)}>
                  <td className="px-4 py-2.5 font-semibold text-zinc-900">
                    <UnitLabel unit={u} showMeta={false} collapse={unitCollapse.propsFor(u.id)} />
                  </td>
                  <td className="px-4 py-2.5"><UnitLevelBadge level={u.level} /></td>
                  <td className="px-4 py-2.5 font-mono text-zinc-700">{u.code}</td>
                  <td className="px-4 py-2.5 text-zinc-500">{u.location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <AnalyticsCharts currentUser={user} units={units} />
      </div>
    </SilinkLayout>
  );
}
