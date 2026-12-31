import React, { Fragment, useEffect, useState, useCallback, useMemo } from 'react';
import { Download, Check, AlertCircle, Calendar, FileText, ExternalLink, X } from 'lucide-react';
import SilinkLayout from '../SilinkLayout';
import {
  getComplianceMatrixApi,
  upsertComplianceScheduleApi,
  uploadComplianceReportApi,
  updateReportAssignmentApi,
  updateUnitDocumentsApi,
  verifyComplianceReportApi,
} from '../../lib/api/silinkApi';
import { canFillUnit, canVerifyUnit, getYearOptions, isUnitWithin, sortUnitsHierarchically, UNIT_LEVEL_LABELS, unitOptionPrefix } from '../../lib/format';
import { useUnitCollapse } from '../../lib/useUnitCollapse';
import UnitLabel, { unitRowClass } from '../common/UnitLabel';
import { exportRowsToExcel } from '../../lib/exportExcel';
import UnitAssignmentButton from '../common/UnitAssignmentButton';
import UnitDocumentsModal from '../common/UnitDocumentsModal';
import { useToast } from '../../lib/alert';

const PERIOD_COLUMNS = ['TW I', 'TW II', 'TW III', 'TW IV', 'SMT I', 'SMT II', 'TAHUNAN'];

function getDefaultDeadlines(year, freq) {
  if (freq === 'Triwulan') {
    return {
      'TW I': `${year}-03-31`,
      'TW II': `${year}-06-30`,
      'TW III': `${year}-09-30`,
      'TW IV': `${year}-12-31`,
    };
  }
  if (freq === 'Semester') {
    return {
      'SMT I': `${year}-06-30`,
      'SMT II': `${year}-12-31`,
    };
  }
  return {
    TAHUNAN: `${year}-12-31`,
  };
}

// Periode untuk laporan berdurasi: kunci "TW I|LAPORAN", sedangkan tahunan cukup "LAPORAN"
const DURATION_PERIODS = {
  Triwulan: ['TW I', 'TW II', 'TW III', 'TW IV'],
  Semester: ['SMT I', 'SMT II'],
  Tahunan: ['TAHUNAN'],
};

function durationKey(period, doc) {
  return period === 'TAHUNAN' ? doc : `${period}|${doc}`;
}

