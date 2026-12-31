import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './style.css';
import { ToastProvider } from './lib/alert';
import { getStoredUser } from './lib/api/http';
import RouteGuard from './components/auth/RouteGuard';
import UserLogin from './components/auth/UserLogin';
import SilinkDashboard from './components/silink/SilinkDashboard';
import ComplianceMatrixPage from './components/silink/ComplianceMatrixPage';
import NeracaLimbahPage from './components/silink/NeracaLimbahPage';
import ChecklistTPSPage from './components/silink/ChecklistTPSPage';
import OtherCompliancePage from './components/silink/OtherCompliancePage';
import MasterUnits from './components/master/MasterUnits';
import MasterAccounts from './components/master/MasterAccounts';

// Laporan yang cukup diunggah sekali per tahun: [kunci di database, judul kolom]
const DOKUMEN_LINGKUNGAN = [['TAHUNAN', 'Dokumen Lingkungan']];
const DOKUMEN_RKL_RPL = [
  ['LAPORAN', 'Laporan RKL RPL'],
  ['BAST', 'BAST Laporan Ke Dinas Terkait'],
];

function App() {
  const [user, setUser] = useState(() => getStoredUser());

  const handleLogin = (loggedUser) => setUser(loggedUser);
  const handleLogout = () => setUser(null);

  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              user ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <UserLogin onLoginSuccess={handleLogin} />
              )
            }
          />

          <Route
            path="/dashboard"
            element={
              <RouteGuard>
                <SilinkDashboard user={user} onLogout={handleLogout} />
              </RouteGuard>
            }
          />

          <Route
            path="/dokumen-lingkungan"
            element={
              <RouteGuard>
                <ComplianceMatrixPage
                  user={user}
                  category="dokumen_lingkungan"
                  breadcrumbLabel="Dokumen Lingkungan"
                  title="Dashboard Dokumen Lingkungan"
                  tableTitle="Dokumen Lingkungan"
                  documents={DOKUMEN_LINGKUNGAN}
                  customDocuments
                  description="Pemantauan kewajiban unggah Dokumen Lingkungan (AMDAL / UKL-UPL / SPPL) masing-masing unit, satu kali per tahun."
                  onLogout={handleLogout}
                />
              </RouteGuard>
            }
          />

          <Route
            path="/laporan/rkl-rpl"
            element={
              <RouteGuard>
                <ComplianceMatrixPage
                  user={user}
                  category="rkl_rpl"
                  breadcrumbLabel="Laporan RKL RPL"
                  title="Dashboard Laporan RKL-RPL"
                  tableTitle="Monitoring Laporan RKL RPL"
                  documents={DOKUMEN_RKL_RPL}
                  withDuration
                  description="Pemantauan unggahan Laporan RKL RPL dan BAST ke dinas terkait, sesuai durasi tiap unit (triwulan, semester, atau tahunan)."
                  onLogout={handleLogout}
                />
              </RouteGuard>
            }
          />

          <Route
            path="/laporan/neraca-limbah"
            element={
              <RouteGuard>
                <NeracaLimbahPage user={user} onLogout={handleLogout} />
              </RouteGuard>
            }
          />

          <Route
            path="/laporan/sampah-b3"
            element={
              <RouteGuard>
                <ComplianceMatrixPage
                  user={user}
                  category="sampah_b3"
                  breadcrumbLabel="Laporan Sampah B3 dan Non B3"
                  title="Dashboard Laporan Sampah B3 dan Non B3"
                  description="Pemantauan pelaporan pengelolaan sampah B3 dan Non B3 sesuai jadwal masing-masing unit."
                  onLogout={handleLogout}
                />
              </RouteGuard>
            }
          />

          <Route
            path="/laporan/audit-energi"
            element={
              <RouteGuard>
                <ComplianceMatrixPage
                  user={user}
                  category="audit_energi"
                  breadcrumbLabel="Laporan Audit Energi"
                  title="Dashboard Laporan Audit Energi"
                  description="Pemantauan pelaporan Audit Energi sesuai periode dan tenggat masing-masing unit."
                  onLogout={handleLogout}
                />
              </RouteGuard>
            }
          />

          <Route
            path="/laporan/checklist-tps"
            element={
              <RouteGuard>
                <ChecklistTPSPage user={user} onLogout={handleLogout} />
              </RouteGuard>
            }
          />

          <Route
            path="/laporan/lainnya"
            element={
              <RouteGuard>
                <OtherCompliancePage user={user} onLogout={handleLogout} />
              </RouteGuard>
            }
          />

          <Route
            path="/pengaturan/unit"
            element={
              <RouteGuard>
                <MasterUnits user={user} onLogout={handleLogout} />
              </RouteGuard>
            }
          />

          <Route
            path="/pengaturan/akun"
            element={
              <RouteGuard allowedRoles={['master']}>
                <MasterAccounts user={user} onLogout={handleLogout} />
              </RouteGuard>
            }
          />

          <Route
            path="*"
            element={<Navigate to={user ? '/dashboard' : '/login'} replace />}
          />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
