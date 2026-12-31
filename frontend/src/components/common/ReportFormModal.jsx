import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { createSubmissionApi, resubmitSubmissionApi } from '../../lib/api/submissionApi';
import { formatTaskDeadline, unitOptionPrefix } from '../../lib/format';
import { useToast } from '../../lib/alert';

export default function ReportFormModal({ task, existingSubmission, currentUser, units = [], onClose, onSubmitted }) {
  const { showToast } = useToast();
  const [values, setValues] = useState({});
  const [files, setFiles] = useState({});
  const [pickedUnitId, setPickedUnitId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (task) {
      const initValues = {};
      task.fields.forEach((f) => {
        if (existingSubmission?.values?.[f.id] !== undefined) {
          initValues[f.id] = existingSubmission.values[f.id];
        } else {
          initValues[f.id] = f.type === 'file' ? null : '';
        }
      });
      setValues(initValues);
      setFiles({});
      setPickedUnitId('');
    }
  }, [task, existingSubmission]);

  if (!task) return null;

  // Bawaan: unit akun sendiri, atau satu-satunya unit yang bisa diisi. Selain itu harus dipilih.
  const defaultUnit = units.find((u) => u.id === currentUser?.unitId) || (units.length === 1 ? units[0] : null);
  const unitId = pickedUnitId || defaultUnit?.id || '';
  const unitName =
    existingSubmission?.unitName || units.find((u) => u.id === unitId)?.name || (units.length ? '' : currentUser?.unitName) || '';

  function handleChange(fieldId, val) {
    setValues((prev) => ({ ...prev, [fieldId]: val }));
  }

  function handleFileChange(fieldId, e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFiles((prev) => ({ ...prev, [fieldId]: file }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    for (const f of task.fields) {
      if (f.type === 'file' && f.required) {
        const hasNewFile = Boolean(files[f.id]);
        const hasExistingFile = Boolean(values[f.id]?.url);
        if (!hasNewFile && !hasExistingFile) {
          showToast(`Lampiran "${f.label}" wajib diunggah.`, 'err');
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      if (existingSubmission) {
        const res = await resubmitSubmissionApi(existingSubmission.id, values, files);
        showToast(`${res.id} (${res.version}) berhasil dikirim ulang ke Verifikator.`);
      } else {
        const res = await createSubmissionApi(task.id, values, files, unitId);
        showToast(`${res.id} dikirim ke Antrean Verifikasi ${unitName}.`);
      }
      onClose();
      if (onSubmitted) onSubmitted();
    } catch (err) {
      showToast(err.message || 'Gagal mengirim laporan.', 'err');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="fixed inset-0 bg-ink/50" onClick={onClose} />
      <div className="relative bg-card border border-borderDark w-full max-w-2xl max-h-[92vh] flex flex-col z-10">
        <div className="px-5 py-3.5 border-b border-borderDark bg-paper flex items-center justify-between">
          <div className="min-w-0">
            <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">
              {existingSubmission
                ? `PERBAIKI & KIRIM ULANG // ${existingSubmission.id} (${existingSubmission.version})`
                : `INPUT LAPORAN BARU // ${unitName}`}
            </div>
            <h3 className="text-sm font-bold text-ink truncate">{task.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 border border-line hover:border-borderDark bg-card cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {existingSubmission?.status === 'REVISI' && (
            <div className="p-3.5 bg-[#FEE2E2] border border-crimson text-xs text-[#991B1B] space-y-1">
              <div className="font-mono text-[10px] font-bold uppercase">
                CATATAN REVISI DARI VERIFIKATOR:
              </div>
              <p className="leading-relaxed">{existingSubmission.verifierNote}</p>
            </div>
          )}

          <div className="p-3 bg-paper border border-line font-mono text-[11px] flex flex-wrap gap-x-5 gap-y-1 text-secondary">
            <span>
              PERIODE: <strong className="text-ink">{task.period}</strong>
            </span>
            <span>
              DEADLINE: <strong className="text-[#991B1B]">{formatTaskDeadline(task)}</strong>
            </span>
            <span>
              UNIT: <strong className="text-ink">{unitName || '-'}</strong>
            </span>
          </div>

          {!existingSubmission && units.length > 1 && (
            <div>
              <label htmlFor="report-unit" className="block text-xs font-bold uppercase tracking-wider text-ink mb-1">
                Laporan untuk unit <span className="text-crimson">*</span>
              </label>
              <select
                id="report-unit"
                required
                value={unitId}
                onChange={(e) => setPickedUnitId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-paper border border-line focus:border-borderDark focus:outline-none"
              >
                <option value="">-- Pilih Unit --</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {unitOptionPrefix(u.depth)}
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-4">
            {task.fields.map((f) => {
              const val = values[f.id] ?? '';
              const reqMark = f.required ? <span className="text-crimson">*</span> : null;

              if (f.type === 'currency') {
                return (
                  <div key={f.id}>
                    <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1">
                      {f.label} {reqMark}
                    </label>
                    <div className="flex">
                      <span className="px-3 py-2 bg-paper border border-r-0 border-line font-mono text-xs font-bold text-secondary">
                        Rp
                      </span>
                      <input
                        type="number"
                        required={f.required}
                        value={val}
                        onChange={(e) => handleChange(f.id, e.target.value)}
                        placeholder="0"
                        className="flex-1 px-3 py-2 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                );
              }

              if (f.type === 'temperature') {
                return (
                  <div key={f.id}>
                    <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1">
                      {f.label} {reqMark}
                    </label>
                    <div className="flex">
                      <input
                        type="number"
                        step="0.1"
                        required={f.required}
                        value={val}
                        onChange={(e) => handleChange(f.id, e.target.value)}
                        placeholder="22.5"
                        className="flex-1 px-3 py-2 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
                      />
                      <span className="px-3 py-2 bg-paper border border-l-0 border-line font-mono text-xs font-bold text-secondary">
                        °C
                      </span>
                    </div>
                  </div>
                );
              }

              if (f.type === 'number') {
                return (
                  <div key={f.id}>
                    <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1">
                      {f.label} {reqMark}
                    </label>
                    <div className="flex">
                      <input
                        type="number"
                        step="any"
                        required={f.required}
                        value={val}
                        onChange={(e) => handleChange(f.id, e.target.value)}
                        placeholder="0"
                        className="flex-1 px-3 py-2 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
                      />
                      {f.unit && (
                        <span className="px-3 py-2 bg-paper border border-l-0 border-line font-mono text-xs text-secondary">
                          {f.unit}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              if (f.type === 'textarea') {
                return (
                  <div key={f.id}>
                    <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1">
                      {f.label} {reqMark}
                    </label>
                    <textarea
                      rows={3}
                      required={f.required}
                      value={val}
                      onChange={(e) => handleChange(f.id, e.target.value)}
                      placeholder="Tuliskan rincian..."
                      className="w-full px-3 py-2 text-xs bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
                    />
                  </div>
                );
              }

              if (f.type === 'select') {
                return (
                  <div key={f.id}>
                    <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1">
                      {f.label} {reqMark}
                    </label>
                    <select
                      required={f.required}
                      value={val}
                      onChange={(e) => handleChange(f.id, e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-paper border border-line focus:border-borderDark focus:outline-none"
                    >
                      <option value="">-- Pilih Opsi --</option>
                      {(f.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }

              if (f.type === 'date') {
                return (
                  <div key={f.id}>
                    <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1">
                      {f.label} {reqMark}
                    </label>
                    <input
                      type="date"
                      required={f.required}
                      value={val}
                      onChange={(e) => handleChange(f.id, e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
                    />
                  </div>
                );
              }

              if (f.type === 'file') {
                const picked = files[f.id];
                const existingFile = typeof values[f.id] === 'object' ? values[f.id] : null;
                return (
                  <div key={f.id}>
                    <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1">
                      {f.label} {reqMark}
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                      onChange={(e) => handleFileChange(f.id, e)}
                      className="w-full text-xs font-mono bg-paper border border-line p-2"
                    />
                    <div className="font-mono text-[10px] text-secondary mt-1">
                      {picked
                        ? `File baru dipilih: ${picked.name} (${Math.max(1, Math.round(picked.size / 1024))} KB)`
                        : existingFile?.name
                        ? `File tersimpan: ${existingFile.name} (${existingFile.size || ''})`
                        : 'File akan disimpan pada database SILINK (maks. 15 MB)'}
                    </div>
                  </div>
                );
              }

              return (
                <div key={f.id}>
                  <label className="block text-xs font-bold uppercase tracking-wider text-ink mb-1">
                    {f.label} {reqMark}
                  </label>
                  <input
                    type="text"
                    required={f.required}
                    value={val}
                    onChange={(e) => handleChange(f.id, e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none"
                  />
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-line flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold border border-line hover:border-borderDark bg-paper cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-ink hover:bg-zinc-800 disabled:opacity-60 text-white font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              {submitting
                ? 'Mengunggah & Menyimpan...'
                : existingSubmission
                ? 'Kirim Revisi ke Verifikator'
                : 'Kirim Laporan ke Verifikator'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
