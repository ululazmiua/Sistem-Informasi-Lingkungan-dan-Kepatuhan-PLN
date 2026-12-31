import React, { useEffect, useState, useCallback } from 'react';
import VerifikatorLayout from '../VerifikatorLayout';
import StatusStamp from '../common/StatusStamp';
import InspectDrawer from '../common/InspectDrawer';
import ReportFormModal from '../common/ReportFormModal';
import { getTasksApi } from '../../lib/api/taskApi';
import { getSubmissionsApi } from '../../lib/api/submissionApi';
import { isTaskDeadlinePassed, formatTaskDeadline, isSubmittedInCurrentPeriod, getPeriodLabel } from '../../lib/format';
import { useToast } from '../../lib/alert';

export default function VerifikatorTasks({ user, onLogout }) {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [formState, setFormState] = useState(null);
  const [inspectSub, setInspectSub] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [tasksData, mySubs, pendingSubs] = await Promise.all([
        getTasksApi(),
        getSubmissionsApi({ scope: 'mine' }),
        getSubmissionsApi({ status: 'MENUNGGU' }),
      ]);
      setTasks(tasksData || []);
      setSubmissions(mySubs || []);
      setPendingCount((pendingSubs || []).length);
    } catch (err) {
      showToast(err.message || 'Gagal memuat daftar tugas.', 'err');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeTask = inspectSub ? tasks.find((t) => t.id === inspectSub.taskId) : null;

  return (
    <VerifikatorLayout
      user={user}
      breadcrumb={`${(user?.unitName || 'UNIT').toUpperCase()} / INPUT LAPORAN`}
      title="Daftar Tugas Laporan"
      pendingCount={pendingCount}
      onLogout={onLogout}
    >
      <div className="space-y-4">
        <div className="bg-card border border-borderDark p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">
              DAFTAR TUGAS // {user?.unitName}
            </div>
            <h2 className="text-sm font-bold text-ink">Tugas Laporan yang Harus Diinput</h2>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-1 bg-paper border border-line">
            {tasks.length} Tugas Aktif
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tasks.length === 0 ? (
            <div className="md:col-span-2 bg-card border border-borderDark p-10 text-center font-mono text-xs text-secondary">
              Belum ada tugas laporan yang ditujukan untuk unit Anda.
            </div>
          ) : (
            tasks.map((t) => {
              const taskSubs = submissions.filter((s) => s.taskId === t.id);
              const mySub = taskSubs[0] || null;
              const currentPeriodSub = taskSubs.find((s) => isSubmittedInCurrentPeriod(t.period, s.submittedAt));
              const revisionSub = taskSubs.find((s) => s.status === 'REVISI');
              const expired = isTaskDeadlinePassed(t);
              const status = revisionSub
                ? 'REVISI'
                : currentPeriodSub
                ? currentPeriodSub.status
                : expired
                ? 'EXPIRED'
                : mySub
                ? mySub.status
                : 'BELUM';
              const displaySub = revisionSub || currentPeriodSub || mySub;
              return (
                <div
                  key={t.id}
                  className="bg-card border border-borderDark p-4 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-ink text-white">
                          {t.id}
                        </span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 border border-line bg-paper uppercase">
                          {t.period}
                        </span>
                      </div>
                      <StatusStamp status={status} />
                    </div>

                    <h3 className="text-sm font-bold text-ink">{t.title}</h3>
                    <p className="text-xs text-secondary leading-relaxed">{t.description}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-secondary pt-1">
                      <span>
                        DEADLINE: <strong className={expired ? 'text-zinc-600 line-through' : 'text-[#991B1B]'}>{formatTaskDeadline(t)}</strong>
                      </span>
                      <span>
                        KOLOM: <strong className="text-ink">{t.fields?.length || 0} isian</strong>
                      </span>
                    </div>

                    {revisionSub && (
                      <div className="p-2.5 bg-[#FEE2E2] border border-crimson text-[11px] text-[#991B1B]">
                        <strong className="font-mono uppercase text-[10px]">Catatan Revisi:</strong>{' '}
                        {revisionSub.verifierNote}
                      </div>
                    )}

                    {!revisionSub && currentPeriodSub && (
                      <div className="p-2 bg-paper border border-line font-mono text-[10px] text-secondary">
                        Laporan untuk periode {getPeriodLabel(t.period)} sudah diinput ({currentPeriodSub.id} • {currentPeriodSub.status}).
                      </div>
                    )}

                    {!revisionSub && !currentPeriodSub && expired && (
                      <div className="p-2 bg-zinc-100 border border-zinc-400 font-mono text-[10px] text-zinc-700">
                        Batas waktu pelaporan telah berakhir. Laporan baru tidak dapat diinput.
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-line flex items-center justify-end gap-2">
                    {revisionSub ? (
                      <button
                        type="button"
                        onClick={() => setFormState({ task: t, sub: revisionSub })}
                        className="px-4 py-2 bg-[#FEE2E2] hover:bg-crimson hover:text-white text-[#991B1B] border border-crimson font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        Perbaiki &amp; Kirim Ulang
                      </button>
                    ) : currentPeriodSub ? (
                      <button
                        type="button"
                        onClick={() => setInspectSub(currentPeriodSub)}
                        className="px-3.5 py-2 border border-borderDark bg-paper hover:bg-ink hover:text-white font-mono text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        Lihat Laporan ({currentPeriodSub.version})
                      </button>
                    ) : expired ? (
                      <>
                        {displaySub && (
                          <button
                            type="button"
                            onClick={() => setInspectSub(displaySub)}
                            className="px-3.5 py-2 border border-borderDark bg-paper hover:bg-ink hover:text-white font-mono text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                          >
                            Lihat Riwayat
                          </button>
                        )}
                        <button
                          type="button"
                          disabled
                          className="px-4 py-2 bg-zinc-200 text-zinc-500 border border-zinc-300 font-mono text-xs font-semibold uppercase tracking-wider cursor-not-allowed"
                        >
                          Deadline Lewat
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setFormState({ task: t, sub: null })}
                        className="px-4 py-2 bg-ink hover:bg-zinc-800 text-white font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
                      >
                        Input Laporan
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <ReportFormModal
        task={formState?.task}
        existingSubmission={formState?.sub}
        currentUser={user}
        onClose={() => setFormState(null)}
        onSubmitted={loadData}
      />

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
