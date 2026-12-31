import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BoardCard,
  CreateIssuePayload,
  IssuePriority,
  IssueStatus,
  IssueType,
} from '../types/board.types';
import { ToastMessage } from '@/types/global';
import { COLUMN_DEFINITIONS } from '@/constants/app.constants';
import { useBoard } from '../hooks/useBoard';
import { useIssueTransitions } from '../hooks/useIssueTransitions';
import { BoardColumn } from './BoardColumn';
import { BoardToolbar } from './BoardToolbar';
import { ConflictToastContainer } from './ConflictToast';
import { CreateIssueModal } from './CreateIssueModal';
import { IssueDetailModal } from './IssueDetailModal';
import { Loader } from '@/components/ui/Loader';
import { ApiError } from '@/services/api/interceptors';
import { useProject } from '@/store/projectStore';
import { useBoardUi } from '@/store/boardUiStore';
import { useTheme } from '@/app/providers/ThemeProvider';
import { useNotifications } from '@/features/notification';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Moon, Sun } from 'lucide-react';

interface KanbanBoardProps {
  projectId?: string;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({ projectId }) => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isDark, toggleTheme } = useTheme();
  const {
    projects,
    currentWorkspace,
    currentProject,
    setProject,
  } = useProject();
  const {
    simulateConflict,
    setCreateWorkspaceOpen,
    setCreateProjectOpen,
    setNotificationOpen,
  } = useBoardUi();

  const { data: notificationData } = useNotifications(0, 1);
  const unreadCount = notificationData?.unreadCount ?? 0;

  const activeProjectId = projectId || currentProject.id;
  const hasWorkspace = Boolean(currentWorkspace.id);
  const hasProject = Boolean(activeProjectId);

  const workspaceProjects = useMemo(
    () => projects.filter((p) => p.workspaceId === currentWorkspace.id),
    [projects, currentWorkspace.id]
  );

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPriority, setSelectedPriority] = useState<IssuePriority | 'ALL'>('ALL');
  const [selectedType, setSelectedType] = useState<IssueType | 'ALL'>('ALL');
  const [onlyWithPRs, setOnlyWithPRs] = useState(false);

  // Drag & Drop State
  const [draggedCard, setDraggedCard] = useState<BoardCard | null>(null);

  // Modals & Toasts State
  const [selectedCardForDetail, setSelectedCardForDetail] = useState<BoardCard | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [initialColumnForCreate, setInitialColumnForCreate] = useState<IssueStatus>('BACKLOG');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((title: string, message: string, type: ToastMessage['type'] = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Keyboard Shortcuts: 'C' for Create Issue (when project exists), 'Escape' to close modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if ((e.key === 'c' || e.key === 'C') && hasProject) {
        e.preventDefault();
        setInitialColumnForCreate('BACKLOG');
        setIsCreateOpen(true);
      }
      if (e.key === 'Escape') {
        setIsCreateOpen(false);
        setSelectedCardForDetail(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasProject]);

  // Board Hook
  const { board, isLoading, createIssue } = useBoard(activeProjectId);

  // Transition Hook
  const transitionMutation = useIssueTransitions(
    activeProjectId,
    (err: ApiError, card: BoardCard) => {
      if (err.status === 409) {
        addToast(
          'Optimistic Concurrency Conflict (409)',
          `Issue was modified by another user concurrently. The card "${card.formattedKey}" has been reverted to its original column.`,
          'warning'
        );
      } else if (err.status === 400) {
        addToast(
          'Workflow State Machine Denied (400)',
          err.message || 'Transition disallowed by finite state machine rules.',
          'error'
        );
      } else {
        addToast('Transition Failed', err.message || 'Could not transition issue. Card rolled back.', 'error');
      }
    },
    (updatedCard: BoardCard) => {
      addToast(
        'Card Transitioned',
        `${updatedCard.formattedKey} moved to ${updatedCard.status} (version ${updatedCard.version})`,
        'success'
      );
    }
  );

  // Open issue modal when navigated with ?issue=NEX-1
  useEffect(() => {
    const issueParam = searchParams.get('issue');
    if (!issueParam || !board?.columns) return;

    const allCards = Object.values(board.columns).flat();
    const matched = allCards.find(
      (c) =>
        c.formattedKey?.toLowerCase() === issueParam.toLowerCase() ||
        c.id === issueParam
    );
    if (matched) {
      setSelectedCardForDetail(matched);
      const next = new URLSearchParams(searchParams);
      next.delete('issue');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, board, setSearchParams]);

  // Handle Drag & Drop
  const handleDragStart = (_e: React.DragEvent, card: BoardCard) => {
    setDraggedCard(card);
  };

  const handleDropOnColumn = (targetStatus: IssueStatus) => {
    if (!draggedCard) return;
    if (draggedCard.status === targetStatus) {
      setDraggedCard(null);
      return;
    }

    transitionMutation.mutate({
      card: draggedCard,
      targetStatus,
      triggerConflict: simulateConflict,
    });

    setDraggedCard(null);
  };

  // Create Issue Handler
  const handleCreateIssue = async (payload: CreateIssuePayload, initialStatus: IssueStatus) => {
    const created = await createIssue({ payload, initialStatus });
    addToast(
      'Issue Created',
      `${created.issueKey || 'New Issue'} created in ${initialStatus}`,
      'success'
    );
  };

  // Filtered Cards per Column
  const filteredColumns = useMemo(() => {
    if (!board) return {} as Record<IssueStatus, BoardCard[]>;

    const result: Record<IssueStatus, BoardCard[]> = {
      BACKLOG: [],
      TO_DO: [],
      IN_PROGRESS: [],
      IN_REVIEW: [],
      DONE: [],
      ARCHIVED: [],
    };

    const query = searchQuery.trim().toLowerCase();

    for (const col of COLUMN_DEFINITIONS) {
      const cardsInCol = board.columns[col.status] || [];
      result[col.status] = cardsInCol.filter((card) => {
        if (query) {
          const matchKey = card.formattedKey.toLowerCase().includes(query);
          const matchTitle = card.title.toLowerCase().includes(query);
          if (!matchKey && !matchTitle) return false;
        }

        if (selectedPriority !== 'ALL' && card.priority !== selectedPriority) {
          return false;
        }

        if (selectedType !== 'ALL' && card.issueType !== selectedType) {
          return false;
        }

        if (onlyWithPRs && card.prCount === 0) {
          return false;
        }

        return true;
      });
    }

    return result;
  }, [board, searchQuery, selectedPriority, selectedType, onlyWithPRs]);

  const totalVisible = useMemo(() => {
    return Object.values(filteredColumns).reduce((acc, cards) => acc + cards.length, 0);
  }, [filteredColumns]);

  const totalAll = board?.totalIssues || 0;
  const hasFilters =
    searchQuery !== '' || selectedPriority !== 'ALL' || selectedType !== 'ALL' || onlyWithPRs;

  const handleProjectSelectChange = (selectedId: string) => {
    const target = workspaceProjects.find((p) => p.id === selectedId);
    if (!target) return;
    setProject(target);
    queryClient.invalidateQueries({ queryKey: ['board'] });
    queryClient.invalidateQueries({ queryKey: ['project-development-overview'] });
    queryClient.invalidateQueries({ queryKey: ['project-members'] });
    queryClient.invalidateQueries({ queryKey: ['project-repositories'] });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50 dark:bg-[#0C0F15]">
      {/* Board Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 pt-[18px] pb-[14px] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="m-0">
            <select
              aria-label="Project"
              value={hasProject ? activeProjectId : ''}
              disabled={!hasProject}
              onChange={(e) => handleProjectSelectChange(e.target.value)}
              className="h-10 max-w-full px-2.5 rounded-lg border border-slate-200 dark:border-[#2A3240] bg-white dark:bg-[#131821] text-slate-900 dark:text-[#E7EAF0] text-[20px] font-bold cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#5457CD] disabled:cursor-default"
            >
              {hasProject ? (
                workspaceProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))
              ) : (
                <option value="">No project</option>
              )}
            </select>
          </h1>

          <span className="text-[13px] text-slate-500 dark:text-[#99A3B5]">
            {hasProject
              ? hasFilters
                ? `${totalVisible} of ${totalAll} issues`
                : `${totalAll} ${totalAll === 1 ? 'issue' : 'issues'}`
              : 'Not set up yet'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNotificationOpen(true)}
            aria-label="Notifications"
            title="Notifications"
            className="relative w-9 h-9 rounded-lg border border-slate-200 dark:border-[#2A3240] bg-transparent text-slate-600 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#161B25] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Bell className="w-[17px] h-[17px]" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-[#5457CD] text-[9px] font-mono font-bold text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Switch theme"
            title="Switch theme"
            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-[#2A3240] bg-transparent text-slate-600 dark:text-[#B7BFCD] hover:bg-slate-100 dark:hover:bg-[#161B25] flex items-center justify-center transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-[17px] h-[17px]" /> : <Moon className="w-[17px] h-[17px]" />}
          </button>

          {hasProject && (
            <button
              type="button"
              onClick={() => {
                setInitialColumnForCreate('BACKLOG');
                setIsCreateOpen(true);
              }}
              className="h-9 px-3.5 rounded-lg bg-[#5457CD] hover:bg-[#6366F1] text-white font-semibold text-sm flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <span>New issue</span>
              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#3F42A8] hidden sm:inline">
                C
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Setup State (shown when user has no workspace or no project) */}
      {!hasWorkspace || !hasProject ? (
        <div className="flex-1 flex items-center justify-center px-6 py-8 border-t border-slate-200 dark:border-[#222935]">
          <section className="w-full max-w-[580px] rounded-xl bg-white dark:bg-[#11151D] border border-slate-200 dark:border-[#222935] overflow-hidden">
            <div className="px-5 py-[22px]">
              <h2 className="text-[18px] font-bold text-slate-900 dark:text-[#E7EAF0] m-0">
                Set up your board
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-[#99A3B5]">
                Three steps before your first issue appears here.
              </p>
            </div>

            <ol className="list-none m-0 p-0">
              {/* Step 1: Create a workspace */}
              <li className="flex flex-wrap items-center gap-3.5 px-5 py-4 border-t border-slate-200 dark:border-[#222935]">
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-semibold text-[13px] shrink-0 ${
                    hasWorkspace
                      ? 'bg-emerald-500 text-white border border-emerald-500'
                      : 'border border-slate-300 dark:border-[#394253] text-slate-700 dark:text-[#E7EAF0]'
                  }`}
                >
                  {hasWorkspace ? <Check className="w-3.5 h-3.5" /> : '1'}
                </span>
                <div className="flex-1 min-w-[200px]">
                  <div className="font-semibold text-slate-900 dark:text-[#E7EAF0]">
                    Create a workspace
                  </div>
                  <div className="text-[13px] text-slate-500 dark:text-[#99A3B5] mt-0.5">
                    The home for your team and its projects.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={hasWorkspace}
                  onClick={() => setCreateWorkspaceOpen(true)}
                  className={`min-h-[36px] px-3.5 rounded-lg text-sm font-semibold transition-colors ${
                    hasWorkspace
                      ? 'border border-slate-200 dark:border-[#2A3240] bg-transparent text-slate-400 dark:text-[#7F899B] cursor-default'
                      : 'bg-[#5457CD] hover:bg-[#6366F1] text-white cursor-pointer'
                  }`}
                >
                  {hasWorkspace ? 'Done' : 'Create workspace'}
                </button>
              </li>

              {/* Step 2: Add a project */}
              <li className="flex flex-wrap items-center gap-3.5 px-5 py-4 border-t border-slate-200 dark:border-[#222935]">
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-semibold text-[13px] shrink-0 ${
                    hasProject
                      ? 'bg-emerald-500 text-white border border-emerald-500'
                      : 'border border-slate-300 dark:border-[#394253] text-slate-700 dark:text-[#E7EAF0]'
                  }`}
                >
                  {hasProject ? <Check className="w-3.5 h-3.5" /> : '2'}
                </span>
                <div className="flex-1 min-w-[200px]">
                  <div className="font-semibold text-slate-900 dark:text-[#E7EAF0]">
                    Add a project
                  </div>
                  <div className="text-[13px] text-slate-500 dark:text-[#99A3B5] mt-0.5">
                    Each project gets its own board and backlog.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!hasWorkspace || hasProject}
                  onClick={() => setCreateProjectOpen(true)}
                  className={`min-h-[36px] px-3.5 rounded-lg text-sm font-semibold transition-colors ${
                    hasWorkspace && !hasProject
                      ? 'bg-[#5457CD] hover:bg-[#6366F1] text-white cursor-pointer'
                      : 'border border-slate-200 dark:border-[#2A3240] bg-transparent text-slate-400 dark:text-[#7F899B] cursor-not-allowed'
                  }`}
                >
                  {hasProject ? 'Done' : 'Add project'}
                </button>
              </li>

              {/* Step 3: Create your first issue */}
              <li className="flex flex-wrap items-center gap-3.5 px-5 py-4 border-t border-slate-200 dark:border-[#222935]">
                <span className="w-7 h-7 rounded-full border border-slate-300 dark:border-[#394253] flex items-center justify-center font-semibold text-[13px] text-slate-700 dark:text-[#E7EAF0] shrink-0">
                  3
                </span>
                <div className="flex-1 min-w-[200px]">
                  <div className="font-semibold text-slate-900 dark:text-[#E7EAF0]">
                    Create your first issue
                  </div>
                  <div className="text-[13px] text-slate-500 dark:text-[#99A3B5] mt-0.5">
                    Press C once a project exists.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!hasProject}
                  onClick={() => {
                    setInitialColumnForCreate('BACKLOG');
                    setIsCreateOpen(true);
                  }}
                  className={`min-h-[36px] px-3.5 rounded-lg text-sm font-semibold transition-colors ${
                    hasProject
                      ? 'bg-[#5457CD] hover:bg-[#6366F1] text-white cursor-pointer'
                      : 'border border-slate-200 dark:border-[#2A3240] bg-transparent text-slate-400 dark:text-[#7F899B] cursor-not-allowed'
                  }`}
                >
                  New issue
                </button>
              </li>
            </ol>
          </section>
        </div>
      ) : (
        <>
          {/* Board Toolbar */}
          <BoardToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedPriority={selectedPriority}
            onPriorityChange={setSelectedPriority}
            selectedType={selectedType}
            onTypeChange={setSelectedType}
            onlyWithPRs={onlyWithPRs}
            onToggleOnlyWithPRs={() => setOnlyWithPRs(!onlyWithPRs)}
            onResetFilters={() => {
              setSearchQuery('');
              setSelectedPriority('ALL');
              setSelectedType('ALL');
              setOnlyWithPRs(false);
            }}
          />

          {/* Main Board View */}
          <div className="flex-1 p-6 overflow-x-auto overflow-y-auto bg-[#F4F5F7] dark:bg-[#020617] select-none">
            {isLoading && !board ? (
              <div className="flex-1 flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
                <Loader size="lg" text="Loading board projections..." />
              </div>
            ) : (
              <div className="grid grid-flow-col auto-cols-[320px] gap-4 w-max items-start">
                {COLUMN_DEFINITIONS.map((col) => (
                  <BoardColumn
                    key={col.status}
                    status={col.status}
                    title={col.title}
                    dotColor={col.dotColor}
                    cards={filteredColumns[col.status] || []}
                    onCardClick={(card) => setSelectedCardForDetail(card)}
                    onDragStart={handleDragStart}
                    onDrop={handleDropOnColumn}
                    onAddIssueClick={(status) => {
                      setInitialColumnForCreate(status);
                      setIsCreateOpen(true);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Create Issue Modal */}
      <CreateIssueModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateIssue}
        initialStatus={initialColumnForCreate}
      />

      {/* Issue Detail Modal */}
      <IssueDetailModal
        card={selectedCardForDetail}
        isOpen={Boolean(selectedCardForDetail)}
        onClose={() => setSelectedCardForDetail(null)}
        onStatusChanged={(cardId, newStatus, newVersion) => {
          if (selectedCardForDetail && selectedCardForDetail.id === cardId) {
            setSelectedCardForDetail({
              ...selectedCardForDetail,
              status: newStatus,
              version: newVersion,
            });
          }
        }}
        onErrorToast={addToast}
      />

      {/* Conflict / Feedback Toast Notifications */}
      <ConflictToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
