import React from 'react';
import { Outlet, Link } from 'react-router-dom';
import { useTheme } from '../providers/ThemeProvider';
import { Sun, Moon } from 'lucide-react';

export const AuthLayout: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div
      className={`min-h-screen flex flex-col justify-between transition-colors duration-200 ${
        isDark
          ? 'dark bg-[#09090b] text-zinc-100 selection:bg-zinc-800 selection:text-white'
          : 'bg-[#F4F5F7] text-[#0F1011] selection:bg-zinc-200 selection:text-zinc-900'
      }`}
    >
      {/* Minimal Top Bar */}
      <header className="w-full px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link
            to="/auth/login"
            className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 rounded-md"
          >
            <span
              className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                isDark
                  ? 'bg-zinc-900 border-zinc-800 text-white'
                  : 'bg-white border-[#D0D6E0] text-zinc-900 shadow-[0_1px_2px_rgba(15,16,17,0.05)]'
              }`}
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </span>
            <span>NexTrack</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            className={`p-2 rounded-lg border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 ${
              isDark
                ? 'border-zinc-800 bg-zinc-900/70 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100'
                : 'border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900'
            }`}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Centered Auth Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <Outlet />
      </main>

      {/* Minimal Footer */}
      <footer className="w-full px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-center text-xs text-zinc-500">
          <span>© {new Date().getFullYear()} NexTrack</span>
        </div>
      </footer>
    </div>
  );
};
