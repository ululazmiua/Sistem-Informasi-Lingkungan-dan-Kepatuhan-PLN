import React from 'react';
import { UNIT_LEVEL_LABELS } from '../../lib/format';

const LEVEL_BADGE = {
  induk: 'bg-[#0D2B27] text-white border-[#0D2B27]',
  pelaksana: 'bg-[#E6F4F1] text-[#0F766E] border-[#A7D8CF]',
  layanan: 'bg-amber-50 text-amber-800 border-amber-200',
};

const LEVEL_NAME = {
  induk: 'font-bold text-zinc-900',
  pelaksana: 'font-semibold text-zinc-900',
  layanan: 'font-medium text-zinc-700',
};

export function UnitLevelBadge({ level }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded border px-1.5 py-px text-[10px] font-semibold ${
        LEVEL_BADGE[level] || LEVEL_BADGE.layanan
      }`}
    >
      {UNIT_LEVEL_LABELS[level] || level}
    </span>
  );
}

/** Nama unit dengan garis hirarki. showMeta menampilkan tingkatan dan kode di bawah nama. */
export default function UnitLabel({ unit, showMeta = true }) {
  const depth = unit.depth || 0;
  return (
    <div className="flex items-start" style={{ paddingLeft: `${Math.max(depth - 1, 0) * 26}px` }}>
      {depth > 0 && (
        <span
          aria-hidden="true"
          className="ml-1.5 mr-2 h-2.5 w-4 shrink-0 rounded-bl border-b-2 border-l-2 border-zinc-300"
        />
      )}
      <div className="min-w-0">
        <div className={`leading-5 ${LEVEL_NAME[unit.level] || LEVEL_NAME.layanan}`}>{unit.name}</div>
        {showMeta && (
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <UnitLevelBadge level={unit.level} />
            <span className="font-mono text-[10px] font-normal text-zinc-500">{unit.code}</span>
          </div>
        )}
      </div>
    </div>
  );
}
