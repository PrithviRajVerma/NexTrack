import React, { useState, useRef, useEffect } from 'react';
import { 
  Kanban, 
  Sun, 
  Moon, 
  Bell, 
  ChevronDown, 
  Check, 
  Building2, 
  Folder, 
  ListTodo, 
  Menu, 
  X, 
  FolderGit2, 
  Users, 
  GitFork,
  Plus,
  FolderPlus,
  LogOut,
  User as UserIcon,
  Camera,
  ShieldCheck
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from '@/services/api/endpoints';
import { HealthResponse } from '@/types/api';
import { useLocation, useNavigate } from 'react-router-dom';
import { NotificationDrawer, useNotifications } from '@/features/notification';
import { useProject, projectStore } from '@/store/projectStore';
import { useAuth, authStore } from '@/store/authStore';
import { authApi } from '@/features/auth/services/authApi';
import { AvatarCropModal } from './AvatarCropModal';
import { LinkedIdentitiesModal } from './LinkedIdentitiesModal';

interface HeaderProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

export const Header: React.FC<HeaderProps> = ({ isDark, onToggleTheme }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isWorkspaceMenuOpen, setIsWorkspaceMenuOpen] = useState(false);
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isLinkedIdentitiesOpen, setIsLinkedIdentitiesOpen] = useState(false);
  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsSlug, setNewWsSlug] = useState('');
  const [isWsSlugManual, setIsWsSlugManual] = useState(false);
  const [isCreatingWs, setIsCreatingWs] = useState(false);
  const [createWsError, setCreateWsError] = useState<string | null>(null);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [newPrjName, setNewPrjName] = useState('');
  const [newPrjKey, setNewPrjKey] = useState('');
  const [newPrjDesc, setNewPrjDesc] = useState('');
  const [isCreatingPrj, setIsCreatingPrj] = useState(false);
  const [createPrjError, setCreatePrjError] = useState<string | null>(null);

  const workspaceRef = useRef<HTMLDivElement>(null);
  const projectRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);

  const {
    workspaces,
    projects,
    currentWorkspace,
    currentProject,
    setWorkspace,
    setProject,
  } = useProject();

  const { user, logout } = useAuth();

  useEffect(() => {
    setAvatarError(false);
  }, [user?.avatarUrl]);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (avatarInputRef.current) {
      avatarInputRef.current.value = '';
    }
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('Please select an image smaller than 10 MB.');
      return;
    }
    setIsUserMenuOpen(false);
    setPendingAvatarFile(file);
  };

  const handleConfirmCroppedAvatar = async (croppedFile: File) => {
    setIsUploadingAvatar(true);
    try {
      const updatedUser = await authApi.uploadAvatar(croppedFile);
      authStore.setUser(updatedUser);
      setAvatarError(false);
      setPendingAvatarFile(null);
    } catch (err: any) {
      alert(err?.message || 'Failed to upload profile picture.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (workspaceRef.current && !workspaceRef.current.contains(e.target as Node)) {
        setIsWorkspaceMenuOpen(false);
      }
      if (projectRef.current && !projectRef.current.contains(e.target as Node)) {
        setIsProjectMenuOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Notifications unread counter
  const { data: notificationData } = useNotifications(0, 1);
  const unreadCount = notificationData?.unreadCount ?? 0;

  // Health Query to verify backend connection
  const { data: health, isLoading } = useQuery<HealthResponse>({
    queryKey: ['backend-health'],
    queryFn: async () => {
      const res = await apiClient.get<HealthResponse>(ENDPOINTS.HEALTH, { baseURL: '' });
      return res.data;
    },
    retry: 1,
    refetchInterval: 10000,
  });

  const invalidateProjectQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['board'] });
    queryClient.invalidateQueries({ queryKey: ['project-development-overview'] });
    queryClient.invalidateQueries({ queryKey: ['project-members'] });
    queryClient.invalidateQueries({ queryKey: ['workspace-members'] });
    queryClient.invalidateQueries({ queryKey: ['project-repositories'] });
    queryClient.invalidateQueries({ queryKey: ['github-installations'] });
  };

  const handleSelectWorkspace = (ws: typeof currentWorkspace) => {
    setWorkspace(ws);
    setIsWorkspaceMenuOpen(false);
    invalidateProjectQueries();
  };

  const handleSelectProject = (prj: typeof currentProject) => {
    setProject(prj);
    setIsProjectMenuOpen(false);
    invalidateProjectQueries();
  };

  const handleCreateWorkspaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;

    setIsCreatingWs(true);
    setCreateWsError(null);
    try {
      const slug =
        newWsSlug.trim() ||
        newWsName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');

      await projectStore.createWorkspace(newWsName.trim(), slug);
      setIsCreateWorkspaceOpen(false);
      setNewWsName('');
      setNewWsSlug('');
      setIsWsSlugManual(false);
      invalidateProjectQueries();
    } catch (err: any) {
      setCreateWsError(err?.message || 'Failed to create workspace.');
    } finally {
      setIsCreatingWs(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/auth/login');
  };

  const handleCreateProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrjName.trim() || !newPrjKey.trim()) return;

    setIsCreatingPrj(true);
    setCreatePrjError(null);
    try {
      await projectStore.createProject(
        currentWorkspace.id,
        newPrjName.trim(),
        newPrjKey.trim().toUpperCase(),
        newPrjDesc.trim() || undefined
      );
      setIsCreateProjectOpen(false);
      setNewPrjName('');
      setNewPrjKey('');
      setNewPrjDesc('');
      invalidateProjectQueries();
    } catch (err: any) {
      setCreatePrjError(err?.message || 'Failed to create project.');
    } finally {
      setIsCreatingPrj(false);
    }
  };

  // Projects filtered by current workspace
  const workspaceProjects = projects.filter((p) => p.workspaceId === currentWorkspace.id);

  const mobileNavLinks = [
    { label: 'Kanban Board', path: '/', icon: Kanban },
    { label: 'Sprint Backlog', path: '/backlog', icon: ListTodo },
    { label: 'Code & Telemetry', path: '/development', icon: FolderGit2 },
    { label: 'Team & Members', path: '/settings/members', icon: Users },
    { label: 'GitHub Integrations', path: '/settings/integrations', icon: GitFork },
  ];

  return (
    <>
    <header className="border-b border-[#D0D6E0] dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/60 backdrop-blur sticky top-0 z-50 px-6 py-3 flex items-center justify-between shadow-[0_1px_2px_rgba(15,16,17,0.04)] dark:shadow-none">
      <div className="flex items-center gap-4">
        {/* Mobile Menu Toggle Button */}
        <button
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="md:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          aria-label="Toggle navigation menu"
        >
          {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        {/* Logo */}
        <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => navigate('/')}>
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-brand-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-brand-500/20 text-white font-bold text-sm">
            NT
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white">NexTrack</span>
            </div>
          </div>
        </div>

        <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

        {/* Dynamic Workspace & Project Switcher */}
        <div className="hidden sm:flex items-center gap-2 text-xs">
          {/* Workspace Dropdown */}
          <div className="relative" ref={workspaceRef}>
            <button
              onClick={() => {
                setIsWorkspaceMenuOpen(!isWorkspaceMenuOpen);
                setIsProjectMenuOpen(false);
              }}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium transition-colors"
              title="Switch Workspace"
            >
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              <span>{currentWorkspace.name}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {isWorkspaceMenuOpen && (
              <div className="absolute left-0 mt-1 w-56 rounded-lg bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 py-1.5 z-50 animate-in fade-in zoom-in-95">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  Select Workspace
                </div>
                {workspaces.map((ws) => (
                  <button
                    key={ws.id}
                    onClick={() => handleSelectWorkspace(ws)}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span className={ws.id === currentWorkspace.id ? 'font-semibold text-brand-600 dark:text-brand-400' : 'text-slate-700 dark:text-slate-300'}>
                        {ws.name}
                      </span>
                    </div>
                    {ws.id === currentWorkspace.id && <Check className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />}
                  </button>
                ))}
                <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => {
                      setIsWorkspaceMenuOpen(false);
                      setIsCreateWorkspaceOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-brand-600 dark:text-brand-400 font-semibold hover:bg-brand-500/10 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Workspace</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <span className="text-slate-400">/</span>

          {/* Project Dropdown */}
          <div className="relative" ref={projectRef}>
            <button
              onClick={() => {
                setIsProjectMenuOpen(!isProjectMenuOpen);
                setIsWorkspaceMenuOpen(false);
              }}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold transition-colors"
              title="Switch Project"
            >
              <span className="font-mono text-[10px] text-brand-600 dark:text-brand-400 bg-brand-500/10 px-1.5 py-0.5 rounded font-bold">
                {currentProject.projectKey}
              </span>
              <span>{currentProject.name}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {isProjectMenuOpen && (
              <div className="absolute left-0 mt-1 w-64 rounded-lg bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 py-1.5 z-50 animate-in fade-in zoom-in-95">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  Projects in {currentWorkspace.name}
                </div>
                {workspaceProjects.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleSelectProject(p)}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Folder className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-brand-600 dark:text-brand-400 font-bold">
                        {p.projectKey}
                      </span>
                      <span className={p.id === currentProject.id ? 'font-semibold text-brand-600 dark:text-brand-400' : 'text-slate-700 dark:text-slate-300'}>
                        {p.name}
                      </span>
                    </div>
                    {p.id === currentProject.id && <Check className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />}
                  </button>
                ))}
                <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => {
                      setIsProjectMenuOpen(false);
                      setIsCreateProjectOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-brand-600 dark:text-brand-400 font-semibold hover:bg-brand-500/10 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Project</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden md:block" />

        {/* Navigation Quick Tabs */}
        <nav className="flex items-center gap-1 text-xs">
          <button
            onClick={() => navigate('/')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
              location.pathname === '/' || location.pathname.startsWith('/board')
                ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold border border-brand-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            <span>Board</span>
          </button>

          <button
            onClick={() => navigate('/backlog')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
              location.pathname === '/backlog'
                ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold border border-brand-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ListTodo className="w-3.5 h-3.5" />
            <span>Backlog</span>
          </button>

          <button
            onClick={() => navigate('/development')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
              location.pathname === '/development'
                ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold border border-brand-500/20'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            <span>Development</span>
          </button>
        </nav>
      </div>

      {/* Right Header Status & Controls */}
      <div className="flex items-center gap-3">
        {/* Backend Status Badge */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border bg-white dark:bg-slate-900/80 border-[#D0D6E0] dark:border-slate-800 shadow-[0_1px_2px_rgba(15,16,17,0.03)] dark:shadow-none">
          <span 
            className={`w-2 h-2 rounded-full ${
              isLoading 
                ? 'bg-amber-400 animate-pulse' 
                : (health?.status === 'UP' ? 'bg-emerald-400 shadow-sm shadow-emerald-400/50' : 'bg-rose-400')
            }`} 
          />
          <span className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">
            {isLoading ? 'Checking...' : (health?.status === 'UP' ? 'LIVE' : 'OFFLINE')}
          </span>
        </div>

        {/* Notifications Button */}
        <button
          onClick={() => setIsNotificationOpen(true)}
          className="relative p-2 rounded-lg border border-[#D0D6E0] hover:border-[#BAC2DE] dark:border-slate-800 bg-white dark:bg-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-[0_1px_2px_rgba(15,16,17,0.04)] dark:shadow-none transition-colors"
          title="Notifications"
          aria-label="Notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-brand-500 text-[9px] font-mono font-bold text-white shadow-xs">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {/* Theme Toggle Button */}
        <button
          onClick={onToggleTheme}
          className="p-2 rounded-lg border border-[#D0D6E0] hover:border-[#BAC2DE] dark:border-slate-800 bg-white dark:bg-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-[0_1px_2px_rgba(15,16,17,0.04)] dark:shadow-none transition-colors"
          title="Toggle Theme"
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
        </button>

        {/* User Profile & Menu */}
        <div className="relative pl-2 border-l border-slate-200 dark:border-slate-800" ref={userMenuRef}>
          <button
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="flex items-center gap-2 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="User Profile Menu"
          >
            {user?.avatarUrl && !avatarError ? (
              <img
                src={user.avatarUrl}
                alt={user.displayName || 'Profile'}
                onError={() => setAvatarError(true)}
                className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shadow-xs"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-indigo-600 text-white font-semibold text-xs flex items-center justify-center shadow-xs">
                {user?.displayName ? user.displayName.charAt(0).toUpperCase() : '?'}
              </div>
            )}
            <div className="hidden xl:block text-left text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200 block truncate max-w-[100px]">
                {user?.displayName || 'Account'}
              </span>
            </div>
            <ChevronDown className="w-3 h-3 text-slate-400 hidden sm:block" />
          </button>

          {isUserMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 py-2 z-50 animate-in fade-in zoom-in-95">
              <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800">
                <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                  {user?.displayName || 'Account'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user?.email || ''}
                </div>
                <div className="mt-1 inline-block text-[9px] font-mono font-bold bg-brand-500/10 text-brand-600 dark:text-brand-400 px-1.5 py-0.2 rounded">
                  WORKSPACE_ADMIN
                </div>
              </div>

              <div className="p-1 space-y-0.5">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/gif"
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
                <button
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={isUploadingAvatar}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5 text-slate-400" />
                  <span>{isUploadingAvatar ? 'Uploading...' : 'Change Profile Picture'}</span>
                </button>

                <button
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setIsLinkedIdentitiesOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Linked SSO Accounts</span>
                </button>

                <button
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    navigate('/auth/login');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                  <span>Switch Account / Sign In</span>
                </button>

                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors font-medium"
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-500" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>

      {/* Create Workspace Modal */}
      {isCreateWorkspaceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-brand-500" />
                <span>Create New Workspace</span>
              </h3>
              <button
                onClick={() => setIsCreateWorkspaceOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Workspaces isolate projects, teams, GitHub integrations, and issue namespaces.
            </p>

            <form onSubmit={handleCreateWorkspaceSubmit} className="space-y-4 text-xs">
              {createWsError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
                  {createWsError}
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Workspace Name
                </label>
                <input
                  type="text"
                  required
                  value={newWsName}
                  onChange={(e) => {
                    const value = e.target.value;
                    setNewWsName(value);
                    if (!isWsSlugManual) {
                      setNewWsSlug(
                        value
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '-')
                          .replace(/(^-|-$)/g, '')
                      );
                    }
                  }}
                  placeholder="e.g. Acme Innovations"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Workspace URL Slug
                </label>
                <input
                  type="text"
                  required
                  value={newWsSlug}
                  onChange={(e) => {
                    setIsWsSlugManual(e.target.value.length > 0);
                    setNewWsSlug(e.target.value);
                  }}
                  placeholder="e.g. acme-innovations"
                  className="w-full font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateWorkspaceOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newWsName.trim() || isCreatingWs}
                  className="px-4 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold shadow-xs transition-colors"
                >
                  {isCreatingWs ? 'Creating...' : 'Create Workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {isCreateProjectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-brand-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Create Project in {currentWorkspace.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateProjectOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateProjectSubmit} className="space-y-4 text-xs">
              {createPrjError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
                  {createPrjError}
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Project Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newPrjName}
                  onChange={(e) => {
                    const name = e.target.value;
                    setNewPrjName(name);
                    if (!newPrjKey || newPrjKey === newPrjName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()) {
                      setNewPrjKey(name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase());
                    }
                  }}
                  placeholder="e.g. Core Engine"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Project Key <span className="text-rose-500">*</span>
                  <span className="text-[10px] text-slate-400 ml-1 font-normal">(2-10 uppercase alphanumeric, e.g. NEX, CORE)</span>
                </label>
                <input
                  type="text"
                  required
                  pattern="^[A-Za-z][A-Za-z0-9]{1,9}$"
                  maxLength={10}
                  value={newPrjKey}
                  onChange={(e) => setNewPrjKey(e.target.value.toUpperCase())}
                  placeholder="e.g. CORE"
                  className="w-full font-mono uppercase bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newPrjDesc}
                  onChange={(e) => setNewPrjDesc(e.target.value)}
                  placeholder="Brief summary of project scope..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateProjectOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newPrjName.trim() || !newPrjKey.trim() || isCreatingPrj}
                  className="px-4 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold shadow-xs transition-colors"
                >
                  {isCreatingPrj ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Slide-down Navigation Panel */}
      {isMobileMenuOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-4 shadow-2xl z-50 space-y-4 animate-in slide-in-from-top-2 duration-150">
          {/* Mobile Context Switcher */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Active Context
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Workspace:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{currentWorkspace.name}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Project:</span>
              <span className="font-mono font-bold text-brand-600 dark:text-brand-400 bg-brand-500/10 px-2 py-0.5 rounded">
                {currentProject.projectKey} — {currentProject.name}
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="space-y-1">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Navigation
            </div>
            {mobileNavLinks.map((link) => {
              const Icon = link.icon;
              const isActive =
                link.path === '/'
                  ? location.pathname === '/' || location.pathname === '/board'
                  : location.pathname === link.path;
              return (
                <button
                  key={link.label}
                  onClick={() => {
                    navigate(link.path);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold border border-brand-500/20'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{link.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <NotificationDrawer 
        isOpen={isNotificationOpen} 
        onClose={() => setIsNotificationOpen(false)} 
      />

      <AvatarCropModal
        file={pendingAvatarFile}
        isOpen={Boolean(pendingAvatarFile)}
        isUploading={isUploadingAvatar}
        onClose={() => setPendingAvatarFile(null)}
        onConfirm={handleConfirmCroppedAvatar}
      />

      <LinkedIdentitiesModal
        isOpen={isLinkedIdentitiesOpen}
        onClose={() => setIsLinkedIdentitiesOpen(false)}
      />
    </>
  );
};
