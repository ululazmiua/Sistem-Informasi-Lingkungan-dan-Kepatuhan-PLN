import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  FileText,
  Layers,
  Building2,
  Users,
  ChevronDown,
  ChevronUp,
  LogOut,
  Menu,
} from 'lucide-react';
import { clearSession } from '../lib/api/http';
import { getInitials, ROLE_LABELS } from '../lib/format';

const COMPLIANCE_SUBMENU = [
  { to: '/laporan/rkl-rpl', label: 'Laporan RKL RPL' },
  { to: '/laporan/neraca-limbah', label: 'Laporan Neraca Limbah' },
  { to: '/laporan/sampah-b3', label: 'Laporan Sampah B3 dan Non B3' },
  { to: '/laporan/audit-energi', label: 'Laporan Audit Energi' },
  { to: '/laporan/checklist-tps', label: 'Laporan Checklist Gudang TPS LB3' },
  { to: '/laporan/lainnya', label: 'Laporan Kepatuhan Lainnya' },
];

export default function SilinkLayout({ user, breadcrumb, title, onLogout, children }) {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [complianceOpen, setComplianceOpen] = useState(true);

  function handleLogout() {
    clearSession();
    if (onLogout) onLogout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F4F7F6]">
      {/* Mobile Header */}
      <div className="md:hidden bg-[#0D2B27] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-[#10B981] text-[#0D2B27] flex items-center justify-center font-mono text-[10px] font-bold rounded">
            SL
          </div>
          <span className="font-mono font-bold text-xs tracking-wider">SILINK</span>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen((v) => !v)}
          className="p-1.5 border border-white/25 text-white rounded"
        >
          <Menu className="w-4 h-4" />
        </button>
      </div>

      {/* Left Sidebar (Teal-Dark SILINK theme matching screenshot) */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-40 h-screen w-[256px] bg-[#0D2B27] text-white flex flex-col justify-between transform transition-transform duration-200 overflow-y-auto ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div>
          {/* Brand Header */}
          <div className="p-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-[#10B981] text-[#0D2B27] rounded-md flex items-center justify-center font-mono text-xs font-extrabold shrink-0">
                SL
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm tracking-wide text-white leading-tight">SILINK</div>
                <div className="text-[11px] text-emerald-100/70 leading-tight mt-0.5">
                  Sistem Informasi Lingkungan dan Kepatuhan
                </div>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="p-3 space-y-5">
            {/* MONITORING */}
            <div>
              <div className="px-3 mb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-emerald-200/60">
                MONITORING
              </div>
              <div className="space-y-1">
                <NavLink
                  to="/dashboard"
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-[#0F766E] text-white font-semibold'
                        : 'text-emerald-50/85 hover:bg-white/10'
                    }`
                  }
                >
                  <LayoutGrid className="w-4 h-4 shrink-0" />
                  <span>Dashboard</span>
                </NavLink>

                <NavLink
                  to="/dokumen-lingkungan"
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-[#0F766E] text-white font-semibold'
                        : 'text-emerald-50/85 hover:bg-white/10'
                    }`
                  }
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>Dokumen Lingkungan</span>
                </NavLink>
              </div>
            </div>

            {/* LAPORAN KEPATUHAN */}
            <div>
              <button
                type="button"
                onClick={() => setComplianceOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>Laporan Kepatuhan</span>
                </span>
                {complianceOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-emerald-200/70" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 text-emerald-200/70" />
                )}
              </button>

              {complianceOpen && (
                <div className="mt-1 space-y-0.5 pl-2">
                  {COMPLIANCE_SUBMENU.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-start gap-2.5 px-3 py-2 rounded-md text-xs transition-colors ${
                          isActive
                            ? 'bg-[#0F766E] text-white font-semibold'
                            : 'text-emerald-50/80 hover:bg-white/10'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                              isActive ? 'bg-white' : 'border border-emerald-200/60'
                            }`}
                          />
                          <span className="leading-snug">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>

            {/* PENGATURAN */}
            <div>
              <div className="px-3 mb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-emerald-200/60">
                PENGATURAN
              </div>
              <div className="space-y-1">
                <NavLink
                  to="/pengaturan/unit"
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-[#0F766E] text-white font-semibold'
                        : 'text-emerald-50/85 hover:bg-white/10'
                    }`
                  }
                >
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>Kelola Unit</span>
                </NavLink>

                {user?.role === 'master' && (
                  <NavLink
                    to="/pengaturan/akun"
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[#0F766E] text-white font-semibold'
                          : 'text-emerald-50/85 hover:bg-white/10'
                      }`
                    }
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Kelola Akun</span>
                  </NavLink>
                )}
              </div>
            </div>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-3.5 border-t border-white/10 bg-black/15">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-emerald-200 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                {getInitials(user?.username)}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-xs font-semibold text-white truncate">{user?.username}</div>
                <div className="font-mono text-[10px] text-emerald-200/75 truncate">
                  {(ROLE_LABELS[user?.role] || user?.role || '').toUpperCase()}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Keluar"
              className="p-1.5 text-emerald-200/75 hover:text-white hover:bg-white/10 rounded cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-zinc-200 px-4 md:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="min-w-0">
            <div className="text-xs text-zinc-500 truncate">{breadcrumb}</div>
            {title && (
              <div className="text-sm font-bold text-zinc-900 truncate leading-tight md:hidden">
                {title}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#E6F4F1] text-[#0F766E] font-mono text-xs font-bold flex items-center justify-center">
                {getInitials(user?.username)}
              </div>
              <div className="hidden sm:block leading-tight text-right">
                <div className="text-xs font-semibold text-zinc-900">{user?.username}</div>
                <div className="text-[11px] text-zinc-500">
                  {user?.unitName || 'Semua Unit (Master)'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-2.5 py-1.5 border border-zinc-200 hover:border-crimson hover:text-crimson rounded text-xs font-medium text-zinc-600 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
