import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { getDashboardChartApi } from '../../lib/api/dashboardApi';
import { sortUnitsHierarchically, unitOptionPrefix } from '../../lib/format';

export default function AnalyticsCharts({ currentUser, units = [], refreshKey = 0 }) {
  const isMaster = currentUser?.role === 'master';
  const [mode, setMode] = useState('monthly');
  const [unitFilter, setUnitFilter] = useState(isMaster ? 'ALL' : currentUser?.unitId || 'ALL');
  const [series, setSeries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tooltip, setTooltip] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const targetUnit = isMaster ? unitFilter : currentUser?.unitId || 'ALL';
    getDashboardChartApi(mode, targetUnit)
      .then((data) => {
        if (active) setSeries(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setSeries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, unitFilter, isMaster, currentUser?.unitId, refreshKey]);

  const activeUnitLabel = isMaster
    ? unitFilter === 'ALL'
      ? 'Semua Unit'
      : units.find((u) => u.id === unitFilter)?.name || unitFilter
    : currentUser?.unitName || 'Unit Saya';

  const avgPct = series.length ? Math.round(series.reduce((sum, d) => sum + d.pct, 0) / series.length) : 0;
  const best = series.length
    ? series.reduce((a, b) => (b.pct >= a.pct ? b : a), series[0])
    : { label: '-', pct: 0 };
  const curr = series.length ? series[series.length - 1] : { pct: 0 };
  const prev = series.length > 1 ? series[series.length - 2] : curr;
  const delta = curr.pct - prev.pct;
  const deltaText = delta > 0 ? `+${delta}%` : `${delta}%`;
  const deltaColor = delta > 0 ? 'text-[#166534]' : delta < 0 ? 'text-[#991B1B]' : 'text-secondary';

  // Stacked Bar SVG geometry
  const bw = 540;
  const bh = 230;
  const bPad = { top: 20, right: 16, bottom: 32, left: 36 };
  const bPlotW = bw - bPad.left - bPad.right;
  const bPlotH = bh - bPad.top - bPad.bottom;
  const maxTotal = Math.max(4, ...series.map((d) => d.total));
  const yStep = Math.ceil(maxTotal / 4);
  const yMax = yStep * 4;
  const slotW = series.length ? bPlotW / series.length : bPlotW;
  const barW = Math.min(44, slotW * 0.56);

  // Line Chart SVG geometry
  const lw = 540;
  const lh = 230;
  const lPad = { top: 20, right: 24, bottom: 32, left: 38 };
  const lPlotW = lw - lPad.left - lPad.right;
  const lPlotH = lh - lPad.top - lPad.bottom;
  const lSlotW = series.length > 1 ? lPlotW / (series.length - 1) : lPlotW;

  const linePoints = series.map((d, i) => {
    const x = series.length > 1 ? lPad.left + i * lSlotW : lPad.left + lPlotW / 2;
    const y = lPad.top + lPlotH - (d.pct / 100) * lPlotH;
    return { x, y, ...d };
  });

  const polylineStr = linePoints.map((p) => `${p.x},${p.y}`).join(' ');
  const areaStr = linePoints.length
    ? `${linePoints[0].x},${lPad.top + lPlotH} ${polylineStr} ${linePoints[linePoints.length - 1].x},${lPad.top + lPlotH}`
    : '';
  const targetY = lPad.top + lPlotH - 0.85 * lPlotH;

  function handleEnter(e, d) {
    setTooltip({
      x: Math.min(window.innerWidth - 230, e.clientX + 14),
      y: Math.max(10, e.clientY - 12),
      ...d,
    });
  }

  function handleMove(e) {
    setTooltip((prevTip) =>
      prevTip
        ? {
            ...prevTip,
            x: Math.min(window.innerWidth - 230, e.clientX + 14),
            y: Math.max(10, e.clientY - 12),
          }
        : null
    );
  }

  return (
    <div className="bg-card border border-borderDark relative">
      {/* Header & Controls */}
      <div className="px-4 py-3 border-b border-borderDark bg-paper flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">
            ANALITIK KEPATUHAN // {activeUnitLabel.toUpperCase()}
          </div>
          <h2 className="text-sm font-bold text-ink">Grafik Kemajuan &amp; Tren Laporan</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex border border-borderDark bg-card">
            <button
              type="button"
              onClick={() => setMode('monthly')}
              className={`px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                mode === 'monthly' ? 'bg-ink text-white' : 'text-secondary hover:text-ink'
              }`}
            >
              Per Bulan
            </button>
            <button
              type="button"
              onClick={() => setMode('period')}
              className={`px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider border-l border-borderDark transition-colors cursor-pointer ${
                mode === 'period' ? 'bg-ink text-white' : 'text-secondary hover:text-ink'
              }`}
            >
              Per Periode
            </button>
          </div>

          {isMaster ? (
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-card border border-borderDark text-ink focus:outline-none"
            >
              <option value="ALL">Unit: Semua Unit</option>
              {sortUnitsHierarchically(units).map((u) => (
                <option key={u.id} value={u.id}>
                  {unitOptionPrefix(u.depth)}{u.code} — {u.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase border border-borderDark bg-card text-ink flex items-center gap-1.5">
              <Lock className="w-3 h-3" />
              {activeUnitLabel}
            </span>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line border-b border-line bg-paper/40">
        <div className="px-4 py-2.5 flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase text-secondary">Rata-rata Penyelesaian</span>
          <span className="font-mono text-sm font-bold text-ink tabular-nums">{avgPct}%</span>
        </div>
        <div className="px-4 py-2.5 flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase text-secondary">Periode Terbaik</span>
          <span className="font-mono text-sm font-bold text-[#166534] tabular-nums">
            {best.label.replace('*', '')} ({best.pct}%)
          </span>
        </div>
        <div className="px-4 py-2.5 flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase text-secondary">vs Periode Sebelumnya</span>
          <span className={`font-mono text-sm font-bold tabular-nums ${deltaColor}`}>{deltaText}</span>
        </div>
      </div>

      {/* 2 SVG Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-borderDark">
        <div className="p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink">
              1. Volume Status Laporan
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] text-secondary">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-[#16A34A] border border-borderDark inline-block" />
                Disetujui
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-[#D97706] border border-borderDark inline-block" />
                Menunggu
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-[#E11D48] border border-borderDark inline-block" />
                Revisi
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            {loading ? (
              <div className="h-[220px] flex items-center justify-center font-mono text-xs text-secondary">
                Memuat data grafik...
              </div>
            ) : (
              <svg viewBox={`0 0 ${bw} ${bh}`} className="w-full h-auto min-w-[320px] block">
                {[0, 1, 2, 3, 4].map((i) => {
                  const val = yStep * i;
                  const y = bPad.top + bPlotH - (val / yMax) * bPlotH;
                  return (
                    <g key={i}>
                      <line
                        x1={bPad.left}
                        y1={y}
                        x2={bw - bPad.right}
                        y2={y}
                        stroke="#E4E4E7"
                        strokeWidth="1"
                        strokeDasharray={i === 0 ? '' : '3 3'}
                      />
                      <text
                        x={bPad.left - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontFamily="JetBrains Mono, monospace"
                        fontSize="9"
                        fill="#52525B"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}
                {series.map((d, i) => {
                  const cx = bPad.left + slotW * i + slotW / 2;
                  const x = cx - barW / 2;
                  const hApp = (d.approved / yMax) * bPlotH;
                  const hPen = (d.pending / yMax) * bPlotH;
                  const hRev = (d.revision / yMax) * bPlotH;
                  const yApp = bPad.top + bPlotH - hApp;
                  const yPen = yApp - hPen;
                  const yRev = yPen - hRev;
                  return (
                    <g
                      key={d.label}
                      className="cursor-pointer"
                      onMouseEnter={(e) => handleEnter(e, d)}
                      onMouseMove={handleMove}
                      onMouseLeave={() => setTooltip(null)}
                    >
                      <rect x={x - 4} y={bPad.top} width={barW + 8} height={bPlotH} fill="transparent" />
                      {hApp > 0 && (
                        <rect x={x} y={yApp} width={barW} height={hApp} fill="#16A34A" stroke="#18181B" strokeWidth="0.75" />
                      )}
                      {hPen > 0 && (
                        <rect x={x} y={yPen} width={barW} height={hPen} fill="#D97706" stroke="#18181B" strokeWidth="0.75" />
                      )}
                      {hRev > 0 && (
                        <rect x={x} y={yRev} width={barW} height={hRev} fill="#E11D48" stroke="#18181B" strokeWidth="0.75" />
                      )}
                      <text
                        x={cx}
                        y={Math.max(12, yRev - 5)}
                        textAnchor="middle"
                        fontFamily="JetBrains Mono, monospace"
                        fontSize="9"
                        fontWeight="700"
                        fill="#111111"
                      >
                        {d.total}
                      </text>
                      <text
                        x={cx}
                        y={bh - 10}
                        textAnchor="middle"
                        fontFamily="JetBrains Mono, monospace"
                        fontSize="10"
                        fontWeight={i === series.length - 1 ? '700' : '500'}
                        fill="#111111"
                      >
                        {d.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>

        <div className="p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink">
              2. Tren Persentase Penyelesaian
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] text-secondary">
              <span className="flex items-center gap-1">
                <span className="w-3 h-0.5 bg-accent inline-block" />
                % Selesai
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 border-t-2 border-dashed border-[#16A34A] inline-block" />
                Target 85%
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            {loading ? (
              <div className="h-[220px] flex items-center justify-center font-mono text-xs text-secondary">
                Memuat data grafik...
              </div>
            ) : (
              <svg viewBox={`0 0 ${lw} ${lh}`} className="w-full h-auto min-w-[320px] block">
                {[0, 25, 50, 75, 100].map((val) => {
                  const y = lPad.top + lPlotH - (val / 100) * lPlotH;
                  return (
                    <g key={val}>
                      <line
                        x1={lPad.left}
                        y1={y}
                        x2={lw - lPad.right}
                        y2={y}
                        stroke="#E4E4E7"
                        strokeWidth="1"
                        strokeDasharray={val === 0 ? '' : '3 3'}
                      />
                      <text
                        x={lPad.left - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontFamily="JetBrains Mono, monospace"
                        fontSize="9"
                        fill="#52525B"
                      >
                        {val}%
                      </text>
                    </g>
                  );
                })}
                <line
                  x1={lPad.left}
                  y1={targetY}
                  x2={lw - lPad.right}
                  y2={targetY}
                  stroke="#16A34A"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                />
                <text
                  x={lw - lPad.right}
                  y={targetY - 4}
                  textAnchor="end"
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="8.5"
                  fontWeight="700"
                  fill="#166534"
                >
                  TARGET 85%
                </text>
                {areaStr && <polygon points={areaStr} fill="rgba(234, 88, 12, 0.12)" />}
                {polylineStr && (
                  <polyline points={polylineStr} fill="none" stroke="#EA580C" strokeWidth="2.5" strokeLinejoin="miter" />
                )}
                {linePoints.map((p, i) => (
                  <g
                    key={p.label}
                    className="cursor-pointer"
                    onMouseEnter={(e) => handleEnter(e, p)}
                    onMouseMove={handleMove}
                    onMouseLeave={() => setTooltip(null)}
                  >
                    <circle cx={p.x} cy={p.y} r="12" fill="transparent" />
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r="4.5"
                      fill={p.pct >= 85 ? '#16A34A' : '#EA580C'}
                      stroke="#111111"
                      strokeWidth="1.5"
                    />
                    <text
                      x={p.x}
                      y={Math.max(12, p.y - 9)}
                      textAnchor="middle"
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="9"
                      fontWeight="700"
                      fill="#111111"
                    >
                      {p.pct}%
                    </text>
                    <text
                      x={p.x}
                      y={lh - 10}
                      textAnchor="middle"
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="10"
                      fontWeight={i === linePoints.length - 1 ? '700' : '500'}
                      fill="#111111"
                    >
                      {p.label}
                    </text>
                  </g>
                ))}
              </svg>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 py-2 border-t border-line bg-paper font-mono text-[10px] text-secondary">
        * Tanda bintang ({mode === 'monthly' ? 'bulan ini' : 'triwulan ini'}) menunjukkan periode berjalan real-time langsung dari database MySQL.
      </div>

      {tooltip && (
        <div
          className="fixed z-[60] pointer-events-none bg-ink text-white border border-borderDark px-3 py-2 text-[11px] font-mono shadow-lg max-w-[230px]"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <div className="font-bold text-white border-b border-white/20 pb-1 mb-1">{tooltip.full}</div>
          <div className="flex justify-between gap-4">
            <span className="text-emerald-400">Disetujui:</span>
            <span className="tabular-nums font-bold">{tooltip.approved}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-amber-400">Menunggu:</span>
            <span className="tabular-nums font-bold">{tooltip.pending}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-rose-400">Perlu Revisi:</span>
            <span className="tabular-nums font-bold">{tooltip.revision}</span>
          </div>
          <div className="border-t border-white/20 mt-1 pt-1 flex justify-between gap-4">
            <span className="text-zinc-300">Total / Selesai:</span>
            <span className="tabular-nums font-bold">
              {tooltip.total} ({tooltip.pct}%)
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
