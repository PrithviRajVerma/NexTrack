import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  GitFork,
  CheckCircle2,
  ExternalLink,
  Activity,
  RefreshCw,
  FolderGit2,
  Plus,
  Unlink,
  AlertCircle,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useProject } from '@/store/projectStore';
import { useAuth } from '@/store/authStore';
import { apiClient } from '@/lib/axios';
import { PaginatedResponse } from '@/types/api';
import { formatDate } from '@/utils/formatDate';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface GitHubInstallation {
  id: string;
  workspaceId: string;
  provider: string;
  installationId: number;
  accountName: string;
  repositorySelection?: string;
  createdAt: string;
}

interface GitHubIntegrationConfig {
  appId: string;
  appSlug: string;
  installUrl: string | null;
  appConfigured: boolean;
}

interface ConnectedRepo {
  id: string;
  installationId: string;
  provider: string;
  externalRepoId: string;
  name: string;
  fullName: string;
  htmlUrl: string;
  defaultBranch: string;
  isActive: boolean;
  lastSyncedAt?: string;
}

interface WebhookInboxEvent {
  id: string;
  provider: string;
  deliveryId: string;
  eventType: string;
  status: 'PROCESSED' | 'PENDING' | 'PROCESSING' | 'FAILED';
  retryCount: number;
  errorMessage?: string;
  receivedAt: string;
  processedAt?: string;
}

