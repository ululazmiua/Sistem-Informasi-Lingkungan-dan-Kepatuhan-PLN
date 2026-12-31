import React, { useEffect, useState, useCallback } from 'react';
import { ShieldAlert } from 'lucide-react';
import VerifikatorLayout from '../VerifikatorLayout';
import InspectDrawer from '../common/InspectDrawer';
import { getSubmissionsApi } from '../../lib/api/submissionApi';
import { getTasksApi } from '../../lib/api/taskApi';
import { useToast } from '../../lib/alert';

export default function VerifikatorQueue({ user, onLogout }) {
  const { showToast } = useToast();
  const [queue, setQueue] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [inspectSub, setInspectSub] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [subsData, tasksData] = await Promise.all([
        getSubmissionsApi({ status: 'MENUNGGU' }),
        getTasksApi(),
      ]);
      setQueue(subsData || []);
      setTasks(tasksData || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat antrean verifikasi.', 'err');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeTask = inspectSub ? tasks.find((t) => t.id === inspectSub.taskId) : null;

  return (
    <VerifikatorLayout
      user={user}
      breadcrumb={`${(user?.unitName || 'UNIT').toUpperCase()} / VERIFIKASI`}
      title={`Antrean Verifikasi — ${user?.unitName || 'Unit'}`}
      pendingCount={queue.length}
      onLogout={onLogout}
    >
      <div className="space-y-4">
        <div className="bg-[#FEF3C7] border border-[#D97706] p-3.5 flex items-start gap-3 text-xs text-[#92400E]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold uppercase font-mono">
              Cakupan Verifikasi: {user?.unitName} ({user?.unitCode})
            </strong>{' '}
            — Laporan dari unit lain tidak dapat diakses atau diverifikasi dari akun ini.
          </div>
        </div>

        <div className="bg-card border border-borderDark overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-borderDark bg-paper font-mono text-[10px] uppercase text-secondary">
                <th className="px-4 py-3">ID &amp; Versi</th>
                <th className="px-4 py-3">Tugas Laporan</th>
                <th className="px-4 py-3">Pengirim</th>
                <th className="px-4 py-3">Waktu Kirim</th>
                <th className="px-4 py-3">Deadline</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <div className="font-mono text-xs font-bold text-ink">
                      ANTREAN VERIFIKASI {(user?.unitName || '').toUpperCase()} KOSONG
                    </div>
                    <div className="text-xs text-secondary mt-1">
                      Semua laporan pada unit Anda telah selesai diperiksa.
                    </div>
                  </td>
                </tr>
              ) : (
                queue.map((sub) => {
                  const t = tasks.find((x) => x.id === sub.taskId);
                  return (
                    <tr key={sub.id} className="hover:bg-paper/60">
                      <td className="px-4 py-3 font-mono font-bold whitespace-nowrap">
                        {sub.id} <span className="text-secondary font-normal">{sub.version}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-ink">{sub.taskTitle}</div>
                        <div className="font-mono text-[10px] text-secondary">
                          {t ? t.fields.length : 0} kolom isian
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-medium text-ink">{sub.submitterName}</div>
                        <div className="font-mono text-[10px] text-secondary uppercase">
                          {sub.submitterRole}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-secondary whitespace-nowrap">
                        {sub.submittedAt}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#991B1B] font-semibold whitespace-nowrap">
                        {sub.taskDeadline}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setInspectSub(sub)}
                          className="px-3 py-1.5 bg-ink hover:bg-zinc-800 text-white font-mono text-[10px] font-semibold uppercase tracking-wider cursor-pointer"
                        >
                          Tinjau Laporan
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <InspectDrawer
        submission={inspectSub}
        task={activeTask}
        currentUser={user}
        onClose={() => setInspectSub(null)}
        onVerified={loadData}
      />
    </VerifikatorLayout>
  );
}
