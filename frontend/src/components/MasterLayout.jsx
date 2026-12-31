import React from 'react';
import { BarChart3, ClipboardList, Building2, Users } from 'lucide-react';
import Layout from './Layout';

export default function MasterLayout({ user, breadcrumb, title, onLogout, children }) {
  const navItems = [
    { to: '/master/dashboard', label: 'Dashboard Kemajuan', icon: BarChart3 },
    { to: '/master/tasks', label: 'Tugas & Form Kustom', icon: ClipboardList },
    { to: '/master/units', label: 'Kelola Unit', icon: Building2 },
    { to: '/master/accounts', label: 'Kelola Akun', icon: Users },
  ];

  return (
    <Layout user={user} navItems={navItems} breadcrumb={breadcrumb} title={title} onLogout={onLogout}>
      {children}
    </Layout>
  );
}
