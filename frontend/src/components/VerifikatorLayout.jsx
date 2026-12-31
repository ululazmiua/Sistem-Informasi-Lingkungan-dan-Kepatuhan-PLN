import React from 'react';
import { LayoutDashboard, CheckSquare, FilePlus2, FolderArchive } from 'lucide-react';
import Layout from './Layout';

export default function VerifikatorLayout({ user, breadcrumb, title, pendingCount, onLogout, children }) {
  const navItems = [
    { to: '/verifikator/dashboard', label: 'Dashboard Unit', icon: LayoutDashboard },
    {
      to: '/verifikator/queue',
      label: 'Antrean Verifikasi',
      icon: CheckSquare,
      badge: pendingCount > 0 ? pendingCount : undefined,
      badgeAccent: pendingCount > 0,
    },
    { to: '/verifikator/tasks', label: 'Input Laporan', icon: FilePlus2 },
    { to: '/verifikator/history', label: 'Riwayat Unit', icon: FolderArchive },
  ];

  return (
    <Layout user={user} navItems={navItems} breadcrumb={breadcrumb} title={title} onLogout={onLogout}>
      {children}
    </Layout>
  );
}
