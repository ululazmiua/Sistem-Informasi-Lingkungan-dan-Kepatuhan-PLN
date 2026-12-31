import React, { useEffect, useState, useCallback } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import SilinkLayout from '../SilinkLayout';
import StatusStamp from '../common/StatusStamp';
import TaskBuilderModal from '../common/TaskBuilderModal';
import ReportFormModal from '../common/ReportFormModal';
import InspectDrawer from '../common/InspectDrawer';
import { getTasksApi, deleteTaskApi, updateTaskUnitsApi } from '../../lib/api/taskApi';
import { getUnitsApi } from '../../lib/api/unitApi';
import { getSubmissionsApi } from '../../lib/api/submissionApi';
import { canFillUnit, formatTaskDeadline, getFieldTypeLabel, getYearOptions, isTaskDeadlinePassed, isUnitAssigned, isUnitWithin, sortUnitsHierarchically, unitOptionPrefix } from '../../lib/format';
import UnitLabel from '../common/UnitLabel';
import { exportRowsToExcel } from '../../lib/exportExcel';
import { useToast } from '../../lib/alert';
import UnitAssignmentButton from '../common/UnitAssignmentButton';

export default function OtherCompliancePage({ user, onLogout }) {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [units, setUnits] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [year, setYear] = useState(new Date().getFullYear());
  const [builderOpen, setBuilderOpen] = useState(false);
  const [formState, setFormState] = useState(null);
  const [inspectSub, setInspectSub] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [tasksData, unitsData, subsData] = await Promise.all([
        getTasksApi(),
        getUnitsApi(),
        getSubmissionsApi(),
      ]);
      setTasks(tasksData || []);
      setUnits(sortUnitsHierarchically(unitsData || []));
      setSubmissions(subsData || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat laporan kepatuhan lainnya.', 'err');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleDeleteTask(id) {
    try {
      await deleteTaskApi(id);
      showToast('Jenis laporan dihapus.', 'warn');
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menghapus jenis laporan.', 'err');
    }
  }

  // Memilih unit atasan ikut menampilkan laporan semua unit di bawahnya
  const yearSubmissions = submissions.filter(
    (s) =>
      String(s.submittedAt || '').startsWith(String(year)) &&
      (unitFilter === 'ALL' || isUnitWithin(s.unitId, unitFilter, units))
  );

  function handleExportExcel() {
    const formatValue = (value) => {
      if (value === null || value === undefined || value === '') return '-';
      if (Array.isArray(value)) return value.map(formatValue).join(', ');
      if (typeof value === 'object') return value.name || value.fileName || JSON.stringify(value);
      return String(value);
    };
    const rows = yearSubmissions.map((s) => {
      const fields = tasks.find((t) => t.id === s.taskId)?.fields || [];
      return {
        ID: s.id,
        Versi: s.version,
        Unit: s.unitName,
        'Kode Unit': s.unitCode,
        'Jenis Laporan': s.taskTitle,
        Periode: s.taskPeriod,
        Pengirim: s.submitterName,
        'Waktu Kirim': s.submittedAt,
        Status: s.status,
        'Catatan Verifikator': s.verifierNote || '-',
        'Data Isian':
          Object.entries(s.values || {})
            .map(([key, value]) => `${fields.find((f) => f.id === key)?.label || key}: ${formatValue(value)}`)
            .join('\n') || '-',
      };
    });
    exportRowsToExcel(`SILINK_Laporan_Kepatuhan_Lainnya_${year}.xlsx`, 'Laporan Lainnya', rows, {
      title: 'Laporan Kepatuhan Lainnya',
      meta: [
        ['Tahun upload', year],
        ['Unit', unitFilter === 'ALL' ? 'Semua unit' : units.find((u) => u.id === unitFilter)?.name || unitFilter],
        ['Jumlah laporan', yearSubmissions.length],
      ],
      statusColumns: ['Status'],
      centerColumns: ['Versi', 'Kode Unit', 'Periode', 'Waktu Kirim'],
    }).catch((err) => showToast(err.message || 'Gagal membuat file Excel.', 'err'));
  }

  // Unit yang ditugaskan dan boleh diisi oleh akun ini
  function getFillableUnits(task) {
    return units.filter((u) => isUnitAssigned(task.targetUnits, u.id) && canFillUnit(user, u.id, units));
  }

  const activeTask = inspectSub ? tasks.find((t) => t.id === inspectSub.taskId) : null;

  return (
    <SilinkLayout
      user={user}
      breadcrumb="SILINK / Laporan Kepatuhan Lainnya"
      title="Laporan Kepatuhan Lainnya"
      onLogout={onLogout}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900">Laporan Kepatuhan Lainnya</h1>
            <p className="text-sm text-zinc-500 mt-1">
              Dokumen Kedaruratan, Surat Pernyataan Tidak Ada Ceceran Limbah B3, dan laporan tambahan lainnya.
              {user?.role === 'master' ? ' Sebagai Master, Anda dapat menambah atau menghapus daftar laporan di sini.' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-zinc-200 hover:border-[#0F766E] text-zinc-700 rounded-md text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
            {user?.role === 'master' && (
              <button
                type="button"
                onClick={() => setBuilderOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] hover:bg-[#0D2B27] text-white rounded-md text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Tugas Laporan</span>
              </button>
            )}
          </div>
        </div>

        {/* Custom Report Templates */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tasks.map((t) => {
            const expired = isTaskDeadlinePassed(t);
            const notAssigned = getFillableUnits(t).length === 0;
            const targetNames = units.filter((u) => isUnitAssigned(t.targetUnits, u.id)).map((u) => u.name);
            return (
              <div key={t.id} className="bg-white border border-zinc-200 rounded-lg p-4 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 bg-[#0D2B27] text-white rounded">
                        {t.id}
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 bg-zinc-100 text-zinc-700 rounded uppercase">
                        {t.period}
                      </span>
                    </div>
                    {user?.role === 'master' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(t.id)}
                        className="p-1 text-zinc-400 hover:text-crimson cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-zinc-900">{t.title}</h3>
                  <p className="text-xs text-zinc-500">{t.description}</p>
                  <p className="text-[11px] text-zinc-600">
                    <span className="font-semibold">Unit wajib lapor:</span>{' '}
                    {(t.targetUnits || []).includes('ALL') ? 'Semua unit' : targetNames.join(', ') || '-'}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(t.fields || []).map((f) => (
                      <span
                        key={f.id}
                        className="font-mono text-[10px] px-2 py-0.5 bg-zinc-50 border border-zinc-200 rounded text-zinc-700"
                      >
                        {f.label} ({getFieldTypeLabel(f.type)})
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2">
                  <span className={`font-mono text-[11px] font-semibold ${expired ? 'text-zinc-400 line-through' : 'text-crimson'}`}>
                    Tenggat: {formatTaskDeadline(t)}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                  {user?.role === 'master' && (
                    <UnitAssignmentButton
                      reportName={t.title}
                      units={units}
                      targetUnits={t.targetUnits}
                      onSave={async (next) => {
                        await updateTaskUnitsApi(t.id, next);
                        loadData();
                      }}
                    />
                  )}
                  {notAssigned ? (
                    <span className="px-3.5 py-1.5 bg-zinc-100 text-zinc-500 border border-zinc-200 rounded text-xs font-semibold">
                      Bukan tugas unit Anda
                    </span>
                  ) : expired ? (
                    <button
                      type="button"
                      disabled
                      className="px-3.5 py-1.5 bg-zinc-100 text-zinc-400 border border-zinc-200 rounded text-xs font-semibold cursor-not-allowed"
                    >
                      Tenggat Lewat
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFormState({ task: t, sub: null })}
                      className="px-3.5 py-1.5 bg-[#0F766E] hover:bg-[#0D2B27] text-white rounded text-xs font-semibold cursor-pointer"
                    >
                      Unggah / Input Laporan
                    </button>
                  )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Submissions History across All Units */}
        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-zinc-900">
              Daftar Laporan Terunggah ({yearSubmissions.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded"
            >
              {getYearOptions().map((y) => (
                <option key={y} value={y}>
                  Tahun upload {y}
                </option>
              ))}
            </select>
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded"
            >
              <option value="ALL">Semua Unit</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {unitOptionPrefix(u.depth)}
                  {u.name}
                </option>
              ))}
            </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 font-mono text-[10px] uppercase text-zinc-500">
                  <th className="px-4 py-2.5">ID</th>
                  <th className="px-4 py-2.5">Unit</th>
                  <th className="px-4 py-2.5">Jenis Laporan</th>
                  <th className="px-4 py-2.5">Pengirim</th>
                  <th className="px-4 py-2.5">Waktu</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {yearSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center font-mono text-xs text-zinc-500">
                      Belum ada laporan yang diunggah.
                    </td>
                  </tr>
                ) : (
                  yearSubmissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-zinc-50/60">
                      <td className="px-4 py-2.5 font-mono font-bold">
                        {sub.id} <span className="text-zinc-400 font-normal">{sub.version}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <UnitLabel
                          unit={{
                            name: sub.unitName,
                            code: sub.unitCode,
                            level: units.find((u) => u.id === sub.unitId)?.level,
                          }}
                        />
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-zinc-900">{sub.taskTitle}</td>
                      <td className="px-4 py-2.5 text-zinc-600">{sub.submitterName}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-500">{sub.submittedAt}</td>
                      <td className="px-4 py-2.5">
                        <StatusStamp status={sub.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1.5">
                        {sub.status === 'REVISI' && sub.submitterId === user?.id && (
                          <button
                            type="button"
                            onClick={() => {
                              const t = tasks.find((x) => x.id === sub.taskId);
                              if (t) setFormState({ task: t, sub });
                            }}
                            className="px-2.5 py-1 bg-rose-50 text-crimson border border-crimson rounded text-[11px] font-semibold cursor-pointer"
                          >
                            Perbaiki
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectSub(sub)}
                          className="px-2.5 py-1 border border-zinc-200 hover:border-[#0F766E] rounded text-[11px] font-semibold cursor-pointer"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <TaskBuilderModal
        open={builderOpen}
        units={units}
        onClose={() => setBuilderOpen(false)}
        onCreated={loadData}
      />

      <ReportFormModal
        task={formState?.task}
        existingSubmission={formState?.sub}
        units={formState ? getFillableUnits(formState.task) : []}
        currentUser={user}
        onClose={() => setFormState(null)}
        onSubmitted={loadData}
      />

      <InspectDrawer
        submission={inspectSub}
        task={activeTask}
        currentUser={user}
        units={units}
        onClose={() => setInspectSub(null)}
        onVerified={loadData}
      />
    </SilinkLayout>
  );
}
