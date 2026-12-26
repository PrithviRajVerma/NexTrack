import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Camera,
  Check,
  ChevronsUpDown,
  Folder,
  LogOut,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useProject, projectStore } from '@/store/projectStore';
import { useAuth } from '@/store/authStore';
import { useBoardUi } from '@/store/boardUiStore';
import { useTheme } from '@/app/providers/ThemeProvider';
import { authApi } from '@/features/auth/services/authApi';
import { NotificationDrawer, useNotifications } from '@/features/notification';
import { AvatarCropModal } from '@/components/common/Header/AvatarCropModal';
import { LinkedIdentitiesModal } from '@/components/common/Header/LinkedIdentitiesModal';

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen = false, onCloseMobile }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { isDark, toggleTheme } = useTheme();
  const {
    workspaces,
    projects,
    currentWorkspace,
    currentProject,
    setWorkspace,
    setProject,
  } = useProject();
  const { user, logout, setUser } = useAuth();
  const {
    simulateConflict,
    toggleSimulateConflict,
    isCreateWorkspaceOpen,
    setCreateWorkspaceOpen,
    isCreateProjectOpen,
    setCreateProjectOpen,
    isNotificationOpen,
    setNotificationOpen,
  } = useBoardUi();

  const { data: notificationData } = useNotifications(0, 1);
  const unreadCount = notificationData?.unreadCount ?? 0;

  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isLinkedIdentitiesOpen, setIsLinkedIdentitiesOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Create Workspace Modal State
  const [newWsName, setNewWsName] = useState('');
  const [newWsSlug, setNewWsSlug] = useState('');
  const [isWsSlugManual, setIsWsSlugManual] = useState(false);
  const [isCreatingWs, setIsCreatingWs] = useState(false);
  const [createWsError, setCreateWsError] = useState<string | null>(null);

  // Create Project Modal State
  const [newPrjName, setNewPrjName] = useState('');
  const [newPrjKey, setNewPrjKey] = useState('');
  const [newPrjDesc, setNewPrjDesc] = useState('');
  const [isCreatingPrj, setIsCreatingPrj] = useState(false);
  const [createPrjError, setCreatePrjError] = useState<string | null>(null);

  const switcherRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.avatarUrl]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setIsSwitcherOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const invalidateProjectQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['board'] });
    queryClient.invalidateQueries({ queryKey: ['project-development-overview'] });
    queryClient.invalidateQueries({ queryKey: ['project-members'] });
    queryClient.invalidateQueries({ queryKey: ['workspace-members'] });
    queryClient.invalidateQueries({ queryKey: ['project-repositories'] });
    queryClient.invalidateQueries({ queryKey: ['github-installations'] });
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (avatarInputRef.current) avatarInputRef.current.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('Avatar image must be smaller than 10 MB.');
      return;
    }
    setPendingAvatarFile(file);
    setIsUserMenuOpen(false);
  };

  const handleConfirmCroppedAvatar = async (croppedFile: File) => {
    setIsUploadingAvatar(true);
    try {
      const updatedUser = await authApi.uploadAvatar(croppedFile);
      setUser(updatedUser);
      setAvatarError(false);
      setPendingAvatarFile(null);
    } catch (err: any) {
      alert(err?.message || 'Failed to upload profile picture.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleCreateWorkspaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setIsCreatingWs(true);
    setCreateWsError(null);
    try {
      const slug =
        newWsSlug.trim() ||
        newWsName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      await projectStore.createWorkspace(newWsName.trim(), slug || 'workspace');
      setCreateWorkspaceOpen(false);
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

  const handleCreateProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrjName.trim() || !newPrjKey.trim() || !currentWorkspace.id) return;
    setIsCreatingPrj(true);
    setCreatePrjError(null);
    try {
      await projectStore.createProject(
        currentWorkspace.id,
        newPrjName.trim(),
        newPrjKey.trim().toUpperCase(),
        newPrjDesc.trim() || undefined
      );
      setCreateProjectOpen(false);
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

  const primaryLinks = [
    { label: 'Kanban board', path: '/' },
    { label: 'Sprint backlog', path: '/backlog' },
    { label: 'Code & telemetry', path: '/development' },
  ];

  const settingsLinks = [
    { label: 'Team & members', path: '/settings/members' },
    { label: 'GitHub integrations', path: '/settings/integrations' },
  ];

  const workspaceProjects = projects.filter((p) => p.workspaceId === currentWorkspace.id);
  const isBoardRoute = location.pathname === '/' || location.pathname.startsWith('/board');

  const sidebarContent = (
    <aside className="w-[232px] h-full shrink-0 flex flex-col gap-6 px-3 py-4 bg-white dark:bg-[#10141C] border-r border-slate-200 dark:border-[#222935] select-none">
      {/* Brand */}
      <div className="flex items-center justify-between px-2">
        <button
          type="button"
          onClick={() => {
            navigate('/');
            onCloseMobile?.();
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-7 h-7 rounded-[7px] bg-[#5457CD] flex items-center justify-center font-bold text-xs text-white">
            NT
          </div>
          <span className="font-bold text-[15px] text-slate-900 dark:text-[#E7EAF0]">NexTrack</span>
        </button>

        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden p-1 rounded-md text-slate-500 dark:text-[#99A3B5] hover:bg-slate-100 dark:hover:bg-[#161B25]"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Unified Workspace / Project Switcher */}
      <div className="relative" ref={switcherRef}>
        <button
          type="button"
          aria-label="Switch workspace or project"
          onClick={() => setIsSwitcherOpen((prev) => !prev)}
          className="w-full min-h-[52px] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A3240] bg-slate-50 dark:bg-[#161B25] hover:border-slate-300 dark:hover:border-[#394253] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span className="flex flex-col gap-0.5 min-w-0">
            <span className="text-xs text-slate-500 dark:text-[#99A3B5] truncate">
              {currentWorkspace.id ? currentWorkspace.name : 'No workspace'}
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-[#E7EAF0] truncate">
              {currentProject.id ? currentProject.name : 'No project'}
            </span>
          </span>
          <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 dark:text-[#99A3B5] shrink-0" />
        </button>

        {isSwitcherOpen && (
          <div className="absolute left-0 right-0 mt-1.5 rounded-lg bg-white dark:bg-[#161B25] border border-slate-200 dark:border-[#2A3240] shadow-2xl py-1.5 z-50 text-xs">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#8C96A8]">
              Workspaces
            </div>
            <div className="max-h-36 overflow-y-auto">
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    setWorkspace(ws);
                    invalidateProjectQueries();
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#222644] text-left"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{ws.name}</span>
                  </span>
                  {ws.id === currentWorkspace.id && <Check className="w-3.5 h-3.5 text-[#5457CD] shrink-0" />}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setIsSwitcherOpen(false);
                setCreateWorkspaceOpen(true);
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-[#5457CD] dark:text-[#A9ADFF] font-semibold hover:bg-slate-100 dark:hover:bg-[#222644]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create workspace</span>
            </button>

            {currentWorkspace.id && (
              <>
                <div className="my-1 border-t border-slate-200 dark:border-[#222935]" />
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#8C96A8]">
                  Projects
                </div>
                <div className="max-h-36 overflow-y-auto">
                  {workspaceProjects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setProject(p);
                        setIsSwitcherOpen(false);
                        invalidateProjectQueries();
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-[#222644] text-left"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-mono text-[10px] text-[#5457CD] dark:text-[#C8CBFF] font-bold">
                          {p.projectKey}
                        </span>
                        <span className="truncate">{p.name}</span>
                      </span>
                      {p.id === currentProject.id && <Check className="w-3.5 h-3.5 text-[#5457CD] shrink-0" />}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsSwitcherOpen(false);
                    setCreateProjectOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-[#5457CD] dark:text-[#A9ADFF] font-semibold hover:bg-slate-100 dark:hover:bg-[#222644]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add project</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Project" className="flex flex-col gap-0.5 flex-1 min-h-0 overflow-y-auto">
        <div className="px-2.5 pb-1.5 text-xs font-semibold text-slate-500 dark:text-[#8C96A8]">
          Views
        </div>
        {primaryLinks.map((link) => {
          const isActive =
            link.path === '/'
              ? location.pathname === '/' || location.pathname === '/board'
              : location.pathname === link.path;
          return (
            <button
              key={link.path}
              type="button"
              onClick={() => {
                navigate(link.path);
                onCloseMobile?.();
              }}
              className={`w-full text-left flex items-center min-h-[36px] px-2.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#EEF2FF] dark:bg-[#222644] text-[#4338CA] dark:text-[#C8CBFF] font-semibold'
                  : 'text-slate-600 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#161B25]'
              }`}
            >
              {link.label}
            </button>
          );
        })}

        <div className="px-2.5 pt-5 pb-1.5 text-xs font-semibold text-slate-500 dark:text-[#8C96A8]">
          Settings
        </div>
        {settingsLinks.map((link) => {
          const isActive = location.pathname === link.path;
          return (
            <button
              key={link.path}
              type="button"
              onClick={() => {
                navigate(link.path);
                onCloseMobile?.();
              }}
              className={`w-full text-left flex items-center min-h-[36px] px-2.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#EEF2FF] dark:bg-[#222644] text-[#4338CA] dark:text-[#C8CBFF] font-semibold'
                  : 'text-slate-600 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#161B25]'
              }`}
            >
              {link.label}
            </button>
          );
        })}
      </nav>

      {/* Bottom Controls: Dev 409 Toggle + Quick Utilities + User Profile */}
      <div className="mt-auto flex flex-col gap-3">
        {import.meta.env.DEV && isBoardRoute && (
          <button
            type="button"
            onClick={toggleSimulateConflict}
            title="When enabled, next drag-drop sends a stale version to trigger 409 Conflict rollback"
            className={`min-h-[36px] px-2.5 rounded-md border border-dashed text-xs transition-colors cursor-pointer ${
              simulateConflict
                ? 'border-rose-500 text-rose-500 dark:text-rose-300 bg-rose-500/10 font-semibold'
                : 'border-slate-300 dark:border-[#394253] text-slate-500 dark:text-[#99A3B5] hover:border-slate-400 dark:hover:border-[#525E75]'
            }`}
          >
            {simulateConflict ? 'Dev: 409 conflict ON' : 'Dev: test 409 conflict'}
          </button>
        )}

        {/* Quick Notifications & Theme access on every page */}
        {!isBoardRoute && (
          <div className="flex items-center gap-2 px-1">
            <button
              type="button"
              onClick={() => setNotificationOpen(true)}
              className="relative flex-1 h-8 rounded-lg border border-slate-200 dark:border-[#2A3240] text-slate-600 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#161B25] flex items-center justify-center gap-1.5 text-xs"
              aria-label="Notifications"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Alerts</span>
              {unreadCount > 0 && (
                <span className="px-1.5 rounded-full bg-[#5457CD] text-white text-[10px] font-mono">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-[#2A3240] text-slate-600 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#161B25] flex items-center justify-center shrink-0"
              aria-label="Switch theme"
              title="Switch theme"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}

        {/* User Row + Menu */}
        <div className="relative pt-3 border-t border-slate-200 dark:border-[#222935]" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setIsUserMenuOpen((prev) => !prev)}
            className="w-full flex items-center gap-2.5 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#161B25] transition-colors cursor-pointer text-left"
          >
            {user?.avatarUrl && !avatarError ? (
              <img
                src={user.avatarUrl}
                alt={user.displayName || 'Profile'}
                onError={() => setAvatarError(true)}
                className="w-[30px] h-[30px] rounded-full object-cover border border-slate-200 dark:border-[#2A3240] shrink-0"
              />
            ) : (
              <div className="w-[30px] h-[30px] rounded-full bg-[#5457CD] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                {user?.displayName ? user.displayName.charAt(0).toUpperCase() : '?'}
              </div>
            )}
            <span className="font-medium text-sm text-slate-900 dark:text-[#E7EAF0] truncate flex-1">
              {user?.displayName || 'Account'}
            </span>
          </button>

          {isUserMenuOpen && (
            <div className="absolute left-0 bottom-12 w-56 rounded-xl bg-white dark:bg-[#161B25] shadow-2xl border border-slate-200 dark:border-[#2A3240] py-2 z-50">
              <div className="px-3.5 py-2 border-b border-slate-100 dark:border-[#222935]">
                <div className="font-semibold text-xs text-slate-900 dark:text-[#E7EAF0] truncate">
                  {user?.displayName || 'Account'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#99A3B5] truncate">
                  {user?.email || ''}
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
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={isUploadingAvatar}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#222644] rounded-lg transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-slate-400" />
                  <span>{isUploadingAvatar ? 'Uploading...' : 'Change Profile Picture'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setIsLinkedIdentitiesOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#222644] rounded-lg transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Linked SSO Accounts</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    navigate('/auth/login');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#222644] rounded-lg transition-colors"
                >
                  <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                  <span>Switch Account / Sign In</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    setIsUserMenuOpen(false);
                    await logout();
                    navigate('/auth/login');
                  }}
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
    </aside>
  );

  return (
    <>
      <div className="hidden md:block h-full shrink-0">{sidebarContent}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Create Workspace Modal */}
      {isCreateWorkspaceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#11151D] border border-slate-200 dark:border-[#222935] rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-[#E7EAF0] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#5457CD]" />
                <span>Create workspace</span>
              </h3>
              <button
                type="button"
                onClick={() => setCreateWorkspaceOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createWsError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
                {createWsError}
              </div>
            )}

            <form onSubmit={handleCreateWorkspaceSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#B7BFCD] mb-1">
                  Workspace Name
                </label>
                <input
                  type="text"
                  required
                  value={newWsName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewWsName(val);
                    if (!isWsSlugManual) {
                      setNewWsSlug(val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
                    }
                  }}
                  placeholder="e.g. Acme Workspace"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#131821] border border-slate-200 dark:border-[#2A3240] text-slate-900 dark:text-[#E7EAF0] focus:outline-none focus:ring-2 focus:ring-[#5457CD]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#B7BFCD] mb-1">
                  URL Slug
                </label>
                <input
                  type="text"
                  required
                  value={newWsSlug}
                  onChange={(e) => {
                    setIsWsSlugManual(true);
                    setNewWsSlug(e.target.value);
                  }}
                  placeholder="acme-workspace"
                  className="w-full px-3 py-2 rounded-lg font-mono bg-slate-50 dark:bg-[#131821] border border-slate-200 dark:border-[#2A3240] text-slate-900 dark:text-[#E7EAF0] focus:outline-none focus:ring-2 focus:ring-[#5457CD]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateWorkspaceOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2A3240] text-slate-600 dark:text-[#B7BFCD] font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingWs || !newWsName.trim()}
                  className="px-4 py-2 rounded-lg bg-[#5457CD] hover:bg-[#6366F1] text-white font-semibold disabled:opacity-50"
                >
                  {isCreatingWs ? 'Creating...' : 'Create workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {isCreateProjectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#11151D] border border-slate-200 dark:border-[#222935] rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-[#E7EAF0] flex items-center gap-2">
                <Folder className="w-4 h-4 text-[#5457CD]" />
                <span>Add project</span>
              </h3>
              <button
                type="button"
                onClick={() => setCreateProjectOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createPrjError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
                {createPrjError}
              </div>
            )}

            <form onSubmit={handleCreateProjectSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#B7BFCD] mb-1">
                  Project Name
                </label>
                <input
                  type="text"
                  required
                  value={newPrjName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewPrjName(val);
                    if (!newPrjKey) {
                      const autoKey = val.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase();
                      if (autoKey) setNewPrjKey(autoKey);
                    }
                  }}
                  placeholder="e.g. NexTrack Web"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#131821] border border-slate-200 dark:border-[#2A3240] text-slate-900 dark:text-[#E7EAF0] focus:outline-none focus:ring-2 focus:ring-[#5457CD]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#B7BFCD] mb-1">
                  Project Key
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={newPrjKey}
                  onChange={(e) => setNewPrjKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="NT"
                  className="w-full px-3 py-2 rounded-lg font-mono uppercase bg-slate-50 dark:bg-[#131821] border border-slate-200 dark:border-[#2A3240] text-slate-900 dark:text-[#E7EAF0] focus:outline-none focus:ring-2 focus:ring-[#5457CD]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-[#B7BFCD] mb-1">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={newPrjDesc}
                  onChange={(e) => setNewPrjDesc(e.target.value)}
                  placeholder="Project scope..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#131821] border border-slate-200 dark:border-[#2A3240] text-slate-900 dark:text-[#E7EAF0] focus:outline-none focus:ring-2 focus:ring-[#5457CD]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateProjectOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2A3240] text-slate-600 dark:text-[#B7BFCD] font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingPrj || !newPrjName.trim() || !newPrjKey.trim()}
                  className="px-4 py-2 rounded-lg bg-[#5457CD] hover:bg-[#6366F1] text-white font-semibold disabled:opacity-50"
                >
                  {isCreatingPrj ? 'Adding...' : 'Add project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <NotificationDrawer isOpen={isNotificationOpen} onClose={() => setNotificationOpen(false)} />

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
