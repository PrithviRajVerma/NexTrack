import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Key, 
  Save, 
  UserPlus, 
  CheckCircle, 
  Mail,
  Building2,
  AlertCircle,
  Clock,
  RefreshCw,
  Trash2,
  Copy,
  Check,
  Archive
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useProject, projectStore } from '@/store/projectStore';
import { useAuth } from '@/store/authStore';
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

interface PendingInvitation {
  id: string;
  workspaceId: string;
  projectId?: string | null;
  projectName?: string | null;
  email: string;
  workspaceRole: string;
  projectRole?: string | null;
  status: string;
  invitedByName: string;
  expiresAt: string;
  createdAt: string;
  emailSent?: boolean;
  inviteUrl?: string | null;
}

export const ProjectSettingsView: React.FC = () => {
  const { currentWorkspace, currentProject } = useProject();
  const { user: currentUser } = useAuth();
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
  const [inviteEmail, setInviteEmail] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [inviteRole, setInviteRole] = useState<string>('CONTRIBUTOR');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    inviteUrl?: string | null;
  } | null>(null);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);
  const [actioningInviteId, setActioningInviteId] = useState<string | null>(null);
  const [inviteListError, setInviteListError] = useState<string | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(null);
  const [memberActionError, setMemberActionError] = useState<string | null>(null);
  const [confirmArchiveProject, setConfirmArchiveProject] = useState(false);
  const [isArchivingProject, setIsArchivingProject] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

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

  // Query Pending Invitations
  const { data: pendingInvitations = [], refetch: refetchInvitations } = useQuery<PendingInvitation[]>({
    queryKey: ['workspace-invitations', currentWorkspace.id],
    enabled: Boolean(currentWorkspace.id),
    queryFn: async () => {
      try {
        const res = await apiClient.get<PendingInvitation[]>(`/workspaces/${currentWorkspace.id}/invitations`);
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
    setCopiedInviteLink(false);

    try {
      if (memberScope === 'PROJECT' && selectedUserId) {
        await apiClient.post(`/projects/${currentProject.id}/members`, {
          userId: selectedUserId,
          role: inviteRole,
        });
        refetchProjectMembers();
        queryClient.invalidateQueries({ queryKey: ['project-members', currentProject.id] });
        setInviteFeedback({ type: 'success', message: `Member added to ${currentProject.name}.` });
        setSelectedUserId('');
      } else {
        const email = inviteEmail.trim();
        if (!email) {
          setInviteFeedback({ type: 'error', message: 'Enter an email address or select an existing member.' });
          setIsInviting(false);
          return;
        }
        const res = await apiClient.post<PendingInvitation>(
          `/workspaces/${currentWorkspace.id}/invitations`,
          memberScope === 'PROJECT'
            ? {
                email,
                workspaceRole: 'MEMBER',
                projectId: currentProject.id,
                projectRole: inviteRole,
              }
            : {
                email,
                workspaceRole: inviteRole,
              }
        );
        refetchProjectMembers();
        refetchWorkspaceMembers();
        refetchInvitations();
        const data = res.data;
        if (data.status === 'ACCEPTED') {
          setInviteFeedback({
            type: 'success',
            message: `${email} was already in the workspace and has been added to ${currentProject.name}.`,
          });
        } else {
          setInviteFeedback({
            type: 'success',
            message: data.emailSent
              ? `Invitation email sent to ${email}.`
              : `Invitation created for ${email}. Copy the invite link below to share:`,
            inviteUrl: data.inviteUrl,
          });
        }
        setInviteEmail('');
      }
    } catch (err: any) {
      setInviteFeedback({
        type: 'error',
        message: err.response?.data?.message || err.response?.data?.detail || err.message || 'Failed to send invitation.',
      });
    } finally {
      setIsInviting(false);
    }
  };

  const handleResendInvitation = async (invitationId: string) => {
    setActioningInviteId(invitationId);
    setInviteListError(null);
    try {
      await apiClient.post(`/workspaces/${currentWorkspace.id}/invitations/${invitationId}/resend`);
      refetchInvitations();
    } catch (err: any) {
      setInviteListError(err?.response?.data?.message || err?.message || 'Failed to resend invitation.');
    } finally {
      setActioningInviteId(null);
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    setActioningInviteId(invitationId);
    setInviteListError(null);
    try {
      await apiClient.delete(`/workspaces/${currentWorkspace.id}/invitations/${invitationId}`);
      refetchInvitations();
    } catch (err: any) {
      setInviteListError(err?.response?.data?.message || err?.message || 'Failed to revoke invitation.');
    } finally {
      setActioningInviteId(null);
    }
  };

  const handleChangeMemberRole = async (targetUserId: string, newRole: string) => {
    setUpdatingMemberId(targetUserId);
    setMemberActionError(null);
    try {
      if (memberScope === 'PROJECT') {
        await apiClient.patch(`/projects/${currentProject.id}/members/${targetUserId}`, {
          role: newRole,
        });
        await queryClient.invalidateQueries({ queryKey: ['project-members', currentProject.id] });
      } else {
        await apiClient.patch(`/workspaces/${currentWorkspace.id}/members/${targetUserId}`, {
          role: newRole,
        });
        await queryClient.invalidateQueries({ queryKey: ['workspace-members', currentWorkspace.id] });
      }
    } catch (err: any) {
      setMemberActionError(
        err?.response?.data?.message || err?.response?.data?.detail || err?.message || 'Failed to update member role.'
      );
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleRemoveMember = async (targetUserId: string) => {
    setUpdatingMemberId(targetUserId);
    setMemberActionError(null);
    try {
      if (memberScope === 'PROJECT') {
        await apiClient.delete(`/projects/${currentProject.id}/members/${targetUserId}`);
        await queryClient.invalidateQueries({ queryKey: ['project-members', currentProject.id] });
      } else {
        await apiClient.delete(`/workspaces/${currentWorkspace.id}/members/${targetUserId}`);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['workspace-members', currentWorkspace.id] }),
          queryClient.invalidateQueries({ queryKey: ['project-members'] }),
        ]);
      }
      setConfirmRemoveUserId(null);
    } catch (err: any) {
      setMemberActionError(
        err?.response?.data?.message || err?.response?.data?.detail || err?.message || 'Failed to remove member.'
      );
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleArchiveProject = async () => {
    if (!currentProject.id) return;
    setIsArchivingProject(true);
    setArchiveError(null);
    try {
      await projectStore.archiveProject(currentProject.id);
      setConfirmArchiveProject(false);
    } catch (err: any) {
      setArchiveError(
        err?.response?.data?.message || err?.response?.data?.detail || err?.message || 'Failed to archive project.'
      );
    } finally {
      setIsArchivingProject(false);
    }
  };

  const currentMembers = memberScope === 'PROJECT' ? projectMembers : workspaceMembers;
  const isMembersLoading = memberScope === 'PROJECT' ? isLoadingProjectMembers : isLoadingWorkspaceMembers;
  const isCurrentUserProjectAdmin = projectMembers.some(
    (m) => m.userId === currentUser?.id && m.role === 'PROJECT_ADMIN'
  );
  const isCurrentUserWorkspaceAdmin = workspaceMembers.some(
    (m) => m.userId === currentUser?.id && m.role === 'WORKSPACE_ADMIN'
  );
  const canManageMembers =
    memberScope === 'PROJECT' ? isCurrentUserProjectAdmin : isCurrentUserWorkspaceAdmin;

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
            {currentProject.archivedAt && (
              <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
                ARCHIVED
              </span>
            )}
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

      {/* Project Lifecycle / Archive Card */}
      {isCurrentUserProjectAdmin && (
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-[#D0D6E0] dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Archive className="w-3.5 h-3.5 text-amber-500" />
              <span>Project Lifecycle</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {currentProject.archivedAt
                ? `Archived on ${formatDate(currentProject.archivedAt)}. Non-admin contributors have read-only access.`
                : 'Archive this project to make it read-only for non-admin contributors.'}
            </p>
            {archiveError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 font-medium">{archiveError}</p>
            )}
          </div>

          {!currentProject.archivedAt && (
            confirmArchiveProject ? (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={isArchivingProject}
                  onClick={handleArchiveProject}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold disabled:opacity-50"
                >
                  {isArchivingProject ? 'Archiving...' : 'Confirm Archive'}
                </button>
                <button
                  type="button"
                  disabled={isArchivingProject}
                  onClick={() => setConfirmArchiveProject(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setArchiveError(null);
                  setConfirmArchiveProject(true);
                }}
                className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 font-semibold text-xs flex items-center gap-1.5"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive Project</span>
              </button>
            )
          )}
        </div>
      )}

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
                  setMemberActionError(null);
                  setConfirmRemoveUserId(null);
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
                  setMemberActionError(null);
                  setConfirmRemoveUserId(null);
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
            disabled={memberScope === 'PROJECT' ? !currentProject.id : !currentWorkspace.id}
            onClick={() => {
              setInviteRole(memberScope === 'PROJECT' ? 'CONTRIBUTOR' : 'MEMBER');
              setIsInviteOpen(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Invite to {memberScope === 'PROJECT' ? 'Project' : 'Workspace'}</span>
          </button>
        </div>

        {memberActionError && (
          <div className="px-5 py-2.5 bg-rose-500/10 border-b border-rose-500/20 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{memberActionError}</span>
          </div>
        )}

        {isMembersLoading ? (
          <div className="py-12 flex justify-center">
            <Loader text={`Loading ${memberScope.toLowerCase()} memberships...`} />
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {currentMembers && currentMembers.length > 0 ? (
              currentMembers.map((member) => {
                const isUpdating = updatingMemberId === member.userId;
                const isConfirmingRemove = confirmRemoveUserId === member.userId;
                const roleOptions =
                  memberScope === 'PROJECT'
                    ? ['PROJECT_ADMIN', 'CONTRIBUTOR', 'VIEWER']
                    : ['WORKSPACE_ADMIN', 'MEMBER', 'VIEWER'];

                return (
                  <div
                    key={member.userId}
                    className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-xs shadow-xs">
                        {member.userDisplayName?.charAt(0) || 'U'}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {member.userDisplayName}
                          {member.userId === currentUser?.id && (
                            <span className="ml-1.5 text-[10px] font-normal text-slate-400">(you)</span>
                          )}
                        </div>
                        <div className="text-slate-400 font-mono text-[11px] flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          <span>{member.userEmail}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {canManageMembers ? (
                        <select
                          aria-label={`Role for ${member.userDisplayName}`}
                          value={member.role}
                          disabled={isUpdating}
                          onChange={(e) => handleChangeMemberRole(member.userId, e.target.value)}
                          className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono font-semibold text-[11px] focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
                        >
                          {roleOptions.map((roleOpt) => (
                            <option key={roleOpt} value={roleOpt}>
                              {roleOpt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${
                          member.role === 'PROJECT_ADMIN' || member.role === 'WORKSPACE_ADMIN'
                            ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                            : member.role === 'CONTRIBUTOR'
                            ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}>
                          {member.role}
                        </span>
                      )}

                      <span className="text-slate-400 text-[11px] font-mono hidden sm:inline">
                        Joined {formatDate(member.joinedAt)}
                      </span>

                      {canManageMembers && (
                        isConfirmingRemove ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleRemoveMember(member.userId)}
                              className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold text-[11px] disabled:opacity-50"
                            >
                              {isUpdating ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => setConfirmRemoveUserId(null)}
                              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => {
                              setMemberActionError(null);
                              setConfirmRemoveUserId(member.userId);
                            }}
                            className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1 disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-slate-400">
                No members found for this {memberScope.toLowerCase()}.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pending Invitations */}
      {pendingInvitations.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>Pending Invitations ({pendingInvitations.length})</span>
            </h2>
            {inviteListError && (
              <span className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                {inviteListError}
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {pendingInvitations.map((inv) => (
              <div key={inv.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>{inv.email}</span>
                    <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      PENDING
                    </span>
                    <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {inv.projectRole || inv.workspaceRole}
                    </span>
                    {inv.projectName && (
                      <span className="text-[11px] text-slate-400">in {inv.projectName}</span>
                    )}
                  </div>
                  <div className="text-slate-400 text-[11px] mt-0.5">
                    Invited by {inv.invitedByName} · Expires {formatDate(inv.expiresAt)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={actioningInviteId === inv.id}
                    onClick={() => handleResendInvitation(inv.id)}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Resend</span>
                  </button>
                  <button
                    type="button"
                    disabled={actioningInviteId === inv.id}
                    onClick={() => handleRevokeInvitation(inv.id)}
                    className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1 disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Revoke</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite Member Modal */}
      <Modal
        isOpen={isInviteOpen}
        onClose={() => {
          setIsInviteOpen(false);
          setInviteFeedback(null);
          setInviteEmail('');
          setSelectedUserId('');
        }}
        title={`Invite Member to ${memberScope === 'PROJECT' ? currentProject.name : currentWorkspace.name}`}
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4 text-xs">
          {inviteFeedback && (
            <div className={`p-3 rounded-lg space-y-2 ${
              inviteFeedback.type === 'success' 
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20' 
                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
            }`}>
              <div className="flex items-center gap-2">
                {inviteFeedback.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{inviteFeedback.message}</span>
              </div>
              {inviteFeedback.inviteUrl && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    readOnly
                    value={inviteFeedback.inviteUrl}
                    className="flex-1 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(inviteFeedback.inviteUrl!);
                      setCopiedInviteLink(true);
                    }}
                    className="px-2 py-1 rounded bg-brand-600 text-white font-semibold flex items-center gap-1 shrink-0"
                  >
                    {copiedInviteLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedInviteLink ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Invite by Email Address
            </label>
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => {
                setInviteEmail(e.target.value);
                setSelectedUserId('');
              }}
              placeholder="teammate@company.com"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {memberScope === 'PROJECT' && workspaceMembers.length > 0 && (
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Or Add Existing Workspace Member Directly
              </label>
              <select
                value={selectedUserId}
                onChange={(e) => {
                  setSelectedUserId(e.target.value);
                  setInviteEmail('');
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
          )}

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
