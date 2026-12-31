import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import VerifikatorLayout from '../VerifikatorLayout';
import AnalyticsCharts from '../common/AnalyticsCharts';
import StatusStamp from '../common/StatusStamp';
import InspectDrawer from '../common/InspectDrawer';
import ReportFormModal from '../common/ReportFormModal';
import { getDashboardSummaryApi } from '../../lib/api/dashboardApi';
import { getTasksApi } from '../../lib/api/taskApi';
import { getSubmissionsApi } from '../../lib/api/submissionApi';
import { useToast } from '../../lib/alert';

export default function VerifikatorDashboard({ user, onLogout }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [summary, setSummary] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [inspectSub, setInspectSub] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const [sumData, tasksData, subsData] = await Promise.all([
        getDashboardSummaryApi(),
        getTasksApi(),
        getSubmissionsApi(),
      ]);
      setSummary(sumData);
      setTasks(tasksData || []);
      setSubmissions(subsData || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat dashboard unit.', 'err');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const activeTask = inspectSub ? tasks.find((t) => t.id === inspectSub.taskId) : null;

  return (
    <VerifikatorLayout
      user={user}
      breadcrumb={`${(user?.unitName || 'UNIT').toUpperCase()} / DASHBOARD`}
      title={`Dashboard ${user?.unitName || 'Unit'}`}
      pendingCount={summary?.pendingCount ?? 0}
      onLogout={onLogout}
    >
      <div className="space-y-5">
        <div className="bg-card border border-borderDark p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">
              {user?.unitCode} // VERIFIKATOR UNIT
            </div>
            <h2 className="text-base font-bold text-ink">
              {user?.unitName || 'Unit'} — Ringkasan Operasional
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/verifikator/queue')}
              className="px-3.5 py-2 bg-ink hover:bg-zinc-800 text-white font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Antrean Verifikasi ({summary?.pendingCount ?? 0})
            </button>
            <button
              type="button"
              onClick={() => navigate('/verifikator/tasks')}
              className="px-3.5 py-2 border border-borderDark bg-paper hover:bg-ink hover:text-white font-mono text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
            >
              + Input Laporan
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 bg-card border border-borderDark divide-y lg:divide-y-0 lg:divide-x divide-borderDark">
          <div className="p-4">
            <div className="font-mono text-[10px] uppercase text-secondary">Tugas Unit Aktif</div>
            <div className="mt-2 font-mono text-3xl font-bold text-ink tabular-nums">
              {summary?.totalTasks ?? 0}
            </div>
          </div>
          <div className="p-4">
            <div className="font-mono text-[10px] uppercase text-[#166534]">Disetujui</div>
            <div className="mt-2 font-mono text-3xl font-bold text-[#166534] tabular-nums">
              {summary?.approvedCount ?? 0}
            </div>
          </div>
          <div className="p-4">
            <div className="font-mono text-[10px] uppercase text-[#92400E]">Menunggu Verif</div>
            <div className="mt-2 font-mono text-3xl font-bold text-[#92400E] tabular-nums">
              {summary?.pendingCount ?? 0}
            </div>
          </div>
          <div className="p-4">
            <div className="font-mono text-[10px] uppercase text-[#991B1B]">Perlu Revisi</div>
            <div className="mt-2 font-mono text-3xl font-bold text-[#991B1B] tabular-nums">
              {summary?.revisionCount ?? 0}
            </div>
          </div>
        </div>

        <AnalyticsCharts currentUser={user} refreshKey={refreshKey} />

        <div className="bg-card border border-borderDark">
          <div className="px-4 py-3 border-b border-line bg-paper flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">Laporan Terbaru — {user?.unitName}</h3>
            <button
              type="button"
              onClick={() => navigate('/verifikator/history')}
              className="font-mono text-[11px] underline cursor-pointer"
            >
              Lihat Semua
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-paper/60 font-mono text-[10px] uppercase text-secondary">
                  <th className="px-4 py-2.5">ID</th>
                  <th className="px-4 py-2.5">Tugas Laporan</th>
                  <th className="px-4 py-2.5">Pengirim</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {submissions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center font-mono text-xs text-secondary">
                      Belum ada laporan di unit ini.
                    </td>
                  </tr>
                ) : (
                  submissions.slice(0, 5).map((sub) => (
                    <tr key={sub.id} className="hover:bg-paper/60">
                      <td className="px-4 py-2.5 font-mono text-[11px] font-bold whitespace-nowrap">
                        {sub.id} {sub.version}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-ink">{sub.taskTitle}</td>
                      <td className="px-4 py-2.5 text-secondary whitespace-nowrap">{sub.submitterName}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusStamp status={sub.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {sub.status === 'REVISI' && sub.submitterId === user?.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              const t = tasks.find((x) => x.id === sub.taskId);
                              if (t) setEditTarget({ task: t, sub });
                            }}
                            className="px-2.5 py-1 bg-[#FEE2E2] text-[#991B1B] border border-crimson hover:bg-crimson hover:text-white font-mono text-[10px] font-semibold uppercase cursor-pointer"
                          >
                            Perbaiki
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setInspectSub(sub)}
                            className={`px-2.5 py-1 border border-borderDark font-mono text-[10px] font-semibold uppercase cursor-pointer ${
                              sub.status === 'MENUNGGU'
                                ? 'bg-ink text-white'
                                : 'bg-card text-ink hover:bg-paper'
                            }`}
                          >
                            {sub.status === 'MENUNGGU' ? 'Tinjau' : 'Detail'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <InspectDrawer
        submission={inspectSub}
        task={activeTask}
        currentUser={user}
        onClose={() => setInspectSub(null)}
        onVerified={() => setRefreshKey((k) => k + 1)}
      />

      <ReportFormModal
        task={editTarget?.task}
        existingSubmission={editTarget?.sub}
        currentUser={user}
        onClose={() => setEditTarget(null)}
        onSubmitted={() => setRefreshKey((k) => k + 1)}
      />
    </VerifikatorLayout>
  );
}