/** Waktu upload dalam jam setempat, misalnya "31 Des 2026, 14.05" */
function formatUploadTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function ComplianceMatrixPage({
  user,
  category,
  title,
  breadcrumbLabel,
  description,
  tableTitle,
  documents, // diisi untuk laporan sekali per tahun tanpa frekuensi: [[kunci, judul]]
  customDocuments = false, // daftar laporan diatur Master untuk setiap unit
  withDuration = false, // durasi (triwulan/semester/tahunan) diatur Master untuk setiap unit
  onLogout,
}) {
  const showFrequency = !documents || withDuration;
  const frequencyLabel = withDuration ? 'Durasi' : 'Frekuensi';
  const columns = documents || PERIOD_COLUMNS.map((col) => [col, col]);
  const { showToast } = useToast();
  const [year, setYear] = useState(new Date().getFullYear());
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [freqFilter, setFreqFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const defaultDeadlinesFor = (freq) => {
    const base = getDefaultDeadlines(year, freq);
    if (!withDuration) return base;
    return Object.fromEntries(
      DURATION_PERIODS[freq].flatMap((p) => documents.map(([doc]) => [durationKey(p, doc), base[p]]))
    );
  };
  const columnLabel = (key, unitId) =>
    (withDuration && key.includes('|') && `${key.split('|')[0]} • ${columnLabel(key.split('|')[1])}`) ||
    rows.find((r) => r.unit.id === unitId)?.documents?.find((d) => d.key === key)?.name ||
    columns.find(([k]) => k === key)?.[1] ||
    key;

  // Modals
  const [scheduleModal, setScheduleModal] = useState(null); // { unit, frequency, deadlines }
  const [documentsModal, setDocumentsModal] = useState(null); // baris unit yang diatur laporannya
  const [uploadModal, setUploadModal] = useState(null); // { unit, periodKey, deadlineDate, existingReport }
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadNotes, setUploadNotes] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [saving, setSaving] = useState(false);

  const allUnits = useMemo(() => rows.map((r) => r.unit), [rows]);
  const isMaster = user?.role === 'master';
  const canVerify = user?.role === 'verifikator';

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getComplianceMatrixApi(category, year);
      setRows(data || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat matriks pelaporan.', 'err');
    } finally {
      setLoading(false);
    }
  }, [category, year, showToast]);

  useEffect(() => {
    loadMatrix();
  }, [loadMatrix]);

  const hierarchicalRows = useMemo(() => {
    // Unit yang tidak ditugaskan tidak ditampilkan
    const assignedRows = rows.filter((r) => r.assigned);
    const sortedUnits = sortUnitsHierarchically(assignedRows.map((r) => r.unit));
    const mapById = new Map(assignedRows.map((r) => [r.unit.id, r]));
    return sortedUnits
      .map((u) => {
        const row = mapById.get(u.id);
        return row ? { ...row, unit: u } : null;
      })
      .filter(Boolean);
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hierarchicalRows.filter((r) => {
      // Memilih unit atasan ikut menampilkan semua unit di bawahnya
      if (unitFilter !== 'ALL' && !isUnitWithin(r.unit.id, unitFilter, allUnits)) return false;
      if (freqFilter !== 'ALL' && r.schedule?.frequency !== freqFilter) return false;
      if (
        q &&
        !r.unit.name.toLowerCase().includes(q) &&
        !r.unit.code.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [hierarchicalRows, allUnits, unitFilter, freqFilter, search]);

  // Hanya memengaruhi baris tabel; ringkasan dan Export Excel tetap memakai semua unit
  const unitCollapse = useUnitCollapse(
    filteredRows.map((r) => r.unit),
    allUnits,
    freqFilter !== 'ALL' || Boolean(search.trim())
  );

  const todayStr = new Date().toISOString().slice(0, 10);

  const kpi = useMemo(() => {
    let unitWithSchedule = 0;
    let totalRequired = 0;
    let uploaded = 0;
    let verified = 0;
    let late = 0;

    filteredRows.forEach((r) => {
      const deadlines = r.schedule?.deadlines || {};
      const keys = Object.keys(deadlines);
      if (keys.length > 0) unitWithSchedule++;
      keys.forEach((k) => {
        totalRequired++;
        const rep = (r.reports || []).find((x) => x.periodKey === k);
        if (rep) {
          uploaded++;
          if (rep.status === 'DISETUJUI') verified++;
        } else if (deadlines[k] && todayStr > deadlines[k]) {
          late++;
        }
      });
    });

    return {
      unitWithSchedule,
      totalUnits: filteredRows.length,
      totalRequired,
      uploaded,
      verified,
      late,
    };
  }, [filteredRows, todayStr]);

  function openScheduleEditor(row) {
    const frequency = row.schedule?.frequency || 'Tahunan';
    const saved = row.schedule?.deadlines || getDefaultDeadlines(year, 'Tahunan');
    setScheduleModal({
      unit: row.unit,
      frequency,
      // Pada laporan berdurasi, urutan tenggat mengikuti urutan periode
      deadlines: withDuration ? { ...defaultDeadlinesFor(frequency), ...saved } : { ...saved },
      reports: row.reports || [],
      initial: { frequency, deadlines: saved },
    });
  }

  async function handleSaveSchedule(e) {
    e.preventDefault();
    if (!scheduleModal) return;
    setSaving(true);
    try {
      await upsertComplianceScheduleApi({
        category,
        unitId: scheduleModal.unit.id,
        year,
        frequency: scheduleModal.frequency,
        deadlines: scheduleModal.deadlines,
      });
      showToast(`Jadwal ${scheduleModal.unit.name} (${year}) disimpan.`);
      setScheduleModal(null);
      loadMatrix();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan jadwal.', 'err');
    } finally {
      setSaving(false);
    }
  }

  function openUploadDialog(row, periodKey, deadlineDate, existingReport) {
    setUploadModal({
      unit: row.unit,
      periodKey,
      deadlineDate,
      existingReport,
    });
    setUploadFile(null);
    setUploadNotes(existingReport?.notes || '');
    setVerifyNote('');
  }

  async function handleUploadSubmit(e) {
    e.preventDefault();
    if (!uploadModal || !uploadFile) {
      showToast('Pilih file dokumen terlebih dahulu.', 'err');
      return;
    }
    setSaving(true);
    try {
      await uploadComplianceReportApi({
        category,
        unitId: uploadModal.unit.id,
        year,
        periodKey: uploadModal.periodKey,
        notes: uploadNotes,
        file: uploadFile,
      });
      showToast(`${columnLabel(uploadModal.periodKey, uploadModal.unit.id)} ${uploadModal.unit.name} berhasil diunggah.`);
      setUploadModal(null);
      loadMatrix();
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah laporan.', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleVerify(reportId, decision) {
    if (decision === 'REVISI' && !verifyNote.trim()) {
      showToast('Catatan revisi wajib diisi.', 'err');
      return;
    }
    setSaving(true);
    try {
      await verifyComplianceReportApi(reportId, decision, verifyNote.trim());
      showToast(`Laporan ${decision === 'DISETUJUI' ? 'disetujui' : 'dikembalikan untuk revisi'}.`);
      setUploadModal(null);
      loadMatrix();
    } catch (err) {
      showToast(err.message || 'Gagal memverifikasi laporan.', 'err');
    } finally {
      setSaving(false);
    }
  }

  function handleExportExcel() {
    const exportRows = [];
    filteredRows.forEach((r) => {
      const deadlines = r.schedule?.deadlines || {};
      const rowObj = {
        Unit: r.unit.name,
        Kode: r.unit.code,
        Tingkatan: UNIT_LEVEL_LABELS[r.unit.level] || r.unit.level,
      };
      if (customDocuments) {
        // Satu baris Excel untuk setiap laporan yang ditugaskan
        (r.documents || []).forEach((d) => {
          const rep = (r.reports || []).find((x) => x.periodKey === d.key);
          const late = !rep && todayStr > deadlines[d.key];
          exportRows.push({
            ...rowObj,
            Laporan: d.name,
            Status: rep ? rep.status : late ? 'Terlambat' : 'Belum diunggah',
            Tenggat: deadlines[d.key] || '-',
            File: rep ? { text: rep.fileName, hyperlink: rep.fileUrl } : '-',
          });
        });
        return;
      }
      if (withDuration) {
        // Satu baris Excel untuk setiap periode sesuai durasi unit
        const freq = r.schedule?.frequency || 'Tahunan';
        DURATION_PERIODS[freq].forEach((period) => {
          const line = { ...rowObj, Durasi: freq, Periode: period === 'TAHUNAN' ? 'Tahunan' : period };
          documents.forEach(([doc, label]) => {
            const dDate = deadlines[durationKey(period, doc)];
            const rep = (r.reports || []).find((x) => x.periodKey === durationKey(period, doc));
            if (rep) line[label] = { text: `${rep.status}\n${rep.fileName}`, hyperlink: rep.fileUrl };
            else line[label] = `${todayStr > dDate ? 'Terlambat' : 'Belum diunggah'}\nTenggat ${dDate}`;
          });
          exportRows.push(line);
        });
        return;
      }
      if (!documents) rowObj.Frekuensi = r.schedule?.frequency || 'Tahunan';
      columns.forEach(([col, label]) => {
        const dDate = deadlines[col];
        if (!dDate) {
          rowObj[label] = '-';
        } else {
          const rep = (r.reports || []).find((x) => x.periodKey === col);
          if (rep) {
            rowObj[label] = { text: `${rep.status}\n${rep.fileName}`, hyperlink: rep.fileUrl };
          } else {
            rowObj[label] = todayStr > dDate ? `Terlambat\nTenggat ${dDate}` : `Belum diunggah\nTenggat ${dDate}`;
          }
        }
      });
      exportRows.push(rowObj);
    });
    exportRowsToExcel(`SILINK_${category}_${year}.xlsx`, breadcrumbLabel, exportRows, {
      title: `${breadcrumbLabel} Tahun ${year}`,
      meta: [
        ['Jumlah unit', kpi.totalUnits],
        ['Sudah diunggah', `${kpi.uploaded} dari ${kpi.totalRequired} kewajiban`],
        ['Disetujui', kpi.verified],
        ['Terlambat', kpi.late],
      ],
      statusColumns: customDocuments ? ['Status'] : columns.map(([, label]) => label),
      centerColumns: ['Kode', 'Tingkatan', 'Frekuensi', 'Tenggat', 'Durasi', 'Periode'],
    }).catch((err) => showToast(err.message || 'Gagal membuat file Excel.', 'err'));
  }

  return (
    <SilinkLayout
      user={user}
      breadcrumb={`SILINK / ${breadcrumbLabel}`}
      title={title}
      onLogout={onLogout}
    >
      <div className="space-y-5">
        {/* Top Title + Export */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#0F766E] font-semibold">
              LINGKUNGAN &amp; KEPATUHAN
            </div>
            <h1 className="text-2xl font-bold text-zinc-900 mt-0.5">{title}</h1>
            <p className="text-xs text-zinc-500 mt-1">{description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isMaster && (
              <UnitAssignmentButton
                reportName={breadcrumbLabel}
                units={rows.map((r) => r.unit)}
                targetUnits={rows.filter((r) => r.assigned).map((r) => r.unit.id)}
                onSave={async (targetUnits) => {
                  await updateReportAssignmentApi(category, targetUnits);
                  loadMatrix();
                }}
              />
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-zinc-200 hover:border-[#0F766E] text-zinc-700 rounded-md text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-zinc-600">
            <span>Tahun upload</span>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-md font-mono"
            >
              {getYearOptions().map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <select
            value={unitFilter}
            onChange={(e) => {
              setUnitFilter(e.target.value);
              unitCollapse.expandAll();
            }}
            className="px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-md"
          >
            <option value="ALL">Semua Unit</option>
            {hierarchicalRows.map((r) => (
              <option key={r.unit.id} value={r.unit.id}>
                {unitOptionPrefix(r.unit.depth)}
                {r.unit.name}
              </option>
            ))}
          </select>

          {showFrequency && (
            <select
              value={freqFilter}
              onChange={(e) => setFreqFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-md"
            >
              <option value="ALL">Semua {frequencyLabel}</option>
              <option value="Tahunan">Tahunan</option>
              <option value="Semester">Semester</option>
              <option value="Triwulan">Triwulan</option>
            </select>
          )}

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari unit..."
            className="flex-1 min-w-[180px] px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-md focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500">Unit dengan Jadwal</div>
              <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">
                {kpi.unitWithSchedule}/{kpi.totalUnits}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">Unit dalam filter aktif</div>
            </div>
            <div className="w-8 h-8 rounded bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500">Kewajiban Pelaporan</div>
              <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">
                {kpi.totalRequired}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">Periode yang diwajibkan</div>
            </div>
            <div className="w-8 h-8 rounded bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500">Sudah Diunggah</div>
              <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">
                {kpi.uploaded}/{kpi.totalRequired}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">{kpi.verified} laporan terverifikasi</div>
            </div>
            <div className="w-8 h-8 rounded bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center">
              <Check className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500">Terlambat</div>
              <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{kpi.late}</div>
              <div className="text-[11px] text-zinc-400 mt-1">Belum unggah melewati tenggat</div>
            </div>
            <div className="w-8 h-8 rounded bg-rose-50 text-crimson flex items-center justify-center">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Info Strip */}
        <div className="bg-white border border-zinc-200 border-l-4 border-l-[#0F766E] rounded-lg px-4 py-3">
          <div className="text-xs font-bold text-zinc-900">Cara menggunakan</div>
          <div className="text-xs text-zinc-500 mt-0.5">
            {customDocuments && isMaster
              ? 'Klik Atur laporan untuk menentukan laporan apa saja yang wajib diunggah tiap unit. Nama laporan bebas, dan setiap laporan cukup diunggah satu kali per tahun.'
              : withDuration
              ? `${isMaster ? 'Klik Edit jadwal untuk memilih durasi (triwulan, semester, atau tahunan) dan tenggat tiap unit. ' : ''}Setiap periode wajib diisi Laporan RKL RPL dan BAST.${isMaster ? '' : ' Anda hanya dapat mengunggah untuk unit Anda dan unit di bawahnya.'}`
              : documents
              ? 'Setiap dokumen cukup diunggah satu kali per tahun. Pilih tahun upload untuk melihat dokumen tahun lain. Anda hanya dapat mengunggah untuk unit Anda dan unit di bawahnya.'
              : isMaster
              ? 'Klik Edit jadwal untuk mengatur frekuensi dan tenggat kalender tiap unit. Tanda — berarti periode tidak diwajibkan.'
              : canVerify
              ? 'Klik Unggah untuk melampirkan laporan atau Detail / Ganti untuk memeriksa dan menyetujui laporan unit Anda dan unit di bawahnya.'
              : 'Klik tombol Unggah pada periode yang menjadi kewajiban Anda. Tanda — berarti periode tidak diwajibkan.'}
          </div>
        </div>

        {/* Matrix Table */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-900">
              {tableTitle || `Matriks Pelaporan ${title.replace(/^Dashboard\s+/i, '')} • ${year}`}
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 font-mono text-[10px] uppercase text-zinc-500">
                  <th className="px-4 py-3 min-w-[200px]">UNIT</th>
                  {showFrequency && <th className="px-3 py-3 uppercase">{frequencyLabel}</th>}
                  {customDocuments ? (
                    <>
                      <th className="px-3 py-3 min-w-[170px]">LAPORAN YANG DITUGASKAN</th>
                      <th className="px-3 py-3">STATUS</th>
                      <th className="px-3 py-3 whitespace-nowrap">WAKTU UPLOAD</th>
                      <th className="px-3 py-3">TENGGAT</th>
                      <th className="px-3 py-3">AKSI</th>
                    </>
                  ) : columns.map(([col, label]) => (
                    <th key={col} className="px-3 py-3 text-center min-w-[110px]">
                      {label}
                    </th>
                  ))}
                  {isMaster && <th className="px-3 py-3 text-right">{customDocuments ? 'PENGATURAN' : showFrequency ? 'JADWAL' : 'TENGGAT'}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {loading ? (
                  <tr>
                    <td colSpan={customDocuments ? 7 : columns.length + 3} className="px-4 py-10 text-center font-mono text-xs text-zinc-500">
                      Memuat data pelaporan...
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={customDocuments ? 7 : columns.length + 3} className="px-4 py-10 text-center font-mono text-xs text-zinc-500">
                      Tidak ada unit yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.filter((r) => unitCollapse.isVisible(r.unit.id)).map((row) => {
                    const deadlines = row.schedule?.deadlines || {};
                    const reportStatus = (rep, isLate) =>
                      rep ? (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          rep.status === 'DISETUJUI'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rep.status === 'REVISI'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        • {rep.status === 'DISETUJUI' ? 'Disetujui' : rep.status === 'REVISI' ? 'Revisi' : 'Menunggu'}
                      </span>
                    ) : isLate ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-50 text-crimson text-[10px] font-semibold">
                        • Terlambat
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 text-[10px] font-medium">
                        • Belum diunggah
                      </span>
                    );
                    const reportAction = (rep, isLate, col, dDate) =>
                      isLate && (!rep || rep.status !== 'REVISI') ? (
                      <button
                        type="button"
                        disabled
                        className="px-2.5 py-1 rounded bg-zinc-100 text-zinc-400 border border-zinc-200 text-[11px] font-medium cursor-not-allowed"
                      >
                        Tenggat lewat
                      </button>
                    ) : !rep && !canFillUnit(user, row.unit.id, allUnits) ? null : (
                      <button
                        type="button"
                        onClick={() => openUploadDialog(row, col, dDate, rep)}
                        className="px-2.5 py-1 rounded bg-[#E6F4F1] hover:bg-[#0F766E] text-[#0F766E] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        {!rep
                          ? 'Unggah'
                          : !canFillUnit(user, row.unit.id, allUnits)
                          ? 'Detail'
                          : rep.status === 'REVISI'
                          ? 'Perbaiki'
                          : 'Detail / Ganti'}
                      </button>
                    );
                    const findReport = (col, dDate) => {
                      const rep = (row.reports || []).find((r) => r.periodKey === col);
                      return { rep, isLate: !rep && todayStr > dDate };
                    };
                    const renderReport = (col, dDate) => {
                      const { rep, isLate } = findReport(col, dDate);
                      return (
                        <div className={withDuration && row.schedule?.frequency !== 'Tahunan' ? 'flex flex-wrap items-center justify-end gap-2' : 'inline-flex flex-col items-center gap-1'}>
                          {reportStatus(rep, isLate)}
                          <span className="font-mono text-[10px] text-zinc-500">{dDate}</span>
                          {reportAction(rep, isLate, col, dDate)}
                        </div>
                      );
                    };
                    // Dokumen Lingkungan: satu baris per laporan, kolom unit dan pengaturan digabung
                    const docs = customDocuments ? row.documents || [] : [];
                    const rowSpan = Math.max(docs.length, 1);
                    const renderDocumentCells = (d) => {
                      const dDate = deadlines[d.key];
                      const { rep, isLate } = findReport(d.key, dDate);
                      return (
                        <>
                          <td className="px-3 py-3 font-medium text-zinc-900 break-words">{d.name}</td>
                          <td className="px-3 py-3 whitespace-nowrap">{reportStatus(rep, isLate)}</td>
                          <td className="px-3 py-3 whitespace-nowrap font-mono text-[11px] text-zinc-600">
                            {formatUploadTime(rep?.submittedAt)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap font-mono text-[11px] text-zinc-600">{dDate}</td>
                          <td className="px-3 py-3 whitespace-nowrap">{reportAction(rep, isLate, d.key, dDate)}</td>
                        </>
                      );
                    };
                    return (
                      <Fragment key={row.unit.id}>
                      <tr className={unitRowClass(row.unit.level)}>
                        <td rowSpan={rowSpan} className={`px-4 py-3.5 font-semibold text-zinc-900 ${rowSpan > 1 ? 'align-top' : ''}`}>
                          <UnitLabel unit={row.unit} collapse={unitCollapse.propsFor(row.unit.id)} />
                        </td>
                        {showFrequency && (
                          <td className="px-3 py-3.5">
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-medium">
                              {row.schedule?.frequency || 'Tahunan'}
                            </span>
                          </td>
                        )}
                        {customDocuments ? (
                          docs.length > 0 ? renderDocumentCells(docs[0]) : <td colSpan={5} className="px-3 py-3 text-zinc-500">—</td>
                        ) : withDuration && row.schedule?.frequency !== 'Tahunan' ? columns.map(([doc]) => (
                          <td key={doc} className="px-3 py-2 min-w-[330px]">
                            <div className="divide-y divide-zinc-100">
                              {(DURATION_PERIODS[row.schedule?.frequency] || []).map((period) => (
                                <div key={period} className="py-1.5 flex items-center justify-between gap-3">
                                  <span className="shrink-0 font-mono text-[11px] font-semibold text-zinc-700">{period}</span>
                                  {renderReport(durationKey(period, doc), deadlines[durationKey(period, doc)])}
                                </div>
                              ))}
                            </div>
                          </td>
                        )) : columns.map(([col]) => {
                          const dDate = deadlines[col];
                          return (
                            <td key={col} className={`px-3 text-center ${dDate ? 'py-3' : 'py-3.5 text-zinc-400'}`}>
                              {dDate ? renderReport(col, dDate) : '—'}
                            </td>
                          );
                        })}
                        {isMaster && (
                          <td rowSpan={rowSpan} className={`px-3 py-3.5 text-right whitespace-nowrap ${customDocuments ? 'align-top space-x-1.5' : ''}`}>
                            {customDocuments && (
                              <button
                                type="button"
                                onClick={() => setDocumentsModal(row)}
                                className="px-2.5 py-1.5 border border-[#0F766E] hover:bg-[#E6F4F1] rounded text-xs font-semibold text-[#0F766E] bg-white cursor-pointer"
                              >
                                Atur laporan
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openScheduleEditor(row)}
                              className="px-2.5 py-1.5 border border-zinc-200 hover:border-[#0F766E] rounded text-xs font-medium text-zinc-700 bg-white cursor-pointer"
                            >
                              {showFrequency ? 'Edit jadwal' : 'Edit tenggat'}
                            </button>
                          </td>
                        )}
                      </tr>
                      {docs.slice(1).map((d) => (
                        <tr key={d.key} className={unitRowClass(row.unit.level)}>
                          {renderDocumentCells(d)}
                        </tr>
                      ))}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal: Atur laporan per unit */}
      {documentsModal && (
        <UnitDocumentsModal
          unit={documentsModal.unit}
          documents={documentsModal.documents}
          uploadedKeys={(documentsModal.reports || []).map((r) => r.periodKey)}
          onSave={async (next) => {
            await updateUnitDocumentsApi(category, documentsModal.unit.id, next);
            loadMatrix();
          }}
          onClose={() => setDocumentsModal(null)}
        />
      )}

      {/* Modal: Edit Jadwal (Kalender) */}
      {scheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setScheduleModal(null)} />
          <div className="relative bg-white border border-zinc-200 rounded-lg w-full max-w-md z-10 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase text-zinc-500">ATUR JADWAL KALENDER</div>
                <h3 className="text-sm font-bold text-zinc-900">
                  {scheduleModal.unit.name} ({year})
                </h3>
              </div>
              <button type="button" onClick={() => setScheduleModal(null)} className="p-1 text-zinc-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSchedule} className="p-5 space-y-4">
              <div className={showFrequency ? '' : 'hidden'}>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">{frequencyLabel} Pelaporan</label>
                <select
                  value={scheduleModal.frequency}
                  onChange={(e) => {
                    const freq = e.target.value;
                    setScheduleModal((prev) => ({
                      ...prev,
                      frequency: freq,
                      deadlines: withDuration
                        ? {
                            ...defaultDeadlinesFor(freq),
                            ...(freq === prev.initial.frequency ? prev.initial.deadlines : {}),
                          }
                        : getDefaultDeadlines(year, freq),
                    }));
                  }}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded"
                >
                  <option value="Tahunan">Tahunan</option>
                  <option value="Semester">Semester (SMT I &amp; SMT II)</option>
                  <option value="Triwulan">Triwulan (TW I - TW IV)</option>
                </select>
              </div>

              {withDuration && scheduleModal.reports.some((r) => !(r.periodKey in scheduleModal.deadlines)) && (
                <div className="bg-amber-50 border border-amber-200 rounded px-3 py-2 text-xs text-amber-900">
                  Unit ini sudah punya laporan pada durasi {scheduleModal.initial.frequency}. File tidak dihapus, hanya
                  disembunyikan, dan muncul lagi bila durasinya dikembalikan.
                </div>
              )}

              <div className="space-y-2.5 max-h-[45vh] overflow-y-auto">
                <div className="text-xs font-semibold text-zinc-700">Tenggat Tanggal (Kalender)</div>
                {Object.entries(scheduleModal.deadlines).map(([pKey, dDate]) => (
                  <div key={pKey} className="flex items-center justify-between gap-3">
                    <span className={`text-xs font-semibold text-zinc-700 ${documents ? 'flex-1 min-w-0 break-words' : 'font-mono w-24'}`}>
                      {columnLabel(pKey, scheduleModal.unit.id)}
                    </span>
                    <input
                      type="date"
                      required
                      value={dDate}
                      onChange={(e) =>
                        setScheduleModal((prev) => ({
                          ...prev,
                          deadlines: { ...prev.deadlines, [pKey]: e.target.value },
                        }))
                      }
                      className="flex-1 px-3 py-1.5 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded"
                    />
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-zinc-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleModal(null)}
                  className="px-4 py-2 text-xs border border-zinc-200 rounded cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-[#0F766E] text-white text-xs font-semibold rounded cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Unggah / Detail / Verifikasi Laporan */}
      {uploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setUploadModal(null)} />
          <div className="relative bg-white border border-zinc-200 rounded-lg w-full max-w-lg z-10 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase text-zinc-500">
                  {uploadModal.unit.name} • {columnLabel(uploadModal.periodKey, uploadModal.unit.id)} ({year})
                </div>
                <h3 className="text-sm font-bold text-zinc-900">Unggah &amp; Status Laporan</h3>
              </div>
              <button type="button" onClick={() => setUploadModal(null)} className="p-1 text-zinc-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {uploadModal.existingReport && (
                <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold">
                      Status: {uploadModal.existingReport.status}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500">
                      Oleh {uploadModal.existingReport.submittedBy}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-zinc-800">
                      {uploadModal.existingReport.fileName}
                    </span>
                    <a
                      href={uploadModal.existingReport.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0F766E] text-white rounded text-[11px] font-semibold shrink-0"
                    >
                      <span>Buka File</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  {uploadModal.existingReport.verifierNote && (
                    <div className="text-[11px] text-zinc-600 border-t border-zinc-200 pt-2">
                      Catatan verifikator: {uploadModal.existingReport.verifierNote}
                    </div>
                  )}
                </div>
              )}

              {canFillUnit(user, uploadModal.unit.id, allUnits) && (
              <form onSubmit={handleUploadSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    {uploadModal.existingReport ? 'Ganti File Laporan' : 'Pilih File Laporan'}
                  </label>
                  <input
                    type="file"
                    required
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full text-xs font-mono bg-zinc-50 border border-zinc-200 rounded p-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Keterangan Tambahan</label>
                  <textarea
                    rows={2}
                    value={uploadNotes}
                    onChange={(e) => setUploadNotes(e.target.value)}
                    placeholder="Catatan singkat terkait laporan..."
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2 bg-[#0F766E] hover:bg-[#0D2B27] text-white text-xs font-semibold rounded cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan pada Database SILINK'}
                </button>
              </form>
              )}

              {uploadModal.existingReport &&
                canVerifyUnit(user, uploadModal.unit.id, allUnits) && (
                  <div className="pt-4 border-t border-zinc-200 space-y-2.5">
                    <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                      VERIFIKASI LAPORAN
                    </div>
                    <input
                      type="text"
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                      placeholder="Catatan verifikator (wajib jika Minta Revisi)..."
                      className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleVerify(uploadModal.existingReport.id, 'REVISI')}
                        className="py-2 bg-rose-50 hover:bg-crimson text-crimson hover:text-white border border-crimson rounded text-xs font-semibold cursor-pointer"
                      >
                        Minta Revisi
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleVerify(uploadModal.existingReport.id, 'DISETUJUI')}
                        className="py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-xs font-semibold cursor-pointer"
                      >
                        Setujui Laporan
                      </button>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </SilinkLayout>
  );
}
