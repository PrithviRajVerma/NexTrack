import React, { useEffect, useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { Header } from '@/components/common/Header';
import { Sidebar } from '@/components/common/Sidebar';
import { useTheme } from '../providers/ThemeProvider';
import { authStore, useAuth } from '@/store/authStore';
import { projectStore } from '@/store/projectStore';

export const MainLayout: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();
  const { isAuthenticated } = useAuth();
  const [authChecked, setAuthChecked] = useState(false);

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
      <div className={`min-h-screen flex items-center justify-center ${isDark ? 'dark bg-slate-950 text-slate-400' : 'bg-slate-50 text-slate-500'} text-sm`}>
        Loading...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth/login" replace />;
  }

  return (
    <div className={`min-h-screen flex flex-col ${isDark ? 'dark bg-slate-950 text-slate-100' : 'bg-[#F4F5F7] text-[#0F1011]'} transition-colors duration-200`}>
      <Header isDark={isDark} onToggleTheme={toggleTheme} />
      <div className="flex-1 flex min-h-0">
        <Sidebar />
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
          <Outlet />
        </div>
      </div>
    </div>
  );
};
