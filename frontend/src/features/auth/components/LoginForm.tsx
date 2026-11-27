import React, { useState } from 'react';
import { authApi } from '../services/authApi';
import { useAuth } from '@/store/authStore';
import { useNavigate } from 'react-router-dom';
import { 
  Github, 
  Mail, 
  Lock, 
  User, 
  LogIn, 
  UserPlus, 
  Eye, 
  EyeOff, 
  ShieldCheck, 
  ArrowRight,
  AlertCircle
} from 'lucide-react';

export const LoginForm: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { setAuth } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    if (mode === 'register' && !displayName.trim()) return;

    try {
      setIsLoading(true);
      setError(null);
      const res =
        mode === 'login'
          ? await authApi.login({ email, password })
          : await authApi.register({ email, displayName: displayName.trim(), password });

      setAuth(res.user, res.accessToken);
      navigate('/');
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          (mode === 'login' ? 'Invalid corporate email or authentication key' : 'Registration failed. Email may already be registered.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handlePersonaSelect = (personaEmail: string) => {
    setEmail(personaEmail);
    setPassword('Password123!');
    setError(null);
  };

  return (
    <div className="w-full max-w-md">
      {/* Primary Card */}
      <div className="bg-[#0e1624] border border-[#1f2b3e] rounded-2xl shadow-2xl p-6 sm:p-8 backdrop-blur-xl relative">
        {/* Card Header */}
        <div className="space-y-2 mb-6">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-widest text-[#64748b]">
              Identity & Access Management
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#94a3b8] bg-[#070a10] px-2 py-0.5 rounded border border-[#1f2b3e]">
              <ShieldCheck className="w-3 h-3 text-slate-300" />
              <span>TLS 1.3</span>
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#f1f5f9]">
            {mode === 'login' ? 'Sign in to NexTrack' : 'Register New Account'}
          </h2>
          <p className="text-xs text-[#94a3b8] leading-relaxed">
            {mode === 'login'
              ? 'Authenticate to access high-throughput issue telemetry and workspace boards.'
              : 'Provision a new operator profile with zero-trust RBAC access control.'}
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex bg-[#070a10] border border-[#1f2b3e] rounded-lg p-1 text-xs font-medium mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-1.5 rounded-md flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mode === 'login'
                ? 'bg-[#141d2e] text-[#f1f5f9] border border-[#1f2b3e] shadow-sm font-semibold'
                : 'text-[#64748b] hover:text-[#cbd5e1]'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-1.5 rounded-md flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mode === 'register'
                ? 'bg-[#141d2e] text-[#f1f5f9] border border-[#1f2b3e] shadow-sm font-semibold'
                : 'text-[#64748b] hover:text-[#cbd5e1]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Create Account</span>
          </button>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="mb-5 p-3 rounded-lg bg-rose-950/40 border border-rose-900/60 text-rose-300 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span className="leading-snug">{error}</span>
          </div>
        )}

        {/* 1-Click Quick Persona Logins (Seeded Development Profiles) */}
        {mode === 'login' && (
          <div className="mb-6 p-3 bg-[#070a10]/80 border border-[#182232] rounded-xl space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#64748b]">
              <span>Quick Sign-In (Dev Personas)</span>
              <span className="text-slate-500">pw: Password123!</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { role: 'Admin', name: 'Alice', email: 'admin@nextrack.io' },
                { role: 'Lead', name: 'Bob', email: 'lead@nextrack.io' },
                { role: 'Dev', name: 'Charlie', email: 'dev1@nextrack.io' },
              ].map((p) => (
                <button
                  key={p.email}
                  type="button"
                  onClick={() => handlePersonaSelect(p.email)}
                  className={`text-left px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer text-xs ${
                    email === p.email
                      ? 'bg-[#141d2e] border-slate-400 text-white shadow-xs'
                      : 'bg-[#0b101b] border-[#1f2b3e] hover:border-slate-500 text-[#cbd5e1]'
                  }`}
                >
                  <div className="font-medium text-[11px] truncate">{p.name}</div>
                  <div className="text-[10px] text-[#64748b] font-mono uppercase truncate">{p.role}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* SSO Providers (Monochrome) */}
        <div className="grid grid-cols-2 gap-2.5 mb-5">
          <a
            href="/oauth2/authorization/github"
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#070a10] hover:bg-[#141d2e] text-[#cbd5e1] hover:text-white border border-[#1f2b3e] transition-colors"
          >
            <Github className="w-4 h-4 text-slate-300" />
            <span>GitHub SSO</span>
          </a>
          <a
            href="/oauth2/authorization/google"
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#070a10] hover:bg-[#141d2e] text-[#cbd5e1] hover:text-white border border-[#1f2b3e] transition-colors"
          >
            <svg className="w-4 h-4 fill-current text-slate-300" viewBox="0 0 24 24">
              <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" />
            </svg>
            <span>Google SSO</span>
          </a>
        </div>

        {/* Divider */}
        <div className="relative flex items-center justify-center mb-5">
          <div className="w-full border-t border-[#182232]" />
          <span className="bg-[#0e1624] px-2.5 text-[10px] font-mono uppercase tracking-wider text-[#64748b] absolute">
            Or corporate credentials
          </span>
        </div>

        {/* Credentials Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
                Full Legal Name
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#64748b]">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alice Cooper"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#070a10] border border-[#1f2b3e] text-[#f1f5f9] placeholder-[#64748b] text-xs focus:outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-400 transition"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#cbd5e1] mb-1.5">
              Work Email Address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#64748b]">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@company.com"
                className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#070a10] border border-[#1f2b3e] text-[#f1f5f9] placeholder-[#64748b] text-xs focus:outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-400 transition"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[#cbd5e1]">
                Security Password
              </label>
              {mode === 'login' && (
                <span className="text-[11px] text-[#64748b] hover:text-[#94a3b8] cursor-pointer transition-colors">
                  Reset password
                </span>
              )}
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#64748b]">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-9 pr-10 py-2.5 rounded-lg bg-[#070a10] border border-[#1f2b3e] text-[#f1f5f9] placeholder-[#64748b] text-xs focus:outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-400 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#64748b] hover:text-[#cbd5e1] transition cursor-pointer"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'login' && (
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded bg-[#070a10] border-[#1f2b3e] text-slate-400 focus:ring-0 focus:ring-offset-0 w-3.5 h-3.5 cursor-pointer"
                />
                <span className="text-xs text-[#94a3b8]">Trust this hardware terminal</span>
              </label>
            </div>
          )}

          {/* Primary High-Contrast Monochrome CTA */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 py-2.5 px-4 rounded-lg bg-white hover:bg-slate-100 text-[#070a10] font-semibold text-xs tracking-wide flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? (
              <span className="inline-block w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>{mode === 'login' ? 'Authenticate Session' : 'Create Organization Account'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>

        {/* Security Compliance Micro-Bar */}
        <div className="mt-6 pt-5 border-t border-[#182232] flex items-center justify-between text-[10px] font-mono text-[#64748b]">
          <span>AES-256 GCM</span>
          <span>•</span>
          <span>SOC2 Type II</span>
          <span>•</span>
          <span>FIPS 140-3</span>
        </div>
      </div>
    </div>
  );
};
