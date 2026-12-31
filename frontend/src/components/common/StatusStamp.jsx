import React from 'react';

const STYLES = {
  DISETUJUI: 'bg-[#DCFCE7] text-[#166534] border-[#16A34A]',
  MENUNGGU: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]',
  REVISI: 'bg-[#FEE2E2] text-[#991B1B] border-crimson',
  EXPIRED: 'bg-zinc-200 text-zinc-700 border-zinc-500',
  BELUM: 'bg-paper text-secondary border-line',
};

const LABELS = {
  DISETUJUI: 'DISETUJUI',
  MENUNGGU: 'MENUNGGU VERIF',
  REVISI: 'PERLU REVISI',
  EXPIRED: 'DEADLINE LEWAT',
  BELUM: 'BELUM DIINPUT',
};

export default function StatusStamp({ status }) {
  return (
    <span
      className={`inline-block font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 border ${
        STYLES[status] || STYLES.BELUM
      }`}
    >
      {LABELS[status] || status}
    </span>
  );
}
