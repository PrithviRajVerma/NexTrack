import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  GitBranch, 
  GitCommit, 
  GitPullRequest, 
  ExternalLink, 
  CheckCircle2, 
  XCircle,
  AlertCircle,
  Clock,
  Layers, 
  RefreshCw,
  FolderGit2,
  Loader2,
  PlayCircle,
  Server
} from 'lucide-react';
import { developmentApi } from '../services/developmentApi';
import { 
  ProjectDevelopmentOverview, 
  ConnectedRepository, 
  LinkedCommit, 
  LinkedPullRequest, 
  LinkedBranch,
  LinkedBuild,
  LinkedDeployment,
  BuildStatus 
} from '../types/development.types';
import { formatDate, formatRelativeTime } from '@/utils/formatDate';
import { useProject } from '@/store/projectStore';
import { Link } from 'react-router-dom';

interface ProjectDevelopmentViewProps {
  projectId?: string;
  projectKey?: string;
  projectName?: string;
}

export const ProjectDevelopmentView: React.FC<ProjectDevelopmentViewProps> = ({
  projectId: propProjectId,
  projectKey: propProjectKey,
  projectName: propProjectName,
}) => {
  const { currentProject } = useProject();
  const projectId = propProjectId || currentProject.id;
  const projectKey = propProjectKey || currentProject.projectKey;
  const projectName = propProjectName || currentProject.name;

  const {
    data: overview,
    isLoading,
    refetch,
    isRefetching,
  } = useQuery<ProjectDevelopmentOverview>({
    queryKey: ['project-development-overview', projectId],
    queryFn: () => developmentApi.fetchProjectDevelopmentOverview(projectId),
    enabled: !!projectId,
  });

  const summary = overview?.summary || {
    totalRepositories: 0,
    totalBranches: 0,
    totalCommits: 0,
    totalPullRequests: 0,
    openPullRequests: 0,
    mergedPullRequests: 0,
    totalBuilds: 0,
    successfulBuilds: 0,
    failedBuilds: 0,
    totalDeployments: 0,
  };

  const repos = overview?.connectedRepositories || [];
  const commits = overview?.recentCommits || [];
  const pullRequests = overview?.recentPullRequests || [];
  const branches = overview?.recentBranches || [];
  const builds = overview?.recentBuilds || [];
  const deployments = overview?.recentDeployments || [];

  const renderBuildBadge = (status: BuildStatus) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>Success</span>
          </span>
        );
      case 'FAILED':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 flex items-center gap-1">
            <XCircle className="w-3 h-3" />
            <span>Failed</span>
          </span>
        );
      case 'IN_PROGRESS':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 flex items-center gap-1">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>Running</span>
          </span>
        );
      case 'QUEUED':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>Queued</span>
          </span>
        );
      case 'CANCELLED':
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            <span>Cancelled</span>
          </span>
        );
    }
  };

  const renderEnvironmentPill = (env: string) => {
    const upper = (env || '').toUpperCase();
    if (upper === 'PRODUCTION') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60">
          PROD
        </span>
      );
    }
    if (upper === 'STAGING') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
          STAGING
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60">
        {upper || 'DEV'}
      </span>
    );
  };

  if (!projectId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] p-6 text-center text-slate-400">
        <FolderGit2 className="w-8 h-8 mb-2 opacity-60" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No project selected</p>
        <p className="text-xs mt-1">Select or create a project to view code &amp; deployment telemetry.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin mb-2" />
        <span className="text-xs font-medium">Loading project telemetry...</span>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6 animate-fade-in p-6">
      {/* View Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Code & Repository Telemetry
            </h1>
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400 font-bold border border-brand-200/50 dark:border-brand-800/50">
              {projectKey}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time GitHub activity, pull request status, and issue traceability for {projectName}.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isRefetching}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-colors shadow-sm shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefetching ? 'animate-spin' : ''}`} />
          <span>Sync Telemetry</span>
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <FolderGit2 className="w-4 h-4 text-brand-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Repositories</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalRepositories}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <GitPullRequest className="w-4 h-4 text-purple-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Open PRs</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.openPullRequests}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Merged PRs</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.mergedPullRequests}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <GitCommit className="w-4 h-4 text-blue-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Commits</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalCommits}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <GitBranch className="w-4 h-4 text-emerald-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Branches</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalBranches}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <Layers className="w-4 h-4 text-amber-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total PRs</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalPullRequests}
          </div>
        </div>
      </div>

      {/* CI/CD & Deployment Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <PlayCircle className="w-4 h-4 text-blue-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Builds</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalBuilds || 0}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Build Pass Rate</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalBuilds > 0 ? `${Math.round(((summary.successfulBuilds || 0) / summary.totalBuilds) * 100)}%` : '—'}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <XCircle className="w-4 h-4 text-rose-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Failed Builds</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.failedBuilds || 0}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <Server className="w-4 h-4 text-purple-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">Deployments</span>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalDeployments || 0}
          </div>
        </div>
      </div>

      {/* Connected Repositories */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-slate-400" />
            <span>Connected GitHub Repositories</span>
          </h2>
          <Link
            to="/settings/integrations"
            className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1"
          >
            <span>Manage Repositories</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>

        {repos.length === 0 ? (
          <div className="text-xs text-slate-400 py-3 text-center">
            No repositories linked to {projectName} yet. Reference <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">{projectKey}-123</span> in branches, commits, or PR titles to auto-track activity here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {repos.map((r: ConnectedRepository) => (
              <div
                key={r.id}
                className="min-w-0 p-3.5 bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 rounded-lg flex items-start justify-between gap-2"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                      {r.fullName}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0" title="Active" />
                  </div>
                  <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono bg-slate-200 dark:bg-slate-700 px-1.5 py-0.2 rounded text-[10px] truncate max-w-[120px]">
                      {r.defaultBranch}
                    </span>
                    <span>•</span>
                    <span title={r.lastSyncedAt ? formatDate(r.lastSyncedAt) : undefined}>
                      Synced {r.lastSyncedAt ? formatRelativeTime(r.lastSyncedAt) : 'Recently'}
                    </span>
                  </div>
                </div>

                <a
                  href={r.htmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Grid: Recent Pull Requests & Recent Commits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Pull Requests */}
        <div className="min-w-0 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <GitPullRequest className="w-4 h-4 text-purple-500" />
              <span>Recent Pull Requests</span>
            </h2>
            <span className="text-[11px] text-slate-400">{pullRequests.length} active</span>
          </div>

          {pullRequests.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              No recent pull requests recorded for linked repositories.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {pullRequests.map((pr: LinkedPullRequest) => (
                <div
                  key={pr.id}
                  className="p-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg hover:border-slate-300 dark:hover:border-slate-600 transition-all space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                        #{pr.prNumber}
                      </span>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {pr.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {pr.linkedByName && (
                        <Link
                          to={`/board?issue=${encodeURIComponent(pr.linkedByName)}`}
                          className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/20 hover:bg-brand-500/20 transition-colors"
                          title={`Open ${pr.linkedByName}`}
                        >
                          {pr.linkedByName}
                        </Link>
                      )}
                      {pr.status === 'MERGED' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 flex-shrink-0">
                          Merged
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex-shrink-0">
                          Open
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1">
                    <div className="flex items-center gap-2 min-w-0 truncate">
                      <span className="truncate">{pr.repositoryName}</span>
                      <span>•</span>
                      <span className="font-mono truncate">
                        {pr.sourceBranch} → {pr.targetBranch}
                      </span>
                    </div>
                    <a
                      href={pr.prUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 inline-flex items-center gap-1 font-sans shrink-0"
                    >
                      <span>View</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Commits */}
        <div className="min-w-0 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <GitCommit className="w-4 h-4 text-blue-500" />
              <span>Recent Commit Activity</span>
            </h2>
            <span className="text-[11px] text-slate-400">{commits.length} commits</span>
          </div>

          {commits.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              No recent commits recorded.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {commits.map((c: LinkedCommit) => (
                <div
                  key={c.id}
                  className="p-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg hover:border-slate-300 dark:hover:border-slate-600 transition-all space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                      {c.message}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {c.linkedByName && (
                        <Link
                          to={`/board?issue=${encodeURIComponent(c.linkedByName)}`}
                          className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/20 hover:bg-brand-500/20 transition-colors"
                          title={`Open ${c.linkedByName}`}
                        >
                          {c.linkedByName}
                        </Link>
                      )}
                      <a
                        href={c.commitUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline flex-shrink-0 inline-flex items-center gap-1"
                      >
                        <span>{c.commitSha.substring(0, 7)}</span>
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                      </a>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1">
                    <div className="flex items-center gap-2 min-w-0 truncate">
                      <span className="font-medium text-slate-600 dark:text-slate-300 shrink-0">
                        {c.authorName}
                      </span>
                      <span>•</span>
                      <span className="truncate">{c.repositoryName}</span>
                    </div>
                    <span className="shrink-0" title={formatDate(c.committedAt)}>
                      {formatRelativeTime(c.committedAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Grid: Recent Pipeline Runs & Deployments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent CI/CD Pipeline Runs */}
        <div className="min-w-0 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <PlayCircle className="w-4 h-4 text-blue-500" />
              <span>Recent Pipeline Runs</span>
            </h2>
            <span className="text-[11px] text-slate-400">{builds.length} builds</span>
          </div>

          {builds.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              No recent build runs recorded from GitHub Actions.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {builds.map((b: LinkedBuild) => (
                <div
                  key={b.id}
                  className="p-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg hover:border-slate-300 dark:hover:border-slate-600 transition-all space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 truncate">
                      {renderBuildBadge(b.status)}
                      <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                        #{b.buildNumber}
                      </span>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {b.pipelineName}
                      </span>
                    </div>
                    {b.buildUrl && (
                      <a
                        href={b.buildUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 p-1 flex-shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <div className="flex items-center gap-2 truncate">
                      {b.branchName && (
                        <span className="font-mono bg-slate-200 dark:bg-slate-700 px-1.5 py-0.2 rounded text-[10px]">
                          {b.branchName}
                        </span>
                      )}
                      <span className="font-mono">{b.commitSha.substring(0, 7)}</span>
                      <span>•</span>
                      <span>{b.repositoryName}</span>
                    </div>
                    {b.durationSeconds !== null && b.durationSeconds !== undefined && (
                      <span>{b.durationSeconds}s</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Deployments */}
        <div className="min-w-0 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <Server className="w-4 h-4 text-purple-500" />
              <span>Recent Deployments</span>
            </h2>
            <span className="text-[11px] text-slate-400">{deployments.length} deployments</span>
          </div>

          {deployments.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">
              No recent deployments recorded.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {deployments.map((d: LinkedDeployment) => (
                <div
                  key={d.id}
                  className="p-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg hover:border-slate-300 dark:hover:border-slate-600 transition-all space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 truncate">
                      {renderEnvironmentPill(d.environment)}
                      {renderBuildBadge(d.status)}
                      <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                        {d.commitSha.substring(0, 7)}
                      </span>
                    </div>
                    {d.deploymentUrl && (
                      <a
                        href={d.deploymentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 font-sans"
                      >
                        <span>Live</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <span>{d.deployedBy ? `by ${d.deployedBy}` : d.repositoryName}</span>
                    <span title={formatDate(d.linkedAt)}>{formatRelativeTime(d.linkedAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active Branches Section */}
      {branches.length > 0 && (
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-emerald-500" />
              <span>Active Repository Branches</span>
            </h2>
            <span className="text-[11px] text-slate-400">{branches.length} branches</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {branches.map((b: LinkedBranch) => (
              <div
                key={b.id}
                className="min-w-0 p-3 bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 rounded-lg flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1 truncate space-y-0.5">
                  <div className="flex items-center gap-2 truncate">
                    <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {b.name}
                    </span>
                    {b.linkedByName && (
                      <Link
                        to={`/board?issue=${encodeURIComponent(b.linkedByName)}`}
                        className="text-[10px] font-mono font-bold text-brand-600 dark:text-brand-400 bg-brand-500/10 px-1 rounded flex-shrink-0 hover:bg-brand-500/20 transition-colors"
                        title={`Open ${b.linkedByName}`}
                      >
                        {b.linkedByName}
                      </Link>
                    )}
                    {b.lastCommitSha && (
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-200 dark:bg-slate-700 px-1 rounded flex-shrink-0">
                        {b.lastCommitSha.substring(0, 7)}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400 block truncate">
                    {b.repositoryName}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