export const GitHubIntegrationView: React.FC = () => {
  const { currentWorkspace, currentProject } = useProject();
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const processedCallbackRef = useRef<string | null>(null);

  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [syncingInstallationId, setSyncingInstallationId] = useState<string | null>(null);
  const [selectedInstallationId, setSelectedInstallationId] = useState<string>('');

  // Installation registration modal state
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [newInstallationId, setNewInstallationId] = useState('');
  const [newAccountName, setNewAccountName] = useState('');
  const [isRegisteringInstall, setIsRegisteringInstall] = useState(false);

  // Link repository modal state
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [selectedExistingRepoId, setSelectedExistingRepoId] = useState('');
  const [newRepoFullName, setNewRepoFullName] = useState('');
  const [newExternalRepoId, setNewExternalRepoId] = useState('');
  const [newRepoBranch, setNewRepoBranch] = useState('main');
  const [isLinkingRepo, setIsLinkingRepo] = useState(false);
  const [unlinkingRepoId, setUnlinkingRepoId] = useState<string | null>(null);
  const [retryingEventId, setRetryingEventId] = useState<string | null>(null);
  const [eventsPage, setEventsPage] = useState(0);

  const { data: githubConfig } = useQuery<GitHubIntegrationConfig>({
    queryKey: ['github-integration-config'],
    queryFn: async () => {
      const res = await apiClient.get<GitHubIntegrationConfig>('/integrations/github/config');
      return res.data;
    },
  });

  // Query GitHub installations for current workspace
  const { data: installations = [] } = useQuery<GitHubInstallation[]>({
    queryKey: ['github-installations', currentWorkspace.id],
    enabled: Boolean(currentWorkspace.id),
    queryFn: async () => {
      const res = await apiClient.get<GitHubInstallation[]>(
        `/workspaces/${currentWorkspace.id}/integrations/github`
      );
      return res.data;
    },
  });

  useEffect(() => {
    if (installations.length === 0) {
      if (selectedInstallationId) setSelectedInstallationId('');
      return;
    }
    if (!installations.some((inst) => inst.id === selectedInstallationId)) {
      setSelectedInstallationId(installations[0].id);
    }
  }, [installations, selectedInstallationId]);

  const activeInstallation =
    installations.find((inst) => inst.id === selectedInstallationId) ?? installations[0];

  // Query repositories available across all workspace installations
  const installationIdsKey = installations.map((inst) => inst.id).join(',');
  const { data: installationRepos = [] } = useQuery<(ConnectedRepo & { accountName: string })[]>({
    queryKey: ['workspace-installation-repositories', currentWorkspace.id, installationIdsKey],
    enabled: installations.length > 0,
    queryFn: async () => {
      const repoLists = await Promise.all(
        installations.map(async (inst) => {
          const res = await apiClient.get<ConnectedRepo[]>(
            `/integrations/github/installations/${inst.id}/repositories`
          );
          return res.data.map((repo) => ({ ...repo, accountName: inst.accountName }));
        })
      );
      return repoLists.flat();
    },
  });

  // Query connected repos for current project
  const { data: repositories } = useQuery<ConnectedRepo[]>({
    queryKey: ['project-repositories', currentProject.id],
    enabled: Boolean(currentProject.id),
    queryFn: async () => {
      const res = await apiClient.get<ConnectedRepo[]>(
        `/projects/${currentProject.id}/repositories`
      );
      return res.data;
    },
  });

  const { data: workspaceMembers = [] } = useQuery<{ userId: string; role: string }[]>({
    queryKey: ['workspace-members', currentWorkspace.id],
    enabled: Boolean(currentWorkspace.id),
    queryFn: async () => {
      const res = await apiClient.get<{ userId: string; role: string }[]>(
        `/workspaces/${currentWorkspace.id}/members`
      );
      return res.data;
    },
  });
  const isWorkspaceAdmin = workspaceMembers.some(
    (m) => m.userId === currentUser?.id && m.role === 'WORKSPACE_ADMIN'
  );

  useEffect(() => {
    setEventsPage(0);
  }, [currentWorkspace.id]);

  // Query persisted webhook inbox events (paginated, workspace-scoped, admin-only)
  const {
    data: eventsPageData,
    isFetching: isFetchingEvents,
    refetch: refetchEvents,
  } = useQuery<PaginatedResponse<WebhookInboxEvent>>({
    queryKey: ['github-webhook-events', currentWorkspace.id, eventsPage],
    enabled: isWorkspaceAdmin && Boolean(currentWorkspace.id),
    queryFn: async () => {
      const res = await apiClient.get<PaginatedResponse<WebhookInboxEvent>>(
        '/integrations/github/webhooks/events',
        { params: { workspaceId: currentWorkspace.id, page: eventsPage, size: 20 } }
      );
      return res.data;
    },
  });
  const inboxEvents = eventsPageData?.content ?? [];
  const totalEventPages = eventsPageData?.totalPages ?? 0;

  useEffect(() => {
    const rawInstallationId = searchParams.get('installation_id');
    if (!rawInstallationId || processedCallbackRef.current === rawInstallationId) {
      return;
    }

    const parsedId = Number(rawInstallationId);
    const targetWorkspaceId = searchParams.get('state') || currentWorkspace.id;
    if (!Number.isInteger(parsedId) || parsedId <= 0 || !targetWorkspaceId) {
      return;
    }

    processedCallbackRef.current = rawInstallationId;
    const setupAction = searchParams.get('setup_action') || 'install';

    setStatusBanner({
      type: 'success',
      message: `Completing GitHub App installation #${parsedId}...`,
    });

    apiClient
      .post<GitHubInstallation>(`/workspaces/${targetWorkspaceId}/integrations/github/callback`, {
        installationId: parsedId,
        setupAction,
      })
      .then((res) => {
        setSelectedInstallationId(res.data.id);
        setStatusBanner({
          type: 'success',
          message: `GitHub App installation #${res.data.installationId} (${res.data.accountName}) connected and synced.`,
        });
        queryClient.invalidateQueries({ queryKey: ['github-installations', targetWorkspaceId] });
        queryClient.invalidateQueries({ queryKey: ['workspace-installation-repositories', targetWorkspaceId] });
        queryClient.invalidateQueries({ queryKey: ['project-repositories', currentProject.id] });
      })
      .catch((err: any) => {
        setStatusBanner({
          type: 'error',
          message:
            err?.response?.data?.detail ||
            err?.message ||
            `Failed to complete GitHub App installation #${parsedId}.`,
        });
      })
      .finally(() => {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('installation_id');
        nextParams.delete('setup_action');
        nextParams.delete('state');
        setSearchParams(nextParams, { replace: true });
      });
  }, [searchParams, setSearchParams, currentWorkspace.id, currentProject.id, queryClient]);

  const handleRegisterInstallation = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedId = Number(newInstallationId.trim());
    if (!Number.isInteger(parsedId) || parsedId <= 0 || !newAccountName.trim()) {
      setStatusBanner({ type: 'error', message: 'Provide a valid numeric GitHub installation ID and account name.' });
      return;
    }

    setIsRegisteringInstall(true);
    setStatusBanner(null);
    try {
      const res = await apiClient.post<GitHubInstallation>(
        `/workspaces/${currentWorkspace.id}/integrations/github`,
        {
          installationId: parsedId,
          accountName: newAccountName.trim(),
          repositorySelection: 'selected',
          permissions: '{}',
        }
      );
      setIsInstallModalOpen(false);
      setNewInstallationId('');
      setNewAccountName('');
      setSelectedInstallationId(res.data.id);
      setStatusBanner({ type: 'success', message: `Registered GitHub App installation #${parsedId} for ${newAccountName.trim()}.` });
      queryClient.invalidateQueries({ queryKey: ['github-installations', currentWorkspace.id] });
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        message: err?.response?.data?.detail || err?.message || 'Failed to register GitHub installation.',
      });
    } finally {
      setIsRegisteringInstall(false);
    }
  };

  const handleSyncRepositories = async (target: GitHubInstallation | undefined = activeInstallation) => {
    if (!target?.id) return;
    setSyncingInstallationId(target.id);
    setStatusBanner(null);
    try {
      const res = await apiClient.post<ConnectedRepo[]>(
        `/integrations/github/installations/${target.id}/repositories/sync`
      );
      queryClient.invalidateQueries({ queryKey: ['workspace-installation-repositories', currentWorkspace.id] });
      setStatusBanner({
        type: 'success',
        message: `Synced ${res.data.length} repository(ies) from ${target.accountName} (#${target.installationId}).`,
      });
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        message: err?.response?.data?.detail || err?.message || 'Failed to sync repositories from GitHub.',
      });
    } finally {
      setSyncingInstallationId(null);
    }
  };

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInstallation?.id) {
      setStatusBanner({
        type: 'error',
        message: 'Connect a GitHub App installation to this workspace before linking repositories.',
      });
      return;
    }

    setIsLinkingRepo(true);
    setStatusBanner(null);
    try {
      let repoId = selectedExistingRepoId;

      if (!repoId) {
        if (!newRepoFullName.trim()) {
          setStatusBanner({ type: 'error', message: 'Select a synced repository or enter owner/repo.' });
          return;
        }
        const fullName = newRepoFullName.trim();
        const repoName = fullName.split('/').pop() || fullName;
        const res = await apiClient.post<ConnectedRepo>(
          `/integrations/github/installations/${activeInstallation.id}/repositories`,
          {
            externalRepoId: newExternalRepoId.trim() || fullName,
            name: repoName,
            fullName,
            htmlUrl: `https://github.com/${fullName}`,
            defaultBranch: newRepoBranch.trim() || 'main',
          }
        );
        repoId = res.data.id;
      }

      await apiClient.post(`/projects/${currentProject.id}/repositories/link`, {
        repositoryId: repoId,
      });

      setIsLinkModalOpen(false);
      setSelectedExistingRepoId('');
      setNewRepoFullName('');
      setNewExternalRepoId('');
      setNewRepoBranch('main');
      setStatusBanner({ type: 'success', message: `Repository linked to ${currentProject.name}.` });
      queryClient.invalidateQueries({ queryKey: ['workspace-installation-repositories', currentWorkspace.id] });
      queryClient.invalidateQueries({ queryKey: ['project-repositories', currentProject.id] });
      queryClient.invalidateQueries({ queryKey: ['project-development-overview', currentProject.id] });
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        message: err?.response?.data?.detail || err?.message || 'Failed to link repository.',
      });
    } finally {
      setIsLinkingRepo(false);
    }
  };

  const handleRetryWebhookEvent = async (eventId: string) => {
    try {
      setRetryingEventId(eventId);
      setStatusBanner(null);
      await apiClient.post(`/integrations/github/webhooks/inbox/${eventId}/retry`);
      setStatusBanner({
        type: 'success',
        message: 'Dead-letter webhook event queued for immediate retry.',
      });
      refetchEvents();
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        message: err?.message || 'Failed to retry webhook event.',
      });
    } finally {
      setRetryingEventId(null);
    }
  };

  const handleUnlinkRepo = async (repoId: string) => {
    try {
      setUnlinkingRepoId(repoId);
      await apiClient.delete(`/projects/${currentProject.id}/repositories/${repoId}`);
      queryClient.invalidateQueries({ queryKey: ['project-repositories', currentProject.id] });
      queryClient.invalidateQueries({ queryKey: ['project-development-overview', currentProject.id] });
    } catch (err: any) {
      setStatusBanner({
        type: 'error',
        message: err?.response?.data?.detail || err?.message || 'Failed to unlink repository.',
      });
    } finally {
      setUnlinkingRepoId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F4F5F7] dark:bg-slate-950 p-6 space-y-6 overflow-y-auto">
      {/* Header Banner */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#D0D6E0] dark:border-slate-800 shadow-[0_1px_3px_rgba(15,16,17,0.05)] dark:shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>GitHub Integration</span>
            {installations.length > 0 ? (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold border border-emerald-500/20 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>CONNECTED ({installations.length})</span>
              </span>
            ) : (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono font-bold border border-amber-500/20">
                NOT CONFIGURED
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Connect your GitHub repositories to link pull requests, commits, and deployments to issues.
          </p>
        </div>

        {isWorkspaceAdmin && (
          <div className="flex items-center gap-2">
            {githubConfig?.installUrl ? (
              <a
                href={
                  currentWorkspace.id
                    ? `${githubConfig.installUrl}?state=${encodeURIComponent(currentWorkspace.id)}`
                    : githubConfig.installUrl
                }
                className="px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <span>{installations.length > 0 ? 'Add GitHub Account' : 'Install on GitHub'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                onClick={() =>
                  setStatusBanner({
                    type: 'error',
                    message:
                      'Automatic GitHub redirect requires NEXTRACK_INTEGRATIONS_GITHUB_APP_SLUG and NEXTRACK_INTEGRATIONS_GITHUB_PRIVATE_KEY on the backend. Use "Manual ID" below or configure your GitHub App.',
                  })
                }
                className="px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <span>Install on GitHub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => setIsInstallModalOpen(true)}
              className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Manual ID</span>
            </button>
            {activeInstallation && (
              <button
                onClick={() => handleSyncRepositories(activeInstallation)}
                disabled={syncingInstallationId === activeInstallation.id}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingInstallationId === activeInstallation.id ? 'animate-spin' : ''}`} />
                <span>
                  {syncingInstallationId === activeInstallation.id
                    ? 'Syncing...'
                    : `Sync ${activeInstallation.accountName}`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {statusBanner && (
        <div
          className={`p-3 rounded-lg text-xs flex items-center justify-between border ${
            statusBanner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            )}
            <span>{statusBanner.message}</span>
          </div>
          <button onClick={() => setStatusBanner(null)} className="text-slate-400 hover:text-slate-600">
            &times;
          </button>
        </div>
      )}

      {/* Connected GitHub Accounts */}
      <div className="shrink-0 text-xs">
        {/* Installation */}
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <GitFork className="w-3.5 h-3.5 text-brand-500" />
              <span>GitHub Accounts ({installations.length})</span>
            </span>
          </div>
          {installations.length > 0 ? (
            <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
              {installations.map((inst) => {
                const isSelected = inst.id === activeInstallation?.id;
                const isSyncingThis = syncingInstallationId === inst.id;
                return (
                  <div
                    key={inst.id}
                    onClick={() => setSelectedInstallationId(inst.id)}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-brand-500/40 bg-brand-500/5 dark:bg-brand-500/10'
                        : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {inst.accountName}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">
                        #{inst.installationId} · {inst.repositorySelection || 'selected'}
                      </div>
                    </div>
                    {isWorkspaceAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSyncRepositories(inst);
                        }}
                        disabled={isSyncingThis}
                        className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0 disabled:opacity-50"
                        title={`Sync repositories for ${inst.accountName}`}
                      >
                        <RefreshCw className={`w-3 h-3 ${isSyncingThis ? 'animate-spin' : ''}`} />
                        <span>Sync</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              <div className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                No installation registered
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Register a GitHub App installation ID for workspace <span className="font-semibold">{currentWorkspace.name}</span>.
              </div>
            </>
          )}
        </div>
      </div>

      {/* Connected Repositories Section */}
      <div className="shrink-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-brand-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Connected Repositories for {currentProject.name}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 font-mono">
              {repositories?.length || 0} active {repositories?.length === 1 ? 'repo' : 'repos'}
            </span>
            {isWorkspaceAdmin && (
              <button
                type="button"
                disabled={!currentProject.id}
                onClick={() => setIsLinkModalOpen(true)}
                title={!currentProject.id ? 'Select or create a project first' : 'Link a repository to this project'}
                className="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-xs flex items-center gap-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Link Repository</span>
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {!currentProject.id ? (
            <div className="p-6 text-center text-slate-400">
              Select or create a project first to connect repositories.
            </div>
          ) : !repositories || repositories.length === 0 ? (
            <div className="p-6 text-center text-slate-400">
              No repositories explicitly linked to <span className="font-semibold text-slate-600 dark:text-slate-300">{currentProject.name}</span>. Any workspace repo referencing <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">{currentProject.projectKey}-123</span> in branches, commits, or PRs auto-tracks automatically.
            </div>
          ) : (
            repositories.map((repo) => (
              <div key={repo.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-slate-700 dark:text-slate-300 shrink-0">
                    <GitFork className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2 min-w-0">
                      <a href={repo.htmlUrl} target="_blank" rel="noreferrer" className="hover:underline flex items-center gap-1 min-w-0">
                        <span className="truncate">{repo.fullName}</span>
                        <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                      </a>
                      <span className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500 shrink-0">
                        branch: {repo.defaultBranch}
                      </span>
                    </div>
                    {isWorkspaceAdmin && (
                      <div className="text-slate-400 font-mono text-[11px] mt-0.5 truncate">
                        External ID: {repo.externalRepoId}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    SYNCED
                  </span>
                  {isWorkspaceAdmin && (
                    <button
                      type="button"
                      onClick={() => handleUnlinkRepo(repo.id)}
                      disabled={unlinkingRepoId === repo.id}
                      className="px-2 py-1 rounded border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-xs font-medium flex items-center gap-1 transition-colors disabled:opacity-50"
                      title="Unlink repository from project"
                    >
                      <Unlink className="w-3 h-3" />
                      <span>{unlinkingRepoId === repo.id ? 'Unlinking...' : 'Unlink'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Webhook Inbox Events Table (Admin-only, workspace-scoped) */}
      {isWorkspaceAdmin && (
      <div className="shrink-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Activity className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Sync Activity
            </h2>
            <span className="text-[11px] font-mono text-slate-400">
              GitHub Event Log
            </span>
          </div>
          <button
            onClick={() => refetchEvents()}
            disabled={isFetchingEvents}
            className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isFetchingEvents ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 border-b border-slate-100 dark:border-slate-800 font-semibold text-slate-400">
              <tr>
                <th className="p-3 pl-5">Delivery ID (GitHub GUID)</th>
                <th className="p-3">Event Type</th>
                <th className="p-3">Status</th>
                <th className="p-3">Retries</th>
                <th className="p-3 pr-5 text-right">Received At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {inboxEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">
                    No webhook deliveries recorded yet.
                  </td>
                </tr>
              ) : (
                inboxEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="p-3 pl-5 font-mono text-slate-600 dark:text-slate-400">
                      <div>{evt.deliveryId}</div>
                      {evt.status === 'FAILED' && evt.errorMessage && (
                        <div
                          className="text-[10px] font-sans text-rose-500 dark:text-rose-400 truncate max-w-xs mt-0.5"
                          title={evt.errorMessage}
                        >
                          {evt.errorMessage}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {evt.eventType}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] border ${
                          evt.status === 'PROCESSED'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                            : evt.status === 'FAILED'
                            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                        }`}
                      >
                        {evt.status}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-slate-400">
                      {evt.retryCount}
                    </td>
                    <td className="p-3 pr-5 font-mono text-slate-400 text-right">
                      <div className="inline-flex items-center gap-2 justify-end">
                        <span>{formatDate(evt.receivedAt)}</span>
                        {evt.status === 'FAILED' && (
                          <button
                            type="button"
                            onClick={() => handleRetryWebhookEvent(evt.id)}
                            disabled={retryingEventId === evt.id}
                            className="px-2 py-0.5 rounded bg-brand-600 hover:bg-brand-500 text-white text-[10px] font-sans font-semibold disabled:opacity-50"
                          >
                            {retryingEventId === evt.id ? 'Retrying...' : 'Retry'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalEventPages > 1 && (
          <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono text-[11px]">
              Page {eventsPage + 1} of {totalEventPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEventsPage((p) => Math.max(0, p - 1))}
                disabled={eventsPage === 0 || isFetchingEvents}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center gap-1 transition-colors disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={() => setEventsPage((p) => (p + 1 < totalEventPages ? p + 1 : p))}
                disabled={eventsPage + 1 >= totalEventPages || isFetchingEvents}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center gap-1 transition-colors disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Register GitHub Installation Modal */}
      <Modal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
        title={`Connect GitHub App Installation to ${currentWorkspace.name}`}
      >
        <form onSubmit={handleRegisterInstallation} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              GitHub Installation ID <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              required
              min={1}
              value={newInstallationId}
              onChange={(e) => setNewInstallationId(e.target.value)}
              placeholder="e.g. 54321098"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              GitHub Account / Organization Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
              placeholder="e.g. PrithviRajVerma"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setIsInstallModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isRegisteringInstall || !newInstallationId.trim() || !newAccountName.trim()}>
              {isRegisteringInstall ? 'Connecting...' : 'Save Installation'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Link Repository Modal */}
      <Modal
        isOpen={isLinkModalOpen}
        onClose={() => setIsLinkModalOpen(false)}
        title={`Link GitHub Repository to ${currentProject.name}`}
      >
        <form onSubmit={handleLinkSubmit} className="space-y-4 text-xs">
          {!activeInstallation?.id && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Connect a GitHub App installation to this workspace before linking repositories.</span>
            </div>
          )}
          {installationRepos && installationRepos.length > 0 && (
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Synced Repository
              </label>
              <select
                value={selectedExistingRepoId}
                onChange={(e) => setSelectedExistingRepoId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
              >
                <option value="">-- Or enter repository manually below --</option>
                {installationRepos.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.fullName} ({repo.defaultBranch}) — {repo.accountName}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!selectedExistingRepoId && (
            <>
              {installations.length > 1 && (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    GitHub Account Installation
                  </label>
                  <select
                    value={activeInstallation?.id || ''}
                    onChange={(e) => setSelectedInstallationId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
                  >
                    {installations.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.accountName} (#{inst.installationId})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Repository Full Name (owner/repo) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required={!selectedExistingRepoId}
                  value={newRepoFullName}
                  onChange={(e) => setNewRepoFullName(e.target.value)}
                  placeholder="e.g. PrithviRajVerma/NexTrack"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    GitHub Repo ID (optional)
                  </label>
                  <input
                    type="text"
                    value={newExternalRepoId}
                    onChange={(e) => setNewExternalRepoId(e.target.value)}
                    placeholder="e.g. 123456789"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Default Branch
                  </label>
                  <input
                    type="text"
                    value={newRepoBranch}
                    onChange={(e) => setNewRepoBranch(e.target.value)}
                    placeholder="main"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500 font-mono"
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setIsLinkModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!activeInstallation?.id || isLinkingRepo || (!selectedExistingRepoId && !newRepoFullName.trim())}
            >
              {isLinkingRepo ? 'Linking...' : 'Link Repository'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
