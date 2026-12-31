import React, { useEffect, useState, useCallback } from 'react';
import { Trash2 } from 'lucide-react';
import MasterLayout from '../MasterLayout';
import TaskBuilderModal from '../common/TaskBuilderModal';
import { getTasksApi, deleteTaskApi } from '../../lib/api/taskApi';
import { getUnitsApi } from '../../lib/api/unitApi';
import { getFieldTypeLabel, formatTaskDeadline } from '../../lib/format';
import { useToast } from '../../lib/alert';

export default function MasterTasks({ user, onLogout }) {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [units, setUnits] = useState([]);
  const [builderOpen, setBuilderOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [tasksData, unitsData] = await Promise.all([getTasksApi(), getUnitsApi()]);
      setTasks(tasksData || []);
      setUnits(unitsData || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat tugas laporan.', 'err');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleDelete(taskId) {
    try {
      await deleteTaskApi(taskId);
      showToast('Tugas laporan dihapus.', 'warn');
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menghapus tugas.', 'err');
    }
  }

  return (
    <MasterLayout
      user={user}
      breadcrumb="MASTER PUSAT / TUGAS LAPORAN"
      title="Tugas Laporan & Form Input Kustom"
      onLogout={onLogout}
    >
      <div className="space-y-4">
        <div className="bg-card border border-borderDark p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">
              DYNAMIC FORM BUILDER
            </div>
            <h2 className="text-sm font-bold text-ink">Daftar Tugas Laporan &amp; Kolom Input Kustom</h2>
          </div>
          <button
            type="button"
            onClick={() => setBuilderOpen(true)}
            className="px-4 py-2 bg-ink hover:bg-zinc-800 text-white font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            + Buat Tugas Baru
          </button>
        </div>

        {tasks.length === 0 ? (
          <div className="bg-card border border-borderDark p-10 text-center font-mono text-xs text-secondary">
            Belum ada tugas laporan. Klik &quot;+ Buat Tugas Baru&quot; untuk menambahkan.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {tasks.map((t) => {
              const targetLabel = t.targetUnits?.includes('ALL')
                ? 'Semua Unit'
                : (t.targetUnits || [])
                    .map((uid) => units.find((u) => u.id === uid)?.code || uid)
                    .join(', ');
              return (
                <div
                  key={t.id}
                  className="bg-card border border-borderDark p-4 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-ink text-white">
                          {t.id}
                        </span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 border border-line bg-paper uppercase">
                          {t.period}
                        </span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 border border-borderDark bg-paper">
                          UNIT: {targetLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(t.id)}
                        title="Hapus Tugas"
                        className="p-1 text-secondary hover:text-crimson border border-transparent hover:border-crimson cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-ink">{t.title}</h3>
                      <p className="text-xs text-secondary mt-1">{t.description}</p>
                    </div>

                    <div className="p-2.5 bg-paper border border-line space-y-1.5">
                      <div className="font-mono text-[10px] font-bold uppercase text-secondary">
                        KOLOM INPUT KUSTOM ({t.fields?.length || 0}):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(t.fields || []).map((f) => (
                          <span
                            key={f.id}
                            className="font-mono text-[10px] px-2 py-0.5 bg-card border border-line text-ink"
                          >
                            {f.label}{' '}
                            <span className="text-secondary">({getFieldTypeLabel(f.type)})</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-line flex items-center justify-between font-mono text-[11px]">
                    <span className="text-[#991B1B] font-semibold">
                      DEADLINE: {formatTaskDeadline(t)}
                    </span>
                    <span className="text-secondary">{t.submissionCount || 0} laporan masuk</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <TaskBuilderModal
        open={builderOpen}
        units={units}
        onClose={() => setBuilderOpen(false)}
        onCreated={loadData}
      />
    </MasterLayout>
  );
}
