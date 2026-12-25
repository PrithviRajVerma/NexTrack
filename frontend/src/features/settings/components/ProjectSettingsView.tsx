import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Key, 
  Save, 
  UserPlus, 
  CheckCircle, 
  Mail,
  Building2,
  FolderGit2,
  Link2,
  Unlink,
  AlertCircle,
  ExternalLink,
  ShieldCheck
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useProject, projectStore } from '@/store/projectStore';
import { apiClient } from '@/lib/axios';
import { formatDate } from '@/utils/formatDate';
import { Loader } from '@/components/ui/Loader';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface TeamMember {
  id?: string;
  projectId?: string;
  workspaceId?: string;
  userId: string;
  role: string;
  joinedAt: string;
  userDisplayName?: string;
  userEmail?: string;
}

interface OAuthIdentity {
  id: string;
  provider: string;
  providerUserId: string;
  providerEmail: string;
  createdAt: string;
}

export const ProjectSettingsView: React.FC = () => {
  const { currentWorkspace, currentProject } = useProject();
  const queryClient = useQueryClient();

  // Form states
  const [projectName, setProjectName] = useState(currentProject.name);
  const [projectKey, setProjectKey] = useState(currentProject.projectKey);
  const [projectDesc, setProjectDesc] = useState(currentProject.description || '');
  const [isSaved, setIsSaved] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setProjectName(currentProject.name);
    setProjectKey(currentProject.projectKey);
    setProjectDesc(currentProject.description || '');
  }, [currentProject.id, currentProject.name, currentProject.projectKey, currentProject.description]);

  // Scope toggle: Project vs Workspace Members
  const [memberScope, setMemberScope] = useState<'PROJECT' | 'WORKSPACE'>('PROJECT');

  // Invite modal state
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [customUserId, setCustomUserId] = useState('');
  const [inviteRole, setInviteRole] = useState<string>('CONTRIBUTOR');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Unlink identity state
  const [unlinkingProvider, setUnlinkingProvider] = useState<string | null>(null);

  // Query Project members
  const { data: projectMembers = [], isLoading: isLoadingProjectMembers, refetch: refetchProjectMembers } = useQuery<TeamMember[]>({
    queryKey: ['project-members', currentProject.id],
    enabled: Boolean(currentProject.id),
    queryFn: async () => {
      try {
        const res = await apiClient.get<TeamMember[]>(`/projects/${currentProject.id}/members`);
        return res.data.map((m) => ({
          ...m,
          userDisplayName: m.userDisplayName || `Member (${m.userId.substring(0, 8)})`,
          userEmail: m.userEmail || '',
        }));
      } catch {
        return [];
      }
    },
  });

  // Query Workspace members
  const { data: workspaceMembers = [], isLoading: isLoadingWorkspaceMembers, refetch: refetchWorkspaceMembers } = useQuery<TeamMember[]>({
    queryKey: ['workspace-members', currentWorkspace.id],
    enabled: Boolean(currentWorkspace.id),
    queryFn: async () => {
      try {
        const res = await apiClient.get<TeamMember[]>(`/workspaces/${currentWorkspace.id}/members`);
        return res.data.map((m) => ({
          ...m,
          userDisplayName: m.userDisplayName || `Member (${m.userId.substring(0, 8)})`,
          userEmail: m.userEmail || '',
        }));
      } catch {
        return [];
      }
    },
  });

  // Query OAuth2 Linked Identities
  const { data: oauthIdentities = [], isLoading: isLoadingOAuth, refetch: refetchOAuth } = useQuery<OAuthIdentity[]>({
    queryKey: ['oauth-identities'],
    queryFn: async () => {
      try {
        const res = await apiClient.get<OAuthIdentity[]>('/auth/oauth2/identities');
        return res.data;
      } catch {
        return [];
      }
    },
  });

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProject.id) return;
    setIsSavingConfig(true);
    setSaveError(null);
    setIsSaved(false);
    try {
      await projectStore.updateProject(currentProject.id, {
        name: projectName.trim(),
        projectKey: projectKey.trim().toUpperCase(),
        description: projectDesc,
      });
      queryClient.invalidateQueries({ queryKey: ['board'] });
      queryClient.invalidateQueries({ queryKey: ['project-development-overview'] });
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err: any) {
      setSaveError(err?.message || 'Failed to save project settings.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsInviting(true);
    setInviteFeedback(null);

    const effectiveUserId = customUserId.trim() || selectedUserId;
    if (!effectiveUserId) {
      setInviteFeedback({ type: 'error', message: 'Please select or provide a valid user.' });
      setIsInviting(false);
      return;
    }

    try {
      if (memberScope === 'PROJECT') {
        await apiClient.post(`/projects/${currentProject.id}/members`, {
          userId: effectiveUserId,
          role: inviteRole,
        });
        refetchProjectMembers();
        queryClient.invalidateQueries({ queryKey: ['project-members', currentProject.id] });
      } else {
        await apiClient.post(`/workspaces/${currentWorkspace.id}/members`, {
          userId: effectiveUserId,
          role: inviteRole,
        });
        refetchWorkspaceMembers();
        queryClient.invalidateQueries({ queryKey: ['workspace-members', currentWorkspace.id] });
      }

      setInviteFeedback({ type: 'success', message: 'Member successfully added to ' + (memberScope === 'PROJECT' ? 'Project' : 'Workspace') });
      setTimeout(() => {
        setIsInviteOpen(false);
        setInviteFeedback(null);
      }, 1500);
    } catch (err: any) {
      setInviteFeedback({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Failed to add member to ' + memberScope.toLowerCase(),
      });
    } finally {
      setIsInviting(false);
    }
  };

  const handleUnlinkOAuth = async (provider: string) => {
    try {
      setUnlinkingProvider(provider);
      await apiClient.delete(`/auth/oauth2/identities/${provider.toLowerCase()}`);
      refetchOAuth();
      queryClient.invalidateQueries({ queryKey: ['oauth-identities'] });
    } catch (err: any) {
      alert(`Failed to unlink ${provider}: ` + (err.message || 'Unknown error'));
    } finally {
      setUnlinkingProvider(null);
    }
  };

  const currentMembers = memberScope === 'PROJECT' ? projectMembers : workspaceMembers;
  const isMembersLoading = memberScope === 'PROJECT' ? isLoadingProjectMembers : isLoadingWorkspaceMembers;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F4F5F7] dark:bg-slate-950 p-6 space-y-6 overflow-y-auto">
      {/* Top Title & Save Button */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#D0D6E0] dark:border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>Project Settings & Team Access</span>
            <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400 bg-brand-500/10 px-2 py-0.5 rounded">
              {currentProject.projectKey}
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Configure project key constraint, RBAC permissions, and team access.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {saveError && (
            <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">
              {saveError}
            </span>
          )}
          {isSaved && (
            <span className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold animate-in fade-in">
              <CheckCircle className="w-4 h-4" />
              <span>Saved successfully</span>
            </span>
          )}
          <button
            onClick={handleSaveConfig}
            disabled={isSavingConfig}
            className="px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSavingConfig ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      </div>

      {/* Project Identity & Constraints Card */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-[#D0D6E0] dark:border-slate-800 space-y-4 shadow-[0_1px_3px_rgba(15,16,17,0.05)] dark:shadow-xs">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Key className="w-3.5 h-3.5 text-brand-500" />
          <span>Project Identity & Database Constraints</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
              Project Name
            </label>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1 flex items-center justify-between">
              <span>Project Key</span>
              <span className="font-mono text-[10px] text-brand-600 dark:text-brand-400 font-bold">
                UNIQUE(workspace_id, project_key)
              </span>
            </label>
            <input
              type="text"
              value={projectKey}
              onChange={(e) => setProjectKey(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Project Description
          </label>
          <textarea
            rows={2}
            value={projectDesc}
            onChange={(e) => setProjectDesc(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
      </div>

      {/* Team Members & Access Control Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-brand-500" />
              <span>Team Members & Access Control (RBAC)</span>
            </h2>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMemberScope('PROJECT');
                  setInviteRole('CONTRIBUTOR');
                }}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
                  memberScope === 'PROJECT'
                    ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/30'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <span>Project Members</span>
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700">
                  {projectMembers.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMemberScope('WORKSPACE');
                  setInviteRole('MEMBER');
                }}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors flex items-center gap-1.5 ${
                  memberScope === 'WORKSPACE'
                    ? 'bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/30'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <Building2 className="w-3 h-3" />
                <span>Workspace Members</span>
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700">
                  {workspaceMembers.length}
                </span>
              </button>
            </div>
          </div>

          <button
            onClick={() => {
              setInviteRole(memberScope === 'PROJECT' ? 'CONTRIBUTOR' : 'MEMBER');
              setIsInviteOpen(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs shadow-xs flex items-center gap-1.5 transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Invite to {memberScope === 'PROJECT' ? 'Project' : 'Workspace'}</span>
          </button>
        </div>

        {isMembersLoading ? (
          <div className="py-12 flex justify-center">
            <Loader text={`Loading ${memberScope.toLowerCase()} memberships...`} />
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {currentMembers && currentMembers.length > 0 ? (
              currentMembers.map((member) => (
                <div
                  key={member.userId}
                  className="p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-xs shadow-xs">
                      {member.userDisplayName?.charAt(0) || 'U'}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {member.userDisplayName}
                      </div>
                      <div className="text-slate-400 font-mono text-[11px] flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        <span>{member.userEmail}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                      member.role === 'PROJECT_ADMIN' || member.role === 'WORKSPACE_ADMIN'
                        ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                        : member.role === 'CONTRIBUTOR'
                        ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}>
                      {member.role}
                    </span>

                    <span className="text-slate-400 text-[11px] font-mono hidden sm:inline">
                      Joined {formatDate(member.joinedAt)}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-slate-400">
                No members found for this {memberScope.toLowerCase()}.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Linked OAuth2 Accounts (ADR-03 Identity) */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Linked OAuth2 Single Sign-On Identities</span>
            </h2>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Secure OAuth2 authentication via GitHub and Google
            </div>
          </div>
        </div>

        {isLoadingOAuth ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading linked identities...</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {oauthIdentities.length > 0 ? (
              oauthIdentities.map((ident) => (
                <div key={ident.id} className="p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-slate-800 dark:text-slate-200">
                      <Link2 className="w-4 h-4 text-brand-500" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>{ident.provider} Account</span>
                        <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.2 rounded border border-emerald-500/20">
                          LINKED
                        </span>
                      </div>
                      <div className="text-slate-400 font-mono text-[11px] flex items-center gap-2 mt-0.5">
                        <span>User ID: {ident.providerUserId}</span>
                        {ident.providerEmail && (
                          <>
                            <span>•</span>
                            <span>{ident.providerEmail}</span>
                          </>
                        )}
                        <span>•</span>
                        <span>Linked {formatDate(ident.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={unlinkingProvider === ident.provider}
                    onClick={() => handleUnlinkOAuth(ident.provider)}
                    className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>{unlinkingProvider === ident.provider ? 'Unlinking...' : 'Unlink'}</span>
                  </button>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-slate-400">
                No external OAuth2 identities linked to this profile.
              </div>
            )}

            <div className="p-4 bg-slate-50/50 dark:bg-slate-800/20 flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Link additional external identity provider:
              </span>
              <div className="flex items-center gap-2">
                <a
                  href="/oauth2/authorization/github"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors"
                >
                  <FolderGit2 className="w-3.5 h-3.5" />
                  <span>Connect GitHub</span>
                </a>
                <a
                  href="/oauth2/authorization/google"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Connect Google</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Invite Member Modal */}
      <Modal
        isOpen={isInviteOpen}
        onClose={() => {
          setIsInviteOpen(false);
          setInviteFeedback(null);
        }}
        title={`Add Member to ${memberScope === 'PROJECT' ? currentProject.name : currentWorkspace.name}`}
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4 text-xs">
          {inviteFeedback && (
            <div className={`p-3 rounded-lg flex items-center gap-2 ${
              inviteFeedback.type === 'success' 
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20' 
                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
            }`}>
              {inviteFeedback.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{inviteFeedback.message}</span>
            </div>
          )}

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Select User from Directory
            </label>
            <select
              value={selectedUserId}
              onChange={(e) => {
                setSelectedUserId(e.target.value);
                setCustomUserId('');
              }}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
            >
              <option value="">Select a workspace member...</option>
              {workspaceMembers.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.userDisplayName || m.userId} {m.userEmail ? `(${m.userEmail})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Or Custom User UUID
            </label>
            <input
              type="text"
              value={customUserId}
              onChange={(e) => setCustomUserId(e.target.value)}
              placeholder="e.g. 631ddacd-42e6-4d55-82fc-450ed3eb5749"
              className="w-full font-mono text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {memberScope === 'PROJECT' ? 'Project Access Role' : 'Workspace Role'}
            </label>
            {memberScope === 'PROJECT' ? (
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="CONTRIBUTOR">CONTRIBUTOR (Create, edit, and transition issues)</option>
                <option value="PROJECT_ADMIN">PROJECT_ADMIN (Full project permissions)</option>
                <option value="VIEWER">VIEWER (Read-only access)</option>
              </select>
            ) : (
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="MEMBER">MEMBER (Standard workspace access)</option>
                <option value="WORKSPACE_ADMIN">WORKSPACE_ADMIN (Manage projects and members)</option>
              </select>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setIsInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isInviting}>
              {isInviting ? 'Adding...' : 'Add Member'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
