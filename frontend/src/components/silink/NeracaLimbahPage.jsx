import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Download, Plus, Trash2, Check, AlertCircle, CornerDownRight, FileText, X } from 'lucide-react';
import SilinkLayout from '../SilinkLayout';
import { getUnitsApi } from '../../lib/api/unitApi';
import { getNeracaApi, saveNeracaApi, verifyNeracaApi, getReportAssignmentApi, updateReportAssignmentApi } from '../../lib/api/silinkApi';
import { canFillUnit, canVerifyUnit, getYearOptions, isUnitAssigned, sortUnitsHierarchically, unitOptionPrefix } from '../../lib/format';
import { exportSheetsToExcel } from '../../lib/exportExcel';
import { useToast } from '../../lib/alert';
import UnitAssignmentButton from '../common/UnitAssignmentButton';

const MONTHS = [
  { num: 1, short: 'JAN', name: 'Januari' },
  { num: 2, short: 'FEB', name: 'Februari' },
  { num: 3, short: 'MAR', name: 'Maret' },
  { num: 4, short: 'APR', name: 'April' },
  { num: 5, short: 'MEI', name: 'Mei' },
  { num: 6, short: 'JUN', name: 'Juni' },
  { num: 7, short: 'JUL', name: 'Juli' },
  { num: 8, short: 'AGS', name: 'Agustus' },
  { num: 9, short: 'SEP', name: 'September' },
  { num: 10, short: 'OKT', name: 'Oktober' },
  { num: 11, short: 'NOV', name: 'November' },
  { num: 12, short: 'DES', name: 'Desember' },
];

const PERLAKUAN_OPTIONS = [
  { value: 'DIHASILKAN', label: 'Dihasilkan' },
  { value: 'DISIMPAN_TPS', label: 'Disimpan di TPS' },
  { value: 'DIMANFAATKAN', label: 'Dimanfaatkan Sendiri' },
  { value: 'DIOLAH', label: 'Diolah Sendiri' },
  { value: 'DITIMBUN', label: 'Ditimbun Sendiri' },
  { value: 'PIHAK_KETIGA', label: 'Diserahkan Pihak Ketiga Berizin' },
  { value: 'TIDAK_DIKELOLA', label: 'Tidak Dikelola' },
];

function fmtTon(val) {
  return `${Number(val || 0).toFixed(3).replace('.', ',')} t`;
}

function fmtNum(val) {
  return Number(val || 0).toFixed(3).replace('.', ',');
}

