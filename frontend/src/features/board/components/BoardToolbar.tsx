import React from 'react';
import { IssuePriority, IssueType } from '../types/board.types';
import { Search, X, GitPullRequest } from 'lucide-react';

interface BoardToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedPriority: IssuePriority | 'ALL';
  onPriorityChange: (priority: IssuePriority | 'ALL') => void;
  selectedType: IssueType | 'ALL';
  onTypeChange: (type: IssueType | 'ALL') => void;
  onlyWithPRs: boolean;
  onToggleOnlyWithPRs: () => void;
  onResetFilters: () => void;
}

export const BoardToolbar: React.FC<BoardToolbarProps> = ({
  searchQuery,
  onSearchChange,
  selectedPriority,
  onPriorityChange,
  selectedType,
  onTypeChange,
  onlyWithPRs,
  onToggleOnlyWithPRs,
  onResetFilters,
}) => {
  const hasActiveFilters =
    searchQuery !== '' || selectedPriority !== 'ALL' || selectedType !== 'ALL' || onlyWithPRs;

  return (
    <div className="flex flex-wrap items-center gap-2 px-6 pb-4 border-b border-slate-200 dark:border-[#222935] bg-slate-50 dark:bg-[#0C0F15] shrink-0">
      {/* Search Input */}
      <div className="relative flex-1 min-w-[220px] max-w-[340px]">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#99A3B5]" />
        <input
          type="text"
          aria-label="Search by key or title"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search key or title, e.g. NT-101"
          className="w-full h-[34px] pl-8 pr-7 rounded-[7px] text-[13px] bg-white dark:bg-[#131821] border border-slate-200 dark:border-[#2A3240] text-slate-900 dark:text-[#E7EAF0] placeholder-slate-400 dark:placeholder-[#99A3B5] focus:outline-none focus:ring-1 focus:ring-[#5457CD]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-[#E7EAF0]"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Priority Filter */}
      <select
        aria-label="Priority"
        value={selectedPriority}
        onChange={(e) => onPriorityChange(e.target.value as IssuePriority | 'ALL')}
        className="h-[34px] px-2.5 rounded-[7px] text-[13px] bg-white dark:bg-[#131821] border border-slate-200 dark:border-[#2A3240] text-slate-900 dark:text-[#E7EAF0] focus:outline-none focus:ring-1 focus:ring-[#5457CD] cursor-pointer"
      >
        <option value="ALL">All priorities</option>
        <option value="URGENT">Urgent</option>
        <option value="HIGH">High</option>
        <option value="MEDIUM">Medium</option>
        <option value="LOW">Low</option>
      </select>

      {/* Type Filter */}
      <select
        aria-label="Type"
        value={selectedType}
        onChange={(e) => onTypeChange(e.target.value as IssueType | 'ALL')}
        className="h-[34px] px-2.5 rounded-[7px] text-[13px] bg-white dark:bg-[#131821] border border-slate-200 dark:border-[#2A3240] text-slate-900 dark:text-[#E7EAF0] focus:outline-none focus:ring-1 focus:ring-[#5457CD] cursor-pointer"
      >
        <option value="ALL">All types</option>
        <option value="TASK">Task</option>
        <option value="BUG">Bug</option>
        <option value="STORY">Story</option>
        <option value="EPIC">Epic</option>
      </select>

      {/* Linked PRs Toggle */}
      <button
        type="button"
        onClick={onToggleOnlyWithPRs}
        className={`h-[34px] px-3 rounded-[7px] text-[13px] border flex items-center gap-1.5 transition-colors cursor-pointer ${
          onlyWithPRs
            ? 'bg-[#222644] border-[#5457CD] text-[#C8CBFF] font-medium'
            : 'bg-white dark:bg-[#131821] border-slate-200 dark:border-[#2A3240] text-slate-700 dark:text-[#E7EAF0] hover:border-slate-300 dark:hover:border-[#394253]'
        }`}
      >
        <GitPullRequest className="w-3.5 h-3.5" />
        <span>Linked PRs</span>
      </button>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={onResetFilters}
          className="text-xs text-[#5457CD] dark:text-[#A9ADFF] hover:underline px-1.5 font-medium cursor-pointer"
        >
          Clear filters
        </button>
      )}
    </div>
  );
};
