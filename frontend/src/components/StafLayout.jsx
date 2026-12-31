import React from 'react';
import { LayoutDashboard, ClipboardCheck, History } from 'lucide-react';
import Layout from './Layout';

export default function StafLayout({ user, breadcrumb, title, revisionCount, onLogout, children }) {
  const navItems = [
    { to: '/staf/dashboard', label: 'Dashboard Unit', icon: LayoutDashboard },
    {
      to: '/staf/tasks',
      label: 'Tugas Laporan',
      icon: ClipboardCheck,
      badge: revisionCount > 0 ? `${revisionCount} REV` : undefined,
      badgeAccent: revisionCount > 0,
    },
    { to: '/staf/history', label: 'Riwayat & Revisi', icon: History },
  ];

  return (
    <Layout user={user} navItems={navItems} breadcrumb={breadcrumb} title={title} onLogout={onLogout}>
      {children}
    </Layout>
  );
}
