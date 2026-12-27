import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  ListTodo, 
  Search, 
  Plus, 
  Clock, 
  Bookmark, 
  Bug, 
  CheckSquare, 
  GripVertical, 
  Flame,
  Filter
} from 'lucide-react';
import { useBoard } from '@/features/board/hooks/useBoard';
import { useProject } from '@/store/projectStore';
import { BoardCard, CreateIssuePayload, IssueStatus, IssueType } from '@/features/board/types/board.types';
import { boardApi } from '@/features/board/services/boardApi';
import { IssueDetailModal } from '@/features/board/components/IssueDetailModal';
import { CreateIssueModal } from '@/features/board/components/CreateIssueModal';
import { Loader } from '@/components/ui/Loader';
import { ConflictToastContainer } from '@/features/board/components/ConflictToast';
import { ToastMessage } from '@/types/global';

export const BacklogPlanningView: React.FC = () => {
  const { currentProject } = useProject();
  const { board, isLoading, createIssue, refetch } = useBoard(currentProject.id);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<IssueType | 'ALL'>('ALL');
  const [selectedCardForDetail, setSelectedCardForDetail] = useState<BoardCard | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [initialStatusForCreate, setInitialStatusForCreate] = useState<IssueStatus>('BACKLOG');
  const [quickTitle, setQuickTitle] = useState('');
  const [isSubmittingQuick, setIsSubmittingQuick] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const isServerSearchActive = Boolean(searchQuery.trim()) || selectedType !== 'ALL';

  const { data: searchResultPage } = useQuery({
    queryKey: ['project-issues-search', currentProject.id, searchQuery.trim(), selectedType],
    enabled: Boolean(currentProject.id) && isServerSearchActive,
    queryFn: () =>
      boardApi.searchIssues(currentProject.id, {
        search: searchQuery.trim() || undefined,
        type: selectedType !== 'ALL' ? [selectedType] : undefined,
        size: 100,
      }),
    staleTime: 3000,
  });

  const serverCards = useMemo<BoardCard[]>(() => {
    if (!searchResultPage?.content) return [];
    return searchResultPage.content.map((item) => ({
      id: item.id,
      projectId: item.projectId,
      projectKey: item.projectKey,
      issueNumber: item.issueNumber,
      formattedKey: item.issueKey || `${item.projectKey}-${item.issueNumber}`,
      title: item.title,
      issueType: item.issueType,
      status: item.status,
      priority: item.priority,
      assigneeId: item.assigneeId,
      dueDate: item.dueDate,
      storyPoints: item.storyPoints,
      version: item.version,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      commentCount: 0,
      attachmentCount: 0,
      prCount: 0,
      commitCount: 0,
      branchCount: 0,
    }));
  }, [searchResultPage]);

  const addToast = (title: string, message: string, type: ToastMessage['type'] = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Group issues into Active Sprint vs Backlog (uses server-side search when filtering)
  const sprintIssues = useMemo(() => {
    if (isServerSearchActive) {
      return serverCards.filter((item) =>
        item.status === 'TO_DO' || item.status === 'IN_PROGRESS' || item.status === 'IN_REVIEW'
      );
    }
    if (!board?.columns) return [];
    return [
      ...(board.columns.TO_DO || []),
      ...(board.columns.IN_PROGRESS || []),
      ...(board.columns.IN_REVIEW || []),
    ];
  }, [board, isServerSearchActive, serverCards]);

  const backlogIssues = useMemo(() => {
    if (isServerSearchActive) {
      return serverCards.filter((item) => item.status === 'BACKLOG');
    }
    if (!board?.columns) return [];
    return board.columns.BACKLOG || [];
  }, [board, isServerSearchActive, serverCards]);

  const sprintPoints = useMemo(() => {
    return sprintIssues.reduce((acc, curr) => acc + (curr.storyPoints || 0), 0);
  }, [sprintIssues]);

  const backlogPoints = useMemo(() => {
    return backlogIssues.reduce((acc, curr) => acc + (curr.storyPoints || 0), 0);
  }, [backlogIssues]);

  const unestimatedCount = useMemo(() => {
    return [...sprintIssues, ...backlogIssues].filter((i) => !i.storyPoints).length;
  }, [sprintIssues, backlogIssues]);

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;

    setIsSubmittingQuick(true);
    try {
      await createIssue({
        payload: {
          title: quickTitle.trim(),
          issueType: 'TASK',
          priority: 'MEDIUM',
          storyPoints: 3,
        },
        initialStatus: 'BACKLOG',
      });
      setQuickTitle('');
      addToast('Issue Created', `Added to ${currentProject.projectKey} Backlog`, 'success');
      refetch();
    } catch {
      addToast('Creation Failed', 'Could not create quick issue.', 'error');
    } finally {
      setIsSubmittingQuick(false);
    }
  };

  const handleCreateModalSubmit = async (payload: CreateIssuePayload, status: IssueStatus) => {
    await createIssue({ payload, initialStatus: status });
    addToast('Issue Created', `Issue added in ${status}`, 'success');
    refetch();
  };

  const handleQuickTransition = async (e: React.MouseEvent, card: BoardCard, targetStatus: IssueStatus) => {
    e.stopPropagation();
    try {
      await boardApi.transitionIssue(card.id, {
        targetStatus,
        version: card.version,
      });
      addToast(
        'Status Updated',
        `${card.formattedKey} moved to ${targetStatus === 'TO_DO' ? 'Sprint 14' : targetStatus}`,
        'success'
      );
      refetch();
    } catch (err: any) {
      addToast('Transition Failed', err?.message || 'Could not transition issue.', 'error');
    }
  };

  const renderTypeIcon = (type: IssueType) => {
    switch (type) {
      case 'BUG':
        return <Bug className="w-3.5 h-3.5 text-rose-500" />;
      case 'STORY':
        return <Bookmark className="w-3.5 h-3.5 text-emerald-500" />;
      case 'TASK':
      default:
        return <CheckSquare className="w-3.5 h-3.5 text-blue-500" />;
    }
  };

  const renderStatusBadge = (status: IssueStatus) => {
    switch (status) {
      case 'IN_PROGRESS':
        return <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-amber-500/20 text-amber-700 dark:text-amber-400">IN PROGRESS</span>;
      case 'IN_REVIEW':
        return <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-purple-500/20 text-purple-700 dark:text-purple-400">IN REVIEW</span>;
      case 'TO_DO':
        return <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-blue-500/20 text-blue-700 dark:text-blue-400">TO DO</span>;
      case 'DONE':
        return <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">DONE</span>;
      case 'BACKLOG':
      default:
        return <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">BACKLOG</span>;
    }
  };

  if (!currentProject.id) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[400px] p-6 text-center text-slate-400">
        <ListTodo className="w-8 h-8 mb-2 opacity-60" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No project selected</p>
        <p className="text-xs mt-1">Select or create a project to manage its sprint backlog.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F4F5F7] dark:bg-slate-950 p-6 space-y-6 overflow-y-auto">
      {/* Velocity & Planning Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#D0D6E0] dark:border-slate-800 shadow-[0_1px_3px_rgba(15,16,17,0.05)] dark:shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Sprint Planning & Backlog</span>
              <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400 bg-brand-500/10 px-2 py-0.5 rounded">
                {currentProject.projectKey}
              </span>
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Prioritize backlog items into active sprints. Velocity calibrated to 45 story points per iteration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span className="text-slate-500 dark:text-slate-400">Active Sprint:</span>
            <span className="font-mono font-bold text-brand-600 dark:text-brand-400">
              {sprintPoints} / 45 pts
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-500 dark:text-slate-400">Backlog Pool:</span>
            <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
              {backlogIssues.length} issues ({backlogPoints} pts)
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <span className="text-slate-500 dark:text-slate-400">Unestimated:</span>
            <span className="font-mono font-bold text-amber-500">{unestimatedCount}</span>
          </div>

          <button
            onClick={() => {
              setInitialStatusForCreate('BACKLOG');
              setIsCreateOpen(true);
            }}
            className="px-3.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Issue</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
        <div className="flex items-center gap-2 flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search backlog by title or key..."
            className="w-full bg-transparent border-none text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as any)}
            className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-slate-700 dark:text-slate-300"
          >
            <option value="ALL">All Types</option>
            <option value="TASK">Tasks</option>
            <option value="BUG">Bugs</option>
            <option value="STORY">Stories</option>
          </select>
        </div>
      </div>

      {isLoading && !board ? (
        <div className="py-20 flex justify-center">
          <Loader size="lg" text="Loading sprint backlog projections..." />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active Sprint Container */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Sprint 14 (Active Iteration)
                </h2>
                <span className="text-[11px] font-mono text-slate-400">
                  {sprintIssues.length} issues committed
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="px-2 py-0.5 rounded bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold">
                  {sprintPoints} Points
                </span>
                <button
                  onClick={() => addToast('Sprint Actions', 'Sprint 14 active. Scheduled end in 8 days.', 'info')}
                  className="px-2.5 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-[11px] hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
                >
                  Sprint Settings
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {sprintIssues.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">
                  No issues committed in Sprint 14 matching filter.
                </div>
              ) : (
                sprintIssues.slice(0, 30).map((issue) => (
                  <div
                    key={issue.id}
                    onClick={() => setSelectedCardForDetail(issue)}
                    className="p-3.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                      {renderTypeIcon(issue.issueType)}
                      <span className="font-mono font-bold text-brand-600 dark:text-brand-400 shrink-0">
                        {issue.formattedKey}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-xl">
                        {issue.title}
                      </span>
                      {issue.prCount > 0 && (
                        <span className="px-1.5 py-0.2 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 font-mono text-[10px] shrink-0 font-semibold">
                          PR #{issue.prCount}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        onClick={(e) => handleQuickTransition(e, issue, 'BACKLOG')}
                        title="Send back to Product Backlog"
                        className="opacity-0 group-hover:opacity-100 text-[10px] font-semibold text-slate-500 hover:text-rose-600 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-2 py-0.5 rounded transition-all"
                      >
                        Backlog
                      </button>
                      {renderStatusBadge(issue.status)}
                      <span className="font-mono font-bold text-slate-600 dark:text-slate-400 text-[11px]">
                        {issue.storyPoints ? `${issue.storyPoints} pts` : '-'}
                      </span>
                      <div className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-[10px]">
                        {issue.assigneeName ? issue.assigneeName.charAt(0).toUpperCase() : '?'}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Product Backlog Bucket */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ListTodo className="w-4 h-4 text-slate-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Product Backlog (Unplanned Pool)
                </h2>
                <span className="text-[11px] font-mono text-slate-400">
                  {backlogIssues.length} issues ({backlogPoints} pts total)
                </span>
              </div>
            </div>

            {/* Quick Issue Input Form */}
            <form onSubmit={handleQuickCreate} className="p-3 bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 flex gap-2">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="+ What needs to be done? Press Enter to quick-add to backlog..."
                disabled={isSubmittingQuick}
                className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
              <button
                type="submit"
                disabled={!quickTitle.trim() || isSubmittingQuick}
                className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold text-xs transition-colors shrink-0"
              >
                {isSubmittingQuick ? 'Adding...' : 'Add to Backlog'}
              </button>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {backlogIssues.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">
                  Backlog is empty or all items match other statuses.
                </div>
              ) : (
                backlogIssues.slice(0, 50).map((issue) => (
                  <div
                    key={issue.id}
                    onClick={() => setSelectedCardForDetail(issue)}
                    className="p-3.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                      {renderTypeIcon(issue.issueType)}
                      <span className="font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0">
                        {issue.formattedKey}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-xl">
                        {issue.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        onClick={(e) => handleQuickTransition(e, issue, 'TO_DO')}
                        title="Commit to Sprint 14"
                        className="opacity-0 group-hover:opacity-100 text-[10px] font-semibold text-brand-600 dark:text-brand-400 hover:text-white bg-brand-500/10 hover:bg-brand-600 px-2 py-0.5 rounded transition-all"
                      >
                        + Sprint
                      </button>
                      <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500">
                        BACKLOG
                      </span>
                      <span className="font-mono font-bold text-slate-600 dark:text-slate-400 text-[11px]">
                        {issue.storyPoints ? `${issue.storyPoints} pts` : '-'}
                      </span>
                      <div className="w-6 h-6 rounded-full border border-dashed border-slate-300 dark:border-slate-600 text-[10px] flex items-center justify-center font-bold text-slate-500">
                        {issue.assigneeName ? issue.assigneeName.charAt(0).toUpperCase() : '?'}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Issue Modal */}
      <CreateIssueModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateModalSubmit}
        initialStatus={initialStatusForCreate}
      />

      {/* Issue Detail Modal */}
      <IssueDetailModal
        card={selectedCardForDetail}
        isOpen={!!selectedCardForDetail}
        onClose={() => setSelectedCardForDetail(null)}
        onStatusChanged={(cardId, newStatus, newVersion) => {
          if (selectedCardForDetail && selectedCardForDetail.id === cardId) {
            setSelectedCardForDetail({
              ...selectedCardForDetail,
              status: newStatus,
              version: newVersion,
            });
          }
          refetch();
        }}
        onErrorToast={addToast}
      />

      <ConflictToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
