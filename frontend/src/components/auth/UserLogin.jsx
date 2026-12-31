import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { loginApi } from '../../lib/api/authApi';
import { setSession } from '../../lib/api/http';
import { getRoleHomePath } from '../../lib/format';
import { useToast } from '../../lib/alert';

export default function UserLogin({ onLoginSuccess }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Username dan kata sandi wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const data = await loginApi(username.trim(), password);
      setSession(data.token, data.user);
      if (onLoginSuccess) onLoginSuccess(data.user);
      showToast(`Selamat datang, ${data.user.username}.`);
      navigate(getRoleHomePath(data.user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Username atau kata sandi belum tepat.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left Panel: Original Split-Screen Branding */}
      <div className="lg:w-[44%] bg-[#0D2B27] text-white arch-grid border-b lg:border-b-0 lg:border-r border-borderDark p-8 lg:p-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between border-b border-white/20 pb-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-[#10B981] text-[#0D2B27] flex items-center justify-center font-mono text-xs font-extrabold tracking-tighter">
                SL
              </div>
              <div>
                <div className="font-mono text-sm font-bold tracking-wider">SILINK</div>
                <div className="text-[11px] text-emerald-100/80">
                  Sistem Informasi Lingkungan dan Kepatuhan
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 lg:mt-14">
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-emerald-200/80 mb-3">
              PT PLN (PERSERO)
            </div>
            <h1 className="text-3xl lg:text-4xl font-bold tracking-tight leading-[1.15] text-white">
              Monitoring dokumen lingkungan dan kepatuhan unit PLN.
            </h1>
            <p className="mt-4 text-sm text-emerald-50/75 leading-relaxed max-w-md">
              Satu portal untuk memantau jadwal pelaporan RKL-RPL, neraca limbah B3, sampah B3 &amp; Non B3, audit energi, checklist TPS LB3, dan laporan kepatuhan lainnya.
            </p>
          </div>
        </div>

        <div className="mt-10 pt-5 border-t border-white/20 font-mono text-[11px] text-emerald-100/70">
          SILINK — Sistem Informasi Lingkungan dan Kepatuhan
        </div>
      </div>

      {/* Right Panel: Original Split-Screen Form */}
      <div className="lg:w-[56%] bg-paper flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="bg-card border border-borderDark p-6 sm:p-8">
            <div className="border-b border-line pb-3.5 mb-5">
              <div className="font-mono text-[11px] uppercase tracking-widest text-[#0F766E] font-semibold">
                SILINK • SISTEM INFORMASI LINGKUNGAN DAN KEPATUHAN
              </div>
              <h2 className="text-xl font-bold text-ink mt-1">Masuk ke Portal</h2>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                >
                  Username
                </label>
                <input
                  type="text"
                  id="login-username"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username"
                  className="w-full px-3 py-2.5 text-sm bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none font-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                >
                  Kata Sandi
                </label>
                <input
                  type="password"
                  id="login-password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full px-3 py-2.5 text-sm bg-paper border border-line focus:border-borderDark focus:bg-white focus:outline-none font-mono"
                />
              </div>

              {error && (
                <div className="p-3 bg-[#FEE2E2] border border-crimson text-[#991B1B] text-xs font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#0D2B27] hover:bg-[#14433D] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-widest py-3 px-4 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{loading ? 'Memproses...' : 'Masuk ke Portal'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
