import React, { useState, useEffect } from 'react';
import { X, FileText, ExternalLink } from 'lucide-react';
import StatusStamp from './StatusStamp';
import { canVerifyUnit, formatRupiah, ROLE_LABELS } from '../../lib/format';
import { verifySubmissionApi } from '../../lib/api/submissionApi';
import { useToast } from '../../lib/alert';

function renderFieldValue(field, val) {
  if (val === undefined || val === null || val === '') {
    return <span className="font-mono text-xs text-secondary italic">— Tidak diisi —</span>;
  }
  if (field.type === 'currency') {
    return <span className="font-mono text-sm font-bold text-ink tabular-nums">{formatRupiah(val)}</span>;
  }
  if (field.type === 'temperature') {
    return <span className="font-mono text-sm font-bold text-accent tabular-nums">{val} °C</span>;
  }
  if (field.type === 'number') {
    return (
      <span className="font-mono text-sm font-bold text-ink tabular-nums">
        {val} {field.unit ? <span className="text-xs font-normal text-secondary">{field.unit}</span> : null}
      </span>
    );
  }
  if (field.type === 'file' && typeof val === 'object') {
    return (
      <div className="inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 bg-paper border border-borderDark font-mono text-xs text-ink">
        <FileText className="w-3.5 h-3.5 text-accent shrink-0" />
        <span className="font-semibold">{val.name}</span>
        {val.size && <span className="text-[10px] text-secondary">({val.size})</span>}
        {val.url && (
          <a
            href={val.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 bg-ink text-white text-[10px] hover:bg-accent transition-colors"
          >
            <span>Buka File</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    );
  }
  return <div className="text-xs text-ink leading-relaxed whitespace-pre-line">{String(val)}</div>;
}

export default function InspectDrawer({ submission, task, currentUser, units, onClose, onVerified }) {
  const { showToast } = useToast();
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setNote('');
    setNoteError(false);
  }, [submission?.id]);

  if (!submission) return null;

  const canVerify =
    canVerifyUnit(currentUser, submission.unitId, units) &&
    submission.status === 'MENUNGGU';

  async function handleDecision(decision) {
    if (decision === 'REVISI' && !note.trim()) {
      setNoteError(true);
      return;
    }
    setNoteError(false);
    setSubmitting(true);
    try {
      await verifySubmissionApi(submission.id, decision, note.trim());
      showToast(
        decision === 'DISETUJUI'
          ? `${submission.id} disetujui.`
          : `${submission.id} dikembalikan ke pengirim untuk revisi.`,
        decision === 'DISETUJUI' ? 'ok' : 'err'
      );
      onClose();
      if (onVerified) onVerified();
    } catch (err) {
      showToast(err.message || 'Gagal memproses verifikasi.', 'err');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-ink/45" onClick={onClose} />
      <aside className="relative h-screen w-full max-w-4xl bg-paper border-l border-borderDark z-10 flex flex-col">
        <div className="px-5 py-3.5 bg-card border-b border-borderDark flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-xs font-bold px-2 py-0.5 bg-ink text-white shrink-0">
              {submission.id} {submission.version}
            </span>
            <span className="shrink-0">
              <StatusStamp status={submission.status} />
            </span>
            <h3 className="text-sm font-bold text-ink truncate hidden sm:block">
              {submission.taskTitle || task?.title || 'Laporan'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 border border-line hover:border-borderDark bg-paper text-ink cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-borderDark">
          {/* Left: Data Isian Kustom */}
          <div className="lg:col-span-7 p-5 bg-paper overflow-y-auto space-y-4">
            <div className="bg-card border border-borderDark p-5 space-y-4">
              <div className="border-b-2 border-borderDark pb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">
                    {submission.unitCode} // {submission.unitName}
                  </div>
                  <h4 className="text-base font-bold text-ink mt-0.5">
                    {submission.taskTitle || task?.title || '-'}
                  </h4>
                </div>
                <div className="text-right font-mono text-[10px] text-secondary shrink-0">
                  <div className="font-bold text-ink">
                    {submission.id} ({submission.version})
                  </div>
                  <div>{submission.submittedAt}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-paper border border-line p-3 font-mono text-[10px]">
                <div>
                  <span className="text-secondary">PENGIRIM:</span>{' '}
                  <strong className="text-ink">{submission.submitterName}</strong>
                </div>
                <div>
                  <span className="text-secondary">PERAN:</span>{' '}
                  <strong className="text-ink uppercase">{ROLE_LABELS[submission.submitterRole] || submission.submitterRole}</strong>
                </div>
                <div>
                  <span className="text-secondary">PERIODE:</span>{' '}
                  <strong className="text-ink">{submission.taskPeriod || task?.period || '-'}</strong>
                </div>
                <div>
                  <span className="text-secondary">DEADLINE:</span>{' '}
                  <strong className="text-[#991B1B]">{submission.taskDeadline || task?.deadline || '-'}</strong>
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-secondary">
                  DATA ISIAN KUSTOM
                </div>
                {(task?.fields || []).map((f) => (
                  <div key={f.id} className="p-3 border border-line bg-card">
                    <div className="font-mono text-[10px] uppercase text-secondary mb-1">{f.label}</div>
                    <div>{renderFieldValue(f, submission.values?.[f.id])}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Verification Action Panel */}
          <div className="lg:col-span-5 p-5 bg-card flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              {submission.status !== 'MENUNGGU' && (
                <div
                  className={`p-3.5 border text-xs space-y-1.5 ${
                    submission.status === 'DISETUJUI'
                      ? 'bg-[#DCFCE7] border-[#16A34A] text-[#166534]'
                      : 'bg-[#FEE2E2] border-crimson text-[#991B1B]'
                  }`}
                >
                  <div className="font-mono text-[10px] font-bold uppercase">
                    KEPUTUSAN VERIFIKATOR ({submission.status})
                  </div>
                  <p className="leading-relaxed">{submission.verifierNote}</p>
                  <div className="font-mono text-[10px] opacity-80 pt-1">
                    Oleh {submission.verifiedBy} • {submission.verifiedAt}
                  </div>
                </div>
              )}

              {canVerify ? (
                <>
                  <div className="space-y-2.5">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink">
                      DAFTAR PERIKSA INSPEKSI
                    </div>
                    <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                      <input type="checkbox" className="mt-0.5 accent-ink w-3.5 h-3.5" />
                      <span>Angka / nilai isian sudah sesuai kondisi lapangan</span>
                    </label>
                    <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                      <input type="checkbox" className="mt-0.5 accent-ink w-3.5 h-3.5" />
                      <span>Lampiran &amp; catatan pendukung lengkap</span>
                    </label>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-line">
                    <label
                      htmlFor="verify-note-input"
                      className="block font-mono text-[10px] font-bold uppercase tracking-wider text-ink"
                    >
                      Catatan Verifikator <span className="text-crimson">(Wajib jika Minta Revisi)</span>
                    </label>
                    <textarea
                      id="verify-note-input"
                      rows={4}
                      value={note}
                      onChange={(e) => {
                        setNote(e.target.value);
                        if (noteError && e.target.value.trim()) setNoteError(false);
                      }}
                      placeholder="Tuliskan catatan pemeriksaan atau poin yang harus direvisi admin..."
                      className="w-full p-2.5 text-xs bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
                    />
                    {noteError && (
                      <div className="text-[11px] font-semibold text-[#991B1B]">
                        Catatan revisi wajib diisi sebelum meminta revisi.
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="p-3 bg-paper border border-line text-xs text-secondary leading-relaxed">
                  {currentUser?.role === 'master' ? (
                    <>
                      Anda sedang meninjau dalam mode pemantauan <strong>Master Pusat</strong>. Keputusan verifikasi dilakukan oleh Verifikator pada unit terkait.
                    </>
                  ) : submission.status === 'MENUNGGU' ? (
                    'Laporan sedang menunggu pemeriksaan dari Verifikator unit.'
                  ) : (
                    'Pemeriksaan laporan ini telah selesai.'
                  )}
                </div>
              )}
            </div>

            {canVerify ? (
              <div className="pt-4 border-t border-borderDark grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDecision('REVISI')}
                  className="py-2.5 px-3 bg-[#FEE2E2] hover:bg-crimson hover:text-white text-[#991B1B] border border-crimson font-mono text-[11px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
                >
                  MINTA REVISI
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDecision('DISETUJUI')}
                  className="py-2.5 px-3 bg-[#166534] hover:bg-ink text-white border border-[#166534] font-mono text-[11px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
                >
                  SETUJUI LAPORAN
                </button>
              </div>
            ) : (
              <div className="pt-4 border-t border-line">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2 border border-borderDark bg-paper hover:bg-ink hover:text-white font-mono text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Tutup Panel
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
