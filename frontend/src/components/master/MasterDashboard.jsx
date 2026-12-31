import React, { useEffect, useState, useCallback } from 'react';
import MasterLayout from '../MasterLayout';
import AnalyticsCharts from '../common/AnalyticsCharts';
import StatusStamp from '../common/StatusStamp';
import InspectDrawer from '../common/InspectDrawer';
import TaskBuilderModal from '../common/TaskBuilderModal';
import { getDashboardSummaryApi } from '../../lib/api/dashboardApi';
import { getUnitsApi } from '../../lib/api/unitApi';
import { getTasksApi } from '../../lib/api/taskApi';
import { getSubmissionsApi } from '../../lib/api/submissionApi';
import { useToast } from '../../lib/alert';

export default function MasterDashboard({ user, onLogout }) {
  const { showToast } = useToast();
  const [summary, setSummary] = useState(null);
  const [units, setUnits] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [inspectSub, setInspectSub] = useState(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const [sumData, unitsData, tasksData, subsData] = await Promise.all([
        getDashboardSummaryApi(),
        getUnitsApi(),
        getTasksApi(),
        getSubmissionsApi(unitFilter === 'ALL' ? {} : { unitId: unitFilter }),
      ]);
      setSummary(sumData);
      setUnits(unitsData || []);
      setTasks(tasksData || []);
      setSubmissions(subsData || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat data dashboard.', 'err');
    }
  }, [unitFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const activeTask = inspectSub ? tasks.find((t) => t.id === inspectSub.taskId) : null;

  return (
    <MasterLayout
      user={user}
      breadcrumb="MASTER PUSAT / DASHBOARD"
      title="Dashboard Kemajuan Seluruh Unit"
      onLogout={onLogout}
    >
      <div className="space-y-5">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 bg-card border border-borderDark divide-y lg:divide-y-0 lg:divide-x divide-borderDark">
          <div className="p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-secondary">Total Unit</div>
            <div className="mt-2 font-mono text-3xl font-bold text-ink tabular-nums">
              {summary?.totalUnits ?? 0}
            </div>
          </div>
          <div className="p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-secondary">Tugas Aktif</div>
            <div className="mt-2 font-mono text-3xl font-bold text-ink tabular-nums">
              {summary?.totalTasks ?? 0}
            </div>
          </div>
          <div className="p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#166534]">Disetujui</div>
            <div className="mt-2 font-mono text-3xl font-bold text-[#166534] tabular-nums">
              {summary?.approvedCount ?? 0}
            </div>
          </div>
          <div className="p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#92400E]">Menunggu Verif</div>
            <div className="mt-2 font-mono text-3xl font-bold text-[#92400E] tabular-nums">
              {summary?.pendingCount ?? 0}
            </div>
          </div>
          <div className="p-4 col-span-2 lg:col-span-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#991B1B]">Perlu Revisi</div>
            <div className="mt-2 font-mono text-3xl font-bold text-[#991B1B] tabular-nums">
              {summary?.revisionCount ?? 0}
            </div>
          </div>
        </div>

        {/* Analytics Charts */}
        <AnalyticsCharts currentUser={user} units={units} refreshKey={refreshKey} />

        {/* Unit Progress Cards */}
        <div className="bg-card border border-borderDark">
          <div className="px-4 py-3 border-b border-borderDark bg-paper flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">
                MONITORING WILAYAH
              </div>
              <h2 className="text-sm font-bold text-ink">Kemajuan Pelaporan per Unit</h2>
            </div>
            <button
              type="button"
              onClick={() => setBuilderOpen(true)}
              className="px-3 py-1.5 bg-ink hover:bg-zinc-800 text-white font-mono text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
            >
              + Buat Tugas Laporan
            </button>
          </div>

          {!summary?.unitProgress?.length ? (
            <div className="p-8 text-center font-mono text-xs text-secondary">
              Belum ada unit kerja. Tambahkan unit melalui menu Kelola Unit.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-borderDark">
              {summary.unitProgress.map((p) => (
                <div key={p.unitId} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-ink text-white">
                        {p.unitCode}
                      </span>
                      <h3 className="text-sm font-bold text-ink mt-1.5">{p.unitName}</h3>
                      <div className="text-[11px] text-secondary">
                        {p.location} • {p.memberCount} personel
                      </div>
                    </div>
                    <div className="font-mono text-xl font-bold text-ink tabular-nums">{p.pct}%</div>
                  </div>

                  <div className="w-full h-2 bg-paper border border-borderDark overflow-hidden">
                    <div className="h-full bg-[#16A34A]" style={{ width: `${p.pct}%` }} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[10px]">
                    <div className="p-2 bg-[#DCFCE7] text-[#166534] border border-[#16A34A]/40">
                      <div>SETUJU</div>
                      <div className="text-sm font-bold tabular-nums">{p.approved}</div>
                    </div>
                    <div className="p-2 bg-[#FEF3C7] text-[#92400E] border border-[#D97706]/40">
                      <div>TUNGGU</div>
                      <div className="text-sm font-bold tabular-nums">{p.pending}</div>
                    </div>
                    <div className="p-2 bg-[#FEE2E2] text-[#991B1B] border border-crimson/40">
                      <div>REVISI</div>
                      <div className="text-sm font-bold tabular-nums">{p.revision}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* All Submissions Table */}
        <div className="bg-card border border-borderDark">
          <div className="px-4 py-3 border-b border-line bg-paper flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">
              Seluruh Laporan Masuk ({submissions.length})
            </h3>
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-card border border-borderDark text-ink focus:outline-none"
            >
              <option value="ALL">Filter Unit: Semua Unit</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} — {u.name}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-paper/60 font-mono text-[10px] uppercase text-secondary">
                  <th className="px-4 py-2.5">ID &amp; Versi</th>
                  <th className="px-4 py-2.5">Unit</th>
                  <th className="px-4 py-2.5">Tugas Laporan</th>
                  <th className="px-4 py-2.5">Pengirim</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {submissions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center font-mono text-xs text-secondary">
                      Belum ada laporan pada filter unit ini.
                    </td>
                  </tr>
                ) : (
                  submissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-paper/60">
                      <td className="px-4 py-2.5 font-mono text-[11px] font-bold whitespace-nowrap">
                        {sub.id} <span className="text-secondary font-normal">{sub.version}</span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 border border-borderDark bg-paper">
                          {sub.unitCode}
                        </span>
                        <span className="ml-1 text-ink">{sub.unitName}</span>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-ink">{sub.taskTitle}</td>
                      <td className="px-4 py-2.5 text-secondary whitespace-nowrap">{sub.submitterName}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusStamp status={sub.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setInspectSub(sub)}
                          className="px-2.5 py-1 border border-borderDark bg-card hover:bg-ink hover:text-white font-mono text-[10px] font-semibold uppercase transition-colors cursor-pointer"
                        >
                          Lihat Detail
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
        onCreated={() => setRefreshKey((k) => k + 1)}
      />

      <InspectDrawer
        submission={inspectSub}
        task={activeTask}
        currentUser={user}
        onClose={() => setInspectSub(null)}
        onVerified={() => setRefreshKey((k) => k + 1)}
      />
    </MasterLayout>
  );
}
