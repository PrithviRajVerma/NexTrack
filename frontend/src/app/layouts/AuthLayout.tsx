import React from 'react';
import { Outlet } from 'react-router-dom';
import { useTheme } from '../providers/ThemeProvider';
import { Sun, Moon } from 'lucide-react';

export const AuthLayout: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[#070a10] text-[#cbd5e1] flex flex-col justify-between relative selection:bg-slate-700 selection:text-white">
      {/* Subtle Radial Dot Texture */}
      <div 
        className="fixed inset-0 pointer-events-none z-0" 
        style={{
          backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px)',
          backgroundSize: '24px 24px'
        }}
      />

      {/* Enterprise Header */}
      <header className="relative z-10 w-full border-b border-[#182232] bg-[#070a10]/90 backdrop-blur-md px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            {/* Minimalist Monochrome Glyph */}
            <div className="w-8 h-8 rounded-lg bg-[#141d2e] border border-[#1f2b3e] flex items-center justify-center text-slate-200 shadow-sm">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-white">NexTrack</span>
              <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border border-[#1f2b3e] bg-[#0e1624] text-[#94a3b8]">
                Enterprise
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-4 text-xs text-[#94a3b8]">
            <div className="hidden sm:flex items-center gap-1.5 font-mono text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              <span>v4.18.0-mono</span>
            </div>
            <span className="hidden sm:inline text-[#1f2b3e]">|</span>
            <button
              onClick={toggleTheme}
              className="p-1.5 rounded-lg border border-[#1f2b3e] bg-[#0e1624] hover:bg-[#141d2e] text-slate-400 hover:text-white transition-colors"
              title="Toggle theme"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-300" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Form Center Outlet */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-12">
        <Outlet />
      </main>

      {/* Enterprise Footer */}
      <footer className="relative z-10 w-full border-t border-[#182232] bg-[#070a10] px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748b]">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80" />
            <span>© 2026 NexTrack Technologies Inc. Systems Operational.</span>
          </div>
          <div className="flex items-center space-x-5 text-[11px]">
            <span className="text-[#94a3b8]">Security Policy</span>
            <span className="text-[#94a3b8]">Privacy</span>
            <span className="text-[#94a3b8]">Compliance Audit</span>
            <span className="font-mono text-slate-400">99.99% Uptime</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
