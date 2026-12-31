import React, { useEffect, useState, useCallback } from 'react';
import VerifikatorLayout from '../VerifikatorLayout';
import StatusStamp from '../common/StatusStamp';
import InspectDrawer from '../common/InspectDrawer';
import ReportFormModal from '../common/ReportFormModal';
import { getSubmissionsApi } from '../../lib/api/submissionApi';
import { getTasksApi } from '../../lib/api/taskApi';
import { useToast } from '../../lib/alert';

export default function VerifikatorHistory({ user, onLogout }) {
  const { showToast } = useToast();
  const [list, setList] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [inspectSub, setInspectSub] = useState(null);
  const [editTarget, setEditTarget] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [subsData, tasksData] = await Promise.all([getSubmissionsApi(), getTasksApi()]);
      setList(subsData || []);
      setTasks(tasksData || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat riwayat unit.', 'err');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pendingCount = list.filter((s) => s.status === 'MENUNGGU').length;
  const activeTask = inspectSub ? tasks.find((t) => t.id === inspectSub.taskId) : null;

  return (
    <VerifikatorLayout
      user={user}
      breadcrumb={`${(user?.unitName || 'UNIT').toUpperCase()} / RIWAYAT`}
      title={`Riwayat Laporan — ${user?.unitName || 'Unit'}`}
      pendingCount={pendingCount}
      onLogout={onLogout}
    >
      <div className="bg-card border border-borderDark overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-borderDark bg-paper font-mono text-[10px] uppercase text-secondary">
              <th className="px-4 py-3">ID &amp; Versi</th>
              <th className="px-4 py-3">Tugas Laporan</th>
              <th className="px-4 py-3">Pengirim</th>
              <th className="px-4 py-3">Waktu Kirim</th>
              <th className="px-4 py-3">Status &amp; Catatan</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center font-mono text-xs text-secondary">
                  Belum ada riwayat laporan di unit ini.
                </td>
              </tr>
            ) : (
              list.map((sub) => (
                <tr key={sub.id} className="hover:bg-paper/60">
                  <td className="px-4 py-3 font-mono font-bold whitespace-nowrap">
                    {sub.id} <span className="text-secondary font-normal">{sub.version}</span>
                  </td>
                  <td className="px-4 py-3 font-bold text-ink">{sub.taskTitle}</td>
                  <td className="px-4 py-3 text-secondary whitespace-nowrap">{sub.submitterName}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-secondary whitespace-nowrap">
                    {sub.submittedAt}
                  </td>
                  <td className="px-4 py-3">
                    <StatusStamp status={sub.status} />
                    {sub.status === 'REVISI' && (
                      <div className="mt-1.5 p-2 bg-[#FEE2E2] border border-crimson text-[11px] text-[#991B1B] max-w-xs">
                        {sub.verifierNote}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    {sub.status === 'REVISI' && sub.submitterId === user?.id && (
                      <button
                        type="button"
                        onClick={() => {
                          const t = tasks.find((x) => x.id === sub.taskId);
                          if (t) setEditTarget({ task: t, sub });
                        }}
                        className="px-2.5 py-1 bg-[#FEE2E2] hover:bg-crimson hover:text-white text-[#991B1B] border border-crimson font-mono text-[10px] font-bold uppercase transition-colors cursor-pointer"
                      >
                        Perbaiki &amp; Kirim Ulang
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setInspectSub(sub)}
                      className="px-2.5 py-1 border border-borderDark bg-card hover:bg-ink hover:text-white font-mono text-[10px] font-semibold uppercase transition-colors cursor-pointer"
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

      <InspectDrawer
        submission={inspectSub}
        task={activeTask}
        currentUser={user}
        onClose={() => setInspectSub(null)}
        onVerified={loadData}
      />

      <ReportFormModal
        task={editTarget?.task}
        existingSubmission={editTarget?.sub}
        currentUser={user}
        onClose={() => setEditTarget(null)}
        onSubmitted={loadData}
      />
    </VerifikatorLayout>
  );
}
