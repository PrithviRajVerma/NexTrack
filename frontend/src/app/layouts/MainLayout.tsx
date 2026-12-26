import React, { useEffect, useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { Sidebar } from '@/components/common/Sidebar';
import { useTheme } from '../providers/ThemeProvider';
import { authStore, useAuth } from '@/store/authStore';
import { projectStore } from '@/store/projectStore';

export const MainLayout: React.FC = () => {
  const { isDark } = useTheme();
  const { isAuthenticated } = useAuth();
  const [authChecked, setAuthChecked] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const init = async () => {
      await authStore.initAuth();
      if (!active) return;
      setAuthChecked(true);
      if (authStore.getState().isAuthenticated) {
        await projectStore.fetchWorkspacesAndProjects();
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  if (!authChecked) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center ${
          isDark ? 'dark bg-[#0C0F15] text-[#99A3B5]' : 'bg-[#F8FAFC] text-slate-500'
        } text-sm`}
      >
        Loading...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth/login" replace />;
  }

  return (
    <div
      className={`h-screen overflow-hidden flex flex-col md:flex-row ${
        isDark ? 'dark bg-[#0C0F15] text-[#E7EAF0]' : 'bg-[#F8FAFC] text-[#0F172A]'
      } transition-colors duration-200`}
    >
      {/* Mobile Top Strip */}
      <div className="md:hidden h-12 px-4 border-b border-slate-200 dark:border-[#222935] bg-white dark:bg-[#10141C] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsMobileSidebarOpen(true)}
            className="p-1.5 rounded-lg text-slate-600 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#161B25]"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="w-6 h-6 rounded-[6px] bg-[#5457CD] text-white font-bold text-[11px] flex items-center justify-center">
            NT
          </div>
          <span className="font-bold text-sm">NexTrack</span>
        </div>
      </div>

      <Sidebar
        mobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
};
