import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu } from 'lucide-react';
import { clearSession } from '../lib/api/http';
import { getInitials } from '../lib/format';

export default function Layout({ user, navItems, breadcrumb, title, onLogout, children }) {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const roleBadge =
    user?.role === 'master'
      ? { label: 'MASTER (PUSAT)', cls: 'bg-ink text-white', unit: 'KENDALI SEMUA UNIT PLN' }
      : user?.role === 'verifikator'
      ? {
          label: 'VERIFIKATOR UNIT',
          cls: 'bg-[#FEF3C7] text-[#92400E] border border-[#D97706]',
          unit: (user?.unitName || 'UNIT PLN').toUpperCase(),
        }
      : {
          label: 'STAF PELAPOR',
          cls: 'bg-[#DCFCE7] text-[#166534] border border-[#16A34A]',
          unit: (user?.unitName || 'UNIT PLN').toUpperCase(),
        };

  function handleLogout() {
    clearSession();
    if (onLogout) onLogout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Mobile Header */}
      <div className="md:hidden bg-card border-b border-borderDark px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-ink text-white flex items-center justify-center font-mono text-[10px] font-bold">
            PLN
          </div>
          <span className="font-mono font-bold text-xs tracking-wider">PLN.KONTROL</span>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen((v) => !v)}
          className="p-1.5 border border-borderDark text-ink"
        >
          <Menu className="w-4 h-4" />
        </button>
      </div>

      {/* Left Sidebar */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-40 h-screen w-[250px] bg-card border-r border-borderDark flex flex-col justify-between transform transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div>
          <div className="p-4 border-b border-borderDark">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 bg-ink text-white flex items-center justify-center font-mono text-[10px] font-bold">
                PLN
              </div>
              <div>
                <div className="font-mono font-bold text-xs tracking-wider text-ink">PLN.KONTROL</div>
                <div className="font-mono text-[10px] text-secondary">PT PLN (PERSERO)</div>
              </div>
            </div>
            <div
              className={`mt-3 font-mono text-[10px] font-bold uppercase tracking-widest px-2 py-1 text-center ${roleBadge.cls}`}
            >
              {roleBadge.label}
            </div>
            <div className="mt-1.5 font-mono text-[10px] text-secondary text-center border border-line bg-paper py-0.5 px-2 truncate">
              {roleBadge.unit}
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-ink text-white'
                        : 'text-ink hover:bg-paper border border-transparent hover:border-line'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge !== null && (
                        <span
                          className={`font-mono text-[10px] px-1.5 py-0.5 ${
                            item.badgeAccent
                              ? 'bg-crimson text-white'
                              : isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-paper border border-line text-secondary'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-3.5 border-t border-line bg-paper">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-ink text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
              {getInitials(user?.name)}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-xs font-bold text-ink truncate">{user?.name}</div>
              <div className="font-mono text-[10px] text-secondary truncate">@{user?.username}</div>
            </div>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-ink/40 z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-card border-b border-borderDark px-4 md:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="min-w-0">
            <div className="font-mono text-[10px] uppercase tracking-widest text-secondary">
              {breadcrumb}
            </div>
            <h1 className="text-sm md:text-base font-bold text-ink truncate leading-tight">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline font-mono text-[10px] px-2.5 py-1 bg-paper border border-line text-secondary">
              {user?.unitCode ? `${user.unitCode} • ` : ''}
              {user?.name}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              title="Keluar ke Halaman Login"
              className="flex items-center gap-1.5 px-2.5 py-1.5 border border-line hover:border-crimson hover:text-crimson bg-paper text-secondary font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer"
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
