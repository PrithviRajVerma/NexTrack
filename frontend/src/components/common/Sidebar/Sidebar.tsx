import React from 'react';
import { Kanban, Users, FolderGit2, ListTodo, GitFork } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useProject } from '@/store/projectStore';

export const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentProject, currentWorkspace } = useProject();

  const primaryLinks = [
    { label: 'Kanban Board', path: '/', icon: Kanban },
    { label: 'Sprint Backlog', path: '/backlog', icon: ListTodo },
    { label: 'Code & Telemetry', path: '/development', icon: FolderGit2 },
  ];

  const settingsLinks = [
    { label: 'Team & Members', path: '/settings/members', icon: Users },
    { label: 'GitHub Integrations', path: '/settings/integrations', icon: GitFork },
  ];

  return (
    <aside className="w-60 border-r border-[#D0D6E0] dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 hidden md:flex flex-col justify-between shrink-0">
      <div className="space-y-6">
        {/* Primary Views */}
        <div className="space-y-1">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Project Views
          </div>
          {primaryLinks.map((link) => {
            const Icon = link.icon;
            const isActive =
              link.path === '/'
                ? location.pathname === '/' || location.pathname === '/board'
                : location.pathname === link.path;
            return (
              <button
                key={link.label}
                onClick={() => navigate(link.path)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold border border-brand-500/20 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{link.label}</span>
              </button>
            );
          })}
        </div>

        {/* Administration / Settings */}
        <div className="space-y-1">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Project Settings
          </div>
          {settingsLinks.map((link) => {
            const Icon = link.icon;
            const isActive = location.pathname === link.path;
            return (
              <button
                key={link.label}
                onClick={() => navigate(link.path)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold border border-brand-500/20 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{link.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Project Footer Widget */}
      <div className="p-3 rounded-xl bg-[#F4F5F7] dark:bg-slate-800/50 border border-[#D0D6E0] dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1 shadow-[0_1px_2px_rgba(15,16,17,0.03)] dark:shadow-none">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
            {currentProject.name}
          </span>
          <span className="font-mono text-[9px] bg-brand-500/10 text-brand-600 dark:text-brand-400 px-1.5 py-0.2 rounded font-bold">
            {currentProject.projectKey}
          </span>
        </div>
        <div className="text-[10px] text-slate-400 truncate">
          {currentWorkspace.name}
        </div>
      </div>
    </aside>
  );
};