export default function NeracaLimbahPage({ user, onLogout }) {
  const { showToast } = useToast();
  const [units, setUnits] = useState([]);
  const [unitId, setUnitId] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [neraca, setNeraca] = useState(null);
  const [items, setItems] = useState([]);
  const [attachment, setAttachment] = useState(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newItem, setNewItem] = useState({
    jenis: 'Oli Bekas / Minyak Pelumas Bekas',
    sumber: 'Pemeliharaan Trafo & Genset',
    satuan: 'TON',
    perlakuan: 'DIHASILKAN',
    saldoAwal: 0,
  });
  const [verifyNote, setVerifyNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [targetUnits, setTargetUnits] = useState(['ALL']);

  useEffect(() => {
    getUnitsApi()
      .then((data) => {
        const sorted = sortUnitsHierarchically(data || []);
        setUnits(sorted);
        if (sorted.length > 0) {
          const preferred = user?.unitId && sorted.find((u) => u.id === user.unitId);
          setUnitId(preferred ? preferred.id : sorted[0].id);
        }
      })
      .catch((err) => showToast(err.message || 'Gagal memuat unit.', 'err'));
  }, [user?.unitId, showToast]);

  const loadNeraca = useCallback(async () => {
    if (!unitId) return;
    try {
      const data = await getNeracaApi(unitId, year, month);
      setNeraca(data);
      setItems(data?.items || []);
      setAttachment(null);
    } catch (err) {
      showToast(err.message || 'Gagal memuat neraca limbah.', 'err');
    }
  }, [unitId, year, month, showToast]);

  useEffect(() => {
    loadNeraca();
  }, [loadNeraca]);

  useEffect(() => {
    getReportAssignmentApi('neraca_limbah')
      .then((data) => setTargetUnits(data?.targetUnits || ['ALL']))
      .catch((err) => showToast(err.message || 'Gagal memuat unit wajib lapor.', 'err'));
  }, [showToast]);

  const selectedUnit = units.find((u) => u.id === unitId);
  const canEdit = isUnitAssigned(targetUnits, unitId) && canFillUnit(user, unitId, units);

  // Unit yang tidak ditugaskan tidak ditampilkan pada pilihan unit
  const assignedUnits = units.filter((u) => isUnitAssigned(targetUnits, u.id));
  const fallbackUnitId = assignedUnits.length > 0 && !assignedUnits.some((u) => u.id === unitId) ? assignedUnits[0].id : '';
  useEffect(() => {
    if (fallbackUnitId) setUnitId(fallbackUnitId);
  }, [fallbackUnitId]);
  const selectedMonthName = MONTHS.find((m) => m.num === month)?.name || '';

  const rekap = useMemo(() => {
    const totals = {
      saldoAwal: 0,
      DIHASILKAN: 0,
      DISIMPAN_TPS: 0,
      DIMANFAATKAN: 0,
      DIOLAH: 0,
      DITIMBUN: 0,
      PIHAK_KETIGA: 0,
      TIDAK_DIKELOLA: 0,
    };

    items.forEach((it) => {
      const factor = it.satuan === 'KG' ? 0.001 : 1;
      totals.saldoAwal += Number(it.saldoAwal || 0) * factor;

      if (it.perlakuan === 'DISIMPAN_TPS') {
        // Saldo TPS adalah stok pada akhir bulan terpilih
        const val = Number(it.bulan?.[String(month)] || 0) * factor;
        totals.DISIMPAN_TPS += val;
      } else {
        let acc = 0;
        for (let m = 1; m <= month; m++) {
          acc += Number(it.bulan?.[String(m)] || 0) * factor;
        }
        if (totals[it.perlakuan] !== undefined) {
          totals[it.perlakuan] += acc;
        }
      }
    });

    const totalTersedia = totals.saldoAwal + totals.DIHASILKAN;
    const jumlahDikelola =
      totals.DISIMPAN_TPS +
      totals.DIMANFAATKAN +
      totals.DIOLAH +
      totals.DITIMBUN +
      totals.PIHAK_KETIGA;
    const selisih = totalTersedia - jumlahDikelola - totals.TIDAK_DIKELOLA;
    const pctDikelola = totalTersedia > 0 ? ((jumlahDikelola / totalTersedia) * 100).toFixed(1) : null;

    const pctOf = (v) => (totalTersedia > 0 ? `${((v / totalTersedia) * 100).toFixed(1)}%` : '—');

    return {
      ...totals,
      totalTersedia,
      jumlahDikelola,
      selisih,
      pctDikelola,
      pctOf,
    };
  }, [items, month]);

  function handleAddLimbah(e) {
    e.preventDefault();
    setItems((prev) => [
      ...prev,
      {
        id: `NL-${Date.now()}`,
        jenis: newItem.jenis.trim(),
        sumber: newItem.sumber.trim(),
        satuan: newItem.satuan,
        perlakuan: newItem.perlakuan,
        saldoAwal: Number(newItem.saldoAwal || 0),
        bulan: {},
      },
    ]);
    setAddModalOpen(false);
  }

  function handleCellChange(idx, field, val) {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        if (field === 'saldoAwal') return { ...it, saldoAwal: Number(val || 0) };
        return { ...it, bulan: { ...(it.bulan || {}), [field]: Number(val || 0) } };
      })
    );
  }

  function handleRemoveItem(idx) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleLoadSample() {
    setItems([
      {
        id: `NL-S1`,
        jenis: 'Oli Bekas (B105d)',
        sumber: 'Pemeliharaan Trafo & Genset',
        satuan: 'TON',
        perlakuan: 'DIHASILKAN',
        saldoAwal: 0.45,
        bulan: { 1: 0.12, 2: 0.15, 3: 0.1, 10: 0.2 },
      },
      {
        id: `NL-S2`,
        jenis: 'Oli Bekas (B105d)',
        sumber: 'TPS Limbah B3 Unit',
        satuan: 'TON',
        perlakuan: 'PIHAK_KETIGA',
        saldoAwal: 0,
        bulan: { 1: 0.2, 3: 0.25, 10: 0.3 },
      },
      {
        id: `NL-S3`,
        jenis: 'Oli Bekas (B105d)',
        sumber: 'Stok Akhir TPS LB3',
        satuan: 'TON',
        perlakuan: 'DISIMPAN_TPS',
        saldoAwal: 0,
        bulan: { 10: 0.27 },
      },
    ]);
    showToast('Contoh format neraca dimuat. Anda dapat mengubah angka atau menyimpannya.');
  }

  async function handleSave(targetStatus) {
    if (!unitId) return;
    setSaving(true);
    try {
      const saved = await saveNeracaApi({
        unitId,
        year,
        month,
        status: targetStatus,
        items,
        attachment,
      });
      setNeraca(saved);
      setItems(saved?.items || []);
      setAttachment(null);
      showToast(
        targetStatus === 'MENUNGGU'
          ? 'Laporan Neraca Limbah B3 diajukan untuk verifikasi.'
          : 'Draft Neraca Limbah B3 disimpan.'
      );
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan neraca.', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleVerify(decision) {
    if (!neraca?.id) return;
    if (decision === 'REVISI' && !verifyNote.trim()) {
      showToast('Catatan revisi wajib diisi.', 'err');
      return;
    }
    setSaving(true);
    try {
      await verifyNeracaApi(neraca.id, decision, verifyNote.trim());
      showToast(`Neraca ${decision === 'DISETUJUI' ? 'disetujui' : 'dikembalikan untuk revisi'}.`);
      loadNeraca();
    } catch (err) {
      showToast(err.message || 'Gagal memverifikasi neraca.', 'err');
    } finally {
      setSaving(false);
    }
  }

  function handleExportExcel() {
    const detailRows = items.map((it) => {
      const row = {
        Jenis: it.jenis,
        Sumber: it.sumber,
        Satuan: it.satuan,
        Perlakuan: PERLAKUAN_OPTIONS.find((p) => p.value === it.perlakuan)?.label || it.perlakuan,
        'Saldo Awal': it.saldoAwal || 0,
      };
      MONTHS.forEach((m) => {
        row[m.short] = it.bulan?.[String(m.num)] || 0;
      });
      return row;
    });

    const rekapRows = [
      ['Saldo awal', rekap.saldoAwal],
      ['Dihasilkan', rekap.DIHASILKAN],
      ['Total tersedia', rekap.totalTersedia],
      ['Disimpan di TPS', rekap.DISIMPAN_TPS],
      ['Dimanfaatkan sendiri', rekap.DIMANFAATKAN],
      ['Diolah sendiri', rekap.DIOLAH],
      ['Ditimbun sendiri', rekap.DITIMBUN],
      ['Diserahkan ke pihak ketiga berizin', rekap.PIHAK_KETIGA],
      ['Total dikelola', rekap.jumlahDikelola],
      ['Tidak dikelola', rekap.TIDAK_DIKELOLA],
      ['Selisih', rekap.selisih],
    ].map(([uraian, jumlah]) => ({
      Uraian: uraian,
      'Jumlah (TON)': jumlah,
      '% dari Total Tersedia': rekap.totalTersedia > 0 ? jumlah / rekap.totalTersedia : '-',
    }));

    const meta = [
      ['Unit', selectedUnit?.name || unitId],
      ['Periode', `${selectedMonthName} ${year}`],
      ['Status', (neraca?.status || 'BELUM_DIISI').replace('_', ' ')],
    ];
    const volumeFormat = '#,##0.000';

    exportSheetsToExcel(`Neraca_Limbah_B3_${selectedUnit?.code || unitId}_${year}_${month}.xlsx`, [
      {
        name: 'Rekapitulasi TON',
        title: 'REKAPITULASI NERACA LIMBAH B3',
        meta,
        rows: rekapRows,
        numFmt: { 'Jumlah (TON)': volumeFormat, '% dari Total Tersedia': '0.0%' },
        boldRows: (row) => ['Total tersedia', 'Total dikelola', 'Selisih'].includes(row.Uraian),
      },
      {
        name: 'Rincian Bulanan',
        title: 'RINCIAN BULANAN NERACA LIMBAH B3',
        meta,
        rows: detailRows,
        centerColumns: ['Satuan'],
        numFmt: Object.fromEntries(['Saldo Awal', ...MONTHS.map((m) => m.short)].map((col) => [col, volumeFormat])),
      },
    ]).catch((err) => showToast(err.message || 'Gagal membuat file Excel.', 'err'));
  }

  return (
    <SilinkLayout
      user={user}
      breadcrumb="SILINK / Laporan Neraca Limbah"
      title="Dashboard Neraca Limbah B3"
      onLogout={onLogout}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900">Neraca Limbah B3</h1>
            <p className="text-sm text-zinc-500 mt-1">
              Catat volume limbah setiap bulan dan pantau keseimbangan pengelolaannya.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user?.role === 'master' && (
              <UnitAssignmentButton
                reportName="Laporan Neraca Limbah"
                units={units}
                targetUnits={targetUnits}
                onSave={async (next) => {
                  await updateReportAssignmentApi('neraca_limbah', next);
                  setTargetUnits(next);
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
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-zinc-500">Unit</span>
            <select
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="px-3 py-1.5 bg-white border border-zinc-200 rounded-md font-medium"
            >
              {assignedUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {unitOptionPrefix(u.depth)}
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-500">Tahun</span>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="px-3 py-1.5 bg-white border border-zinc-200 rounded-md font-mono"
            >
              {getYearOptions().map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-zinc-500">Periode</span>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="px-3 py-1.5 bg-white border border-zinc-200 rounded-md font-medium"
            >
              {MONTHS.map((m) => (
                <option key={m.num} value={m.num}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-700 font-mono text-[11px] font-semibold">
            • {neraca?.status || 'BELUM_DIISI'}
          </span>
        </div>

        {unitId && !canEdit && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-900">
            {user?.unitId && !isUnitAssigned(targetUnits, user.unitId)
              ? 'Unit Anda tidak mendapat tugas untuk mengisi laporan ini.'
              : `Anda hanya dapat mengisi laporan unit Anda dan unit di bawahnya. Data ${selectedUnit?.name || 'unit lain'} hanya bisa dilihat.`}
          </div>
        )}

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500">Saldo awal</div>
              <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{fmtTon(rekap.saldoAwal)}</div>
              <div className="text-[11px] text-zinc-400 mt-1">Sisa periode sebelumnya</div>
            </div>
            <div className="w-8 h-8 rounded bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <CornerDownRight className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500">Limbah dihasilkan</div>
              <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{fmtTon(rekap.DIHASILKAN)}</div>
              <div className="text-[11px] text-zinc-400 mt-1">Akumulasi hingga {selectedMonthName}</div>
            </div>
            <div className="w-8 h-8 rounded bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500">Limbah dikelola</div>
              <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{fmtTon(rekap.jumlahDikelola)}</div>
              <div className="text-[11px] text-zinc-400 mt-1">
                {rekap.pctDikelola ? `${rekap.pctDikelola}% dari total tersedia` : '— dari total tersedia'}
              </div>
            </div>
            <div className="w-8 h-8 rounded bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center">
              <Check className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-lg p-4 flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500">Selisih neraca</div>
              <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{fmtTon(rekap.selisih)}</div>
              <div className="text-[11px] text-zinc-400 mt-1">
                {Math.abs(rekap.selisih) < 0.0005 ? 'Neraca seimbang' : 'Periksa selisih pengelolaan'}
              </div>
            </div>
            <div className="w-8 h-8 rounded bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Info Strip */}
        <div className="bg-white border border-zinc-200 border-l-4 border-l-[#0F766E] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-zinc-900">Input berdasarkan periode pelaporan</div>
            <div className="text-xs text-zinc-500 mt-0.5">
              Masukkan saldo awal dan volume tiap perlakuan hingga bulan terpilih. Gunakan satuan TON atau KG per jenis; rekap gabungan dikonversi ke TON.
            </div>
          </div>
          <button
            type="button"
            onClick={handleLoadSample}
            className="px-3 py-1.5 border border-zinc-200 hover:border-[#0F766E] rounded text-xs font-medium text-zinc-700 bg-white cursor-pointer"
          >
            Muat Contoh
          </button>
        </div>

        {/* Neraca Pengelolaan Table */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">Neraca Pengelolaan Limbah B3</h2>
              <div className="text-[11px] text-zinc-500">
                {selectedUnit?.name} • Periode {selectedMonthName} {year}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0D2B27] text-white rounded-md text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Jenis Limbah</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 font-mono text-[10px] uppercase text-zinc-500">
                  <th className="px-3 py-2.5 min-w-[180px]" rowSpan={2}>JENIS / SUMBER / SATUAN</th>
                  <th className="px-3 py-2.5 min-w-[140px]" rowSpan={2}>PERLAKUAN</th>
                  <th className="px-3 py-2.5 text-center min-w-[90px]" rowSpan={2}>SALDO AWAL</th>
                  <th className="px-3 py-1.5 text-center border-b border-zinc-200 bg-[#E6F4F1]/50" colSpan={12}>
                    TAHUN {year}
                  </th>
                  <th className="px-2 py-2.5" rowSpan={2}></th>
                </tr>
                <tr className="border-b border-zinc-200 bg-zinc-50 font-mono text-[10px] uppercase text-zinc-500">
                  {MONTHS.map((m) => (
                    <th
                      key={m.num}
                      className={`px-2 py-1.5 text-center min-w-[66px] ${
                        m.num === month ? 'bg-[#0F766E] text-white font-bold' : ''
                      }`}
                    >
                      {m.short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={16} className="px-4 py-10 text-center text-xs text-zinc-500">
                      Belum ada jenis limbah. Klik <strong>+ Jenis Limbah</strong> untuk mulai mengisi atau <strong>Muat Contoh</strong> untuk melihat format.
                    </td>
                  </tr>
                ) : (
                  items.map((it, idx) => (
                    <tr key={it.id || idx} className="hover:bg-zinc-50/60">
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-zinc-900">{it.jenis}</div>
                        <div className="text-[11px] text-zinc-500">
                          {it.sumber} • <span className="font-mono font-bold">{it.satuan}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] font-medium text-zinc-700">
                        {PERLAKUAN_OPTIONS.find((p) => p.value === it.perlakuan)?.label || it.perlakuan}
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="0.001"
                          value={it.saldoAwal ?? 0}
                          onChange={(e) => handleCellChange(idx, 'saldoAwal', e.target.value)}
                          className="w-20 px-2 py-1 text-right font-mono text-xs bg-zinc-50 border border-zinc-200 rounded"
                        />
                      </td>
                      {MONTHS.map((m) => (
                        <td
                          key={m.num}
                          className={`px-1 py-2 ${m.num > month ? 'opacity-40 bg-zinc-50' : ''}`}
                        >
                          <input
                            type="number"
                            step="0.001"
                            disabled={m.num > month}
                            value={it.bulan?.[String(m.num)] ?? ''}
                            placeholder="0"
                            onChange={(e) => handleCellChange(idx, String(m.num), e.target.value)}
                            className="w-16 px-1.5 py-1 text-right font-mono text-xs bg-white border border-zinc-200 rounded"
                          />
                        </td>
                      ))}
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="p-1 text-zinc-400 hover:text-crimson cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 border-t border-zinc-200 bg-zinc-50 text-[11px] text-zinc-500">
            Saldo TPS adalah stok pada akhir bulan, bukan penjumlahan stok bulanan. Nilai bulan setelah periode terpilih tidak dihitung.
          </div>
        </div>

        {/* Rekapitulasi Pengelolaan (TON) */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">Rekapitulasi Pengelolaan (TON)</h2>
              <div className="text-[11px] text-zinc-500">
                Saldo awal + dihasilkan sampai {selectedMonthName} {year}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-700 font-mono text-[11px] font-semibold">
              • {Math.abs(rekap.selisih) < 0.0005 ? 'Seimbang' : 'Ada Selisih'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 font-mono text-[10px] uppercase">
                  <th className="px-3 py-2.5 bg-zinc-50 text-zinc-600">SALDO AWAL</th>
                  <th className="px-3 py-2.5 bg-zinc-50 text-zinc-600">TOTAL TERSEDIA</th>
                  <th className="px-3 py-2.5 bg-amber-100/70 text-amber-900">DIHASILKAN</th>
                  <th className="px-3 py-2.5 bg-orange-100/70 text-orange-900">DISIMPAN DI TPS</th>
                  <th className="px-3 py-2.5 bg-emerald-100/70 text-emerald-900">DIMANFAATKAN SENDIRI</th>
                  <th className="px-3 py-2.5 bg-sky-100/70 text-sky-900">DIOLAH SENDIRI</th>
                  <th className="px-3 py-2.5 bg-rose-100/70 text-rose-900">DITIMBUN SENDIRI</th>
                  <th className="px-3 py-2.5 bg-lime-100/70 text-lime-900">DISERAHKAN PIHAK KETIGA BERIZIN</th>
                  <th className="px-3 py-2.5 bg-zinc-200/70 text-zinc-800">TIDAK DIKELOLA</th>
                  <th className="px-3 py-2.5 bg-zinc-50 text-zinc-700">SELISIH</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 font-mono">
                <tr className="font-bold text-zinc-900">
                  <td className="px-3 py-3">{fmtNum(rekap.saldoAwal)}</td>
                  <td className="px-3 py-3">{fmtNum(rekap.totalTersedia)}</td>
                  <td className="px-3 py-3 bg-amber-50/40">{fmtNum(rekap.DIHASILKAN)}</td>
                  <td className="px-3 py-3 bg-orange-50/40">{fmtNum(rekap.DISIMPAN_TPS)}</td>
                  <td className="px-3 py-3 bg-emerald-50/40">{fmtNum(rekap.DIMANFAATKAN)}</td>
                  <td className="px-3 py-3 bg-sky-50/40">{fmtNum(rekap.DIOLAH)}</td>
                  <td className="px-3 py-3 bg-rose-50/40">{fmtNum(rekap.DITIMBUN)}</td>
                  <td className="px-3 py-3 bg-lime-50/40">{fmtNum(rekap.PIHAK_KETIGA)}</td>
                  <td className="px-3 py-3 bg-zinc-100/40">{fmtNum(rekap.TIDAK_DIKELOLA)}</td>
                  <td className="px-3 py-3">{fmtNum(rekap.selisih)}</td>
                </tr>
                <tr className="text-[11px] text-zinc-500">
                  <td className="px-3 py-2 text-left font-sans font-semibold" colSpan={2}>
                    Persentase terhadap total tersedia
                  </td>
                  <td className="px-3 py-2 bg-amber-50/40">{rekap.pctOf(rekap.DIHASILKAN)}</td>
                  <td className="px-3 py-2 bg-orange-50/40">{rekap.pctOf(rekap.DISIMPAN_TPS)}</td>
                  <td className="px-3 py-2 bg-emerald-50/40">{rekap.pctOf(rekap.DIMANFAATKAN)}</td>
                  <td className="px-3 py-2 bg-sky-50/40">{rekap.pctOf(rekap.DIOLAH)}</td>
                  <td className="px-3 py-2 bg-rose-50/40">{rekap.pctOf(rekap.DITIMBUN)}</td>
                  <td className="px-3 py-2 bg-lime-50/40">{rekap.pctOf(rekap.PIHAK_KETIGA)}</td>
                  <td className="px-3 py-2 bg-zinc-100/40">{rekap.pctOf(rekap.TIDAK_DIKELOLA)}</td>
                  <td className="px-3 py-2">{rekap.pctOf(rekap.selisih)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="p-4 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-zinc-200 bg-zinc-50/50">
            <div>
              <div className="text-[11px] text-zinc-500">Jumlah dikelola</div>
              <div className="text-base font-bold text-zinc-900 tabular-nums">{fmtTon(rekap.jumlahDikelola)}</div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Persentase dikelola</div>
              <div className="text-base font-bold text-zinc-900 tabular-nums">
                {rekap.pctDikelola ? `${rekap.pctDikelola}%` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Tidak dikelola</div>
              <div className="text-base font-bold text-zinc-900 tabular-nums">{fmtTon(rekap.TIDAK_DIKELOLA)}</div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500">Selisih / belum terjelaskan</div>
              <div className="text-base font-bold text-zinc-900 tabular-nums">{fmtTon(rekap.selisih)}</div>
            </div>
          </div>

          {/* Footer: Attachment + Actions */}
          <div className="px-4 py-3.5 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-bold text-zinc-900">
                Status laporan: {neraca?.status || 'Belum diisi'}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                <input
                  type="file"
                  accept=".pdf,.xls,.xlsx,.jpg,.png"
                  onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                  className="text-[11px] font-mono"
                />
                {neraca?.attachmentUrl && (
                  <a
                    href={neraca.attachmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0F766E] underline font-semibold"
                  >
                    Lampiran tersimpan ({neraca.attachmentName})
                  </a>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving || !canEdit}
                onClick={() => handleSave('DRAFT')}
                className="disabled:opacity-50 disabled:pointer-events-none px-4 py-2 border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800 rounded-md text-xs font-semibold cursor-pointer"
              >
                Simpan Draft
              </button>
              <button
                type="button"
                disabled={saving || !canEdit}
                onClick={() => handleSave('MENUNGGU')}
                className="disabled:opacity-50 disabled:pointer-events-none px-4 py-2 bg-[#0F766E] hover:bg-[#0D2B27] text-white rounded-md text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Ajukan Laporan'}
              </button>
            </div>
          </div>

          {canVerifyUnit(user, unitId, units) && neraca?.status === 'MENUNGGU' && (
            <div className="px-4 py-3 border-t border-zinc-200 bg-amber-50/50 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Catatan verifikator..."
                className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => handleVerify('REVISI')}
                className="px-3 py-1.5 bg-rose-50 text-crimson border border-crimson rounded text-xs font-semibold cursor-pointer"
              >
                Minta Revisi
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleVerify('DISETUJUI')}
                className="px-3 py-1.5 bg-emerald-700 text-white rounded text-xs font-semibold cursor-pointer"
              >
                Setujui Neraca
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal: + Jenis Limbah */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={() => setAddModalOpen(false)} />
          <div className="relative bg-white border border-zinc-200 rounded-lg w-full max-w-md z-10 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900">Tambah Jenis &amp; Perlakuan Limbah B3</h3>
              <button type="button" onClick={() => setAddModalOpen(false)} className="p-1 text-zinc-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddLimbah} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Jenis Limbah B3</label>
                <input
                  type="text"
                  required
                  value={newItem.jenis}
                  onChange={(e) => setNewItem((p) => ({ ...p, jenis: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Sumber Limbah</label>
                <input
                  type="text"
                  required
                  value={newItem.sumber}
                  onChange={(e) => setNewItem((p) => ({ ...p, sumber: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Satuan</label>
                  <select
                    value={newItem.satuan}
                    onChange={(e) => setNewItem((p) => ({ ...p, satuan: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded"
                  >
                    <option value="TON">TON</option>
                    <option value="KG">KG (otomatis ke TON)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Saldo Awal</label>
                  <input
                    type="number"
                    step="0.001"
                    value={newItem.saldoAwal}
                    onChange={(e) => setNewItem((p) => ({ ...p, saldoAwal: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">Perlakuan</label>
                <select
                  value={newItem.perlakuan}
                  onChange={(e) => setNewItem((p) => ({ ...p, perlakuan: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded"
                >
                  {PERLAKUAN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pt-3 border-t border-zinc-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 text-xs border border-zinc-200 rounded cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F766E] text-white text-xs font-semibold rounded cursor-pointer"
                >
                  Tambahkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SilinkLayout>
  );
}
