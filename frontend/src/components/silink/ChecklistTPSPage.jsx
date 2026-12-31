import React, { useEffect, useState, useCallback } from 'react';
import { Download, ExternalLink, Calendar } from 'lucide-react';
import SilinkLayout from '../SilinkLayout';
import { getUnitsApi } from '../../lib/api/unitApi';
import { getTPSChecklistApi, saveTPSChecklistApi, verifyTPSChecklistApi, getReportAssignmentApi, updateReportAssignmentApi, getComplianceMatrixApi } from '../../lib/api/silinkApi';
import { canFillUnit, canVerifyUnit, getYearOptions, isUnitAssigned, sortUnitsHierarchically, unitOptionPrefix } from '../../lib/format';
import { useUnitCollapse } from '../../lib/useUnitCollapse';
import UnitLabel, { unitRowClass } from '../common/UnitLabel';
import { exportSheetsToExcel } from '../../lib/exportExcel';
import { useToast } from '../../lib/alert';
import UnitAssignmentButton from '../common/UnitAssignmentButton';

const SEMESTERS = [
  { num: 1, key: 'SMT I', name: 'Semester I (Januari - Juni)' },
  { num: 2, key: 'SMT II', name: 'Semester II (Juli - Desember)' },
];

const STATUS_BADGES = {
  DISETUJUI: ['Disetujui', 'bg-emerald-100 text-emerald-800'],
  MENUNGGU: ['Menunggu verifikasi', 'bg-amber-100 text-amber-800'],
  REVISI: ['Revisi', 'bg-rose-100 text-rose-800'],
};

export default function ChecklistTPSPage({ user, onLogout }) {
  const { showToast } = useToast();
  const [units, setUnits] = useState([]);
  const [unitId, setUnitId] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [semester, setSemester] = useState(new Date().getMonth() < 6 ? 1 : 2);
  const [unitStatuses, setUnitStatuses] = useState([]); // status upload semua unit
  const [checklist, setChecklist] = useState(null);
  const [items, setItems] = useState([]);
  const [photos, setPhotos] = useState({});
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

  const loadChecklist = useCallback(async () => {
    if (!unitId) return;
    try {
      const data = await getTPSChecklistApi(unitId, year, semester);
      setChecklist(data);
      setItems(data?.items || []);
      setPhotos({});
    } catch (err) {
      showToast(err.message || 'Gagal memuat checklist TPS LB3.', 'err');
    }
  }, [unitId, year, semester, showToast]);

  const loadUnitStatuses = useCallback(async () => {
    try {
      const rows = await getComplianceMatrixApi('checklist_tps', year);
      setUnitStatuses((rows || []).filter((r) => r.assigned));
    } catch (err) {
      showToast(err.message || 'Gagal memuat status upload unit.', 'err');
    }
  }, [year, showToast]);

  useEffect(() => {
    loadUnitStatuses();
  }, [loadUnitStatuses, targetUnits]);

  useEffect(() => {
    loadChecklist();
  }, [loadChecklist]);

  useEffect(() => {
    getReportAssignmentApi('checklist_tps')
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

  function updateItem(no, key, value) {
    setItems((prev) => prev.map((it) => (it.no === no ? { ...it, [key]: value } : it)));
  }

  async function handleSave(status) {
    if (!checklist) return;
    setSaving(true);
    try {
      const saved = await saveTPSChecklistApi({
        unitId,
        year,
        semester,
        sector: checklist.sector,
        location: checklist.location,
        assessorTeam: checklist.assessorTeam,
        assessmentDate: checklist.assessmentDate,
        status,
        items,
        photos,
      });
      setChecklist(saved);
      setItems(saved?.items || []);
      setPhotos({});
      loadUnitStatuses();
      showToast(
        status === 'MENUNGGU'
          ? 'Checklist TPS LB3 diajukan untuk verifikasi.'
          : 'Draft Checklist TPS LB3 disimpan.'
      );
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan checklist TPS LB3.', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function handleVerify(decision) {
    if (!checklist?.id) return;
    if (decision === 'REVISI' && !verifyNote.trim()) {
      showToast('Catatan revisi wajib diisi.', 'err');
      return;
    }
    if (decision === 'DISETUJUI' && items.some((it) => !it.answer)) {
      showToast('Nilai semua ketentuan (YA/TIDAK) sebelum menyetujui.', 'err');
      return;
    }
    setSaving(true);
    try {
      await verifyTPSChecklistApi(checklist.id, decision, verifyNote.trim(), items);
      setVerifyNote('');
      loadUnitStatuses();
      showToast(`Checklist ${decision === 'DISETUJUI' ? 'disetujui' : 'dikembalikan untuk revisi'}.`);
      loadChecklist();
    } catch (err) {
      showToast(err.message || 'Gagal memverifikasi checklist.', 'err');
    } finally {
      setSaving(false);
    }
  }

  function handleExportExcel() {
    const rows = items.map((it) => ({
      NO: it.no,
      KETENTUAN: it.ketentuan,
      YA: it.answer === 'YA' ? '√' : '',
      TIDAK: it.answer === 'TIDAK' ? '√' : '',
      ...(showFindings ? { KETERANGAN: it.keterangan || '' } : {}),
      'NOTE EVIDEN': it.noteEviden || '',
      'FOTO EVIDEN': it.photoUrl ? { text: it.photoName || 'Lihat foto', hyperlink: it.photoUrl } : '-',
    }));

    exportSheetsToExcel(`Checklist_TPS_LB3_${selectedUnit?.code || unitId}_${year}_SMT${semester}.xlsx`, [
      {
        name: 'Checklist TPS',
        title: 'CHECKLIST P.01.1 — BENTUK PENYIMPANAN LIMBAH B3 (BANGUNAN)',
        meta: [
          ['Unit', selectedUnit?.name || unitId],
          ['Periode', `${SEMESTERS[semester - 1].name} ${year}`],
          ['Sektor industri', checklist?.sector],
          ['Lokasi', checklist?.location],
          ['Tim penilai', checklist?.assessorTeam],
          ['Tanggal penilaian', checklist?.assessmentDate],
          ['Status', (checklist?.status || 'BELUM_DIISI').replace('_', ' ')],
          ['Hasil', `${yaCount} sesuai, ${tidakCount} tidak sesuai dari ${items.length} ketentuan`],
        ],
        rows,
        centerColumns: ['NO', 'YA', 'TIDAK'],
      },
    ]).catch((err) => showToast(err.message || 'Gagal membuat file Excel.', 'err'));
  }

  // Verifikasi oleh Master atau verifikator unit terkait dan unit di atasnya, saat checklist menunggu verifikasi
  const canAssess = canVerifyUnit(user, unitId, units) && checklist?.status === 'MENUNGGU';
  // Admin hanya mengunggah foto. Penilaian YA/TIDAK dan data checklist diisi Master/Verifikator
  const isAdmin = user?.role === 'staf';
  const canRate = !isAdmin && (canAssess || canEdit);

  // Catatan temuan diisi Master/Verifikator. Admin hanya melihatnya saat checklist perlu direvisi
  const showFindings = !isAdmin || ['REVISI', 'DRAFT'].includes(checklist?.status);

  // Urutkan status upload mengikuti hirarki unit
  const statusRows = sortUnitsHierarchically(unitStatuses.map((r) => r.unit)).map((unit) => ({
    ...unitStatuses.find((r) => r.unit.id === unit.id),
    unit,
  }));
  const unitCollapse = useUnitCollapse(statusRows.map((r) => r.unit), units);

  const yaCount = items.filter((i) => i.answer === 'YA').length;
  const tidakCount = items.filter((i) => i.answer === 'TIDAK').length;
  const photoCount = items.filter((i) => i.photoUrl || photos[i.no]).length;

  return (
    <SilinkLayout
      user={user}
      breadcrumb="SILINK / Laporan Checklist Gudang TPS LB3"
      title="Checklist Gudang TPS Limbah B3 (P.01.1)"
      onLogout={onLogout}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900">
              Checklist Gudang TPS LB3
            </h1>
            <p className="text-sm text-zinc-500 mt-1">
              Formulir inspeksi P.01.1 (26 butir) beserta unggah foto bukti lapangan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user?.role === 'master' && (
              <UnitAssignmentButton
                reportName="Laporan Checklist Gudang TPS LB3"
                units={units}
                targetUnits={targetUnits}
                onSave={async (next) => {
                  await updateReportAssignmentApi('checklist_tps', next);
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

        {/* Filter & KPI */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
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

          <select
            value={semester}
            onChange={(e) => setSemester(Number(e.target.value))}
            className="px-3 py-1.5 bg-white border border-zinc-200 rounded-md font-medium"
          >
            {SEMESTERS.map((m) => (
              <option key={m.num} value={m.num}>
                {m.name}
              </option>
            ))}
          </select>

          <span className="px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-700 font-mono text-[11px] font-semibold">
            • {checklist?.status || 'BELUM_DIISI'}
          </span>
        </div>

        {/* Status upload semua unit, klik untuk membuka checklist */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-x-auto">
          <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 text-sm font-bold text-zinc-900">
            Status Upload Checklist per Unit ({year})
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 font-mono text-[10px] uppercase text-zinc-500">
                <th className="px-4 py-2.5">UNIT</th>
                {SEMESTERS.map((s) => (
                  <th key={s.num} className="px-4 py-2.5">{s.name}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {statusRows.filter((r) => unitCollapse.isVisible(r.unit.id)).map((row) => (
                <tr key={row.unit.id} className={unitRowClass(row.unit.level)}>
                  <td className="px-4 py-2.5"><UnitLabel unit={row.unit} collapse={unitCollapse.propsFor(row.unit.id)} /></td>
                  {SEMESTERS.map((s) => {
                    const report = (row.reports || []).find((r) => r.periodKey === s.key);
                    const [label, color] = STATUS_BADGES[report?.status] || ['Belum diunggah', 'bg-zinc-100 text-zinc-600'];
                    const active = row.unit.id === unitId && s.num === semester;
                    return (
                      <td key={s.num} className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setUnitId(row.unit.id);
                            setSemester(s.num);
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${color} ${
                            active ? 'ring-2 ring-[#0F766E]' : 'hover:underline'
                          }`}
                        >
                          {label}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {unitId && !canEdit && !canAssess && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-900">
            {user?.unitId && !isUnitAssigned(targetUnits, user.unitId)
              ? 'Unit Anda tidak mendapat tugas untuk mengisi laporan ini.'
              : `Anda hanya dapat mengisi laporan unit Anda dan unit di bawahnya. Data ${selectedUnit?.name || 'unit lain'} hanya bisa dilihat.`}
          </div>
        )}

        {isAdmin && canEdit && (
          <div className="bg-sky-50 border border-sky-200 rounded-lg px-4 py-3 text-xs text-sky-900">
            Unggah foto eviden untuk setiap ketentuan, lalu ajukan checklist. Penilaian YA/TIDAK diisi oleh Verifikator atau Master.
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-zinc-200 rounded-lg p-4">
            <div className="text-xs text-zinc-500">Total Ketentuan</div>
            <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">{items.length}</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg p-4">
            <div className="text-xs text-zinc-500">Sesuai (YA)</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{yaCount}</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg p-4">
            <div className="text-xs text-zinc-500">Tidak Sesuai (TIDAK)</div>
            <div className="text-2xl font-bold text-crimson mt-1 tabular-nums">{tidakCount}</div>
          </div>
          <div className="bg-white border border-zinc-200 rounded-lg p-4">
            <div className="text-xs text-zinc-500">Eviden Foto Terpasang</div>
            <div className="text-2xl font-bold text-[#0F766E] mt-1 tabular-nums">
              {photoCount}/{items.length}
            </div>
          </div>
        </div>

        {/* Metadata Card (sesuai header Excel) */}
        {checklist && (
          <div className="bg-white border border-zinc-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Sektor Industri</label>
              <input
                type="text"
                value={checklist.sector || ''}
                onChange={(e) => setChecklist((p) => ({ ...p, sector: e.target.value }))}
                className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded disabled:text-zinc-500 disabled:cursor-not-allowed"
                disabled={isAdmin}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Lokasi Gudang TPS</label>
              <input
                type="text"
                value={checklist.location || ''}
                onChange={(e) => setChecklist((p) => ({ ...p, location: e.target.value }))}
                className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded disabled:text-zinc-500 disabled:cursor-not-allowed"
                disabled={isAdmin}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Tim Penilai</label>
              <input
                type="text"
                value={checklist.assessorTeam || ''}
                onChange={(e) => setChecklist((p) => ({ ...p, assessorTeam: e.target.value }))}
                placeholder="Nama tim / petugas K3L"
                className="w-full px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded disabled:text-zinc-500 disabled:cursor-not-allowed"
                disabled={isAdmin}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Tanggal Penilaian
              </label>
              <input
                type="date"
                value={checklist.assessmentDate || ''}
                onChange={(e) => setChecklist((p) => ({ ...p, assessmentDate: e.target.value }))}
                className="w-full px-3 py-1.5 font-mono bg-zinc-50 border border-zinc-200 rounded disabled:text-zinc-500 disabled:cursor-not-allowed"
                disabled={isAdmin}
              />
            </div>
          </div>
        )}

        {/* 26-Item Checklist Table */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 font-bold text-xs uppercase tracking-wider text-zinc-700">
            BANGUNAN DAN PENYIMPANAN (26 KETENTUAN)
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 font-mono text-[10px] uppercase text-zinc-500">
                  <th className="px-3 py-2.5 w-10">NO</th>
                  <th className="px-3 py-2.5 min-w-[260px]">KETENTUAN</th>
                  <th className="px-3 py-2.5 text-center w-28">PENILAIAN</th>
                  <th className="px-3 py-2.5 min-w-[180px]">{isAdmin ? (checklist?.status === 'REVISI' ? 'CATATAN TEMUAN & NOTE EVIDEN' : 'NOTE EVIDEN') : 'KETERANGAN & NOTE EVIDEN'}</th>
                  <th className="px-3 py-2.5 min-w-[210px]">FOTO EVIDEN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {items.map((it) => (
                  <tr key={it.no} className="hover:bg-zinc-50/60 align-top">
                    <td className="px-3 py-3 font-mono font-bold text-zinc-700">{it.no}</td>
                    <td className="px-3 py-3 text-zinc-900 leading-relaxed">{it.ketentuan}</td>
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      <div className="inline-flex border border-zinc-200 rounded overflow-hidden">
                        <button
                          type="button"
                          disabled={!canRate}
                          onClick={() => updateItem(it.no, 'answer', 'YA')}
                          className={`disabled:cursor-not-allowed px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            it.answer === 'YA'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white text-zinc-500 hover:bg-zinc-50'
                          }`}
                        >
                          YA
                        </button>
                        <button
                          type="button"
                          disabled={!canRate}
                          onClick={() => updateItem(it.no, 'answer', 'TIDAK')}
                          className={`disabled:cursor-not-allowed px-2.5 py-1 text-[11px] font-bold border-l border-zinc-200 cursor-pointer ${
                            it.answer === 'TIDAK'
                              ? 'bg-crimson text-white'
                              : 'bg-white text-zinc-500 hover:bg-zinc-50'
                          }`}
                        >
                          TIDAK
                        </button>
                      </div>
                      {!it.answer && <div className="mt-1 text-[10px] text-zinc-400">Belum dinilai</div>}
                    </td>
                    <td className="px-3 py-2.5 space-y-1">
                      {!isAdmin ? (
                        <input
                          type="text"
                          disabled={!canEdit && !canAssess}
                          value={it.keterangan || ''}
                          onChange={(e) => updateItem(it.no, 'keterangan', e.target.value)}
                          placeholder="Catatan temuan..."
                          className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded"
                        />
                      ) : (
                        showFindings &&
                        it.keterangan && (
                          <div className="px-2.5 py-1.5 bg-rose-50 border border-rose-200 rounded text-rose-900 break-words">
                            <span className="font-semibold">Catatan temuan:</span> {it.keterangan}
                          </div>
                        )
                      )}
                      <div className="text-[10px] text-zinc-400 italic">Eviden: {it.noteEviden}</div>
                    </td>
                    <td className="px-3 py-2.5 space-y-1.5">
                      {canEdit && (<input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setPhotos((p) => ({ ...p, [it.no]: file }));
                        }}
                        className="w-full text-[11px] font-mono"
                      />)}
                      {photos[it.no] && (
                        <div className="text-[10px] font-mono text-[#0F766E]">
                          Baru: {photos[it.no].name}
                        </div>
                      )}
                      {it.photoUrl && (
                        <a
                          href={it.photoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] underline"
                        >
                          <span>Lihat Eviden ({it.photoName || 'Foto'})</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3.5 border-t border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-zinc-500">
              {checklist?.verifierNote && (
                <span>
                  Catatan verifikator: <strong className="text-zinc-800">{checklist.verifierNote}</strong>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving || !canEdit}
                onClick={() => handleSave('DRAFT')}
                className="disabled:opacity-50 disabled:pointer-events-none px-4 py-2 border border-zinc-300 bg-white hover:bg-zinc-50 rounded-md text-xs font-semibold cursor-pointer"
              >
                Simpan Draft
              </button>
              <button
                type="button"
                disabled={saving || !canEdit}
                onClick={() => handleSave('MENUNGGU')}
                className="disabled:opacity-50 disabled:pointer-events-none px-4 py-2 bg-[#0F766E] hover:bg-[#0D2B27] text-white rounded-md text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Mengunggah & Menyimpan...' : 'Ajukan Checklist'}
              </button>
            </div>
          </div>

          {canAssess && (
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
                Setujui Checklist
              </button>
            </div>
          )}
        </div>
      </div>
    </SilinkLayout>
  );
}
