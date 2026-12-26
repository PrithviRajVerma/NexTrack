import React from 'react';
import { BoardCard as BoardCardType, IssuePriority, IssueType } from '../types/board.types';
import { formatDate } from '@/utils/formatDate';
import {
  AlertCircle,
  ArrowUp,
  ArrowDown,
  Minus,
  MessageSquare,
  GitPullRequest,
  GitCommit,
  GitBranch,
  Bookmark,
  CheckSquare,
  Bug,
  Layers,
  Calendar,
  Paperclip,
} from 'lucide-react';

interface BoardCardProps {
  card: BoardCardType;
  onClick: (card: BoardCardType) => void;
  onDragStart: (e: React.DragEvent, card: BoardCardType) => void;
}

export const BoardCard: React.FC<BoardCardProps> = ({ card, onClick, onDragStart }) => {
  const renderPriority = (priority: IssuePriority) => {
    switch (priority) {
      case 'URGENT':
        return (
          <span className="text-rose-500 dark:text-[#FF9A8F] font-semibold flex items-center gap-1" title="Urgent Priority">
            <AlertCircle className="w-3 h-3" />
          </span>
        );
      case 'HIGH':
        return (
          <span className="text-orange-500 dark:text-[#FF9A8F] font-semibold flex items-center gap-1" title="High Priority">
            <ArrowUp className="w-3 h-3" />
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="text-amber-500 dark:text-[#F2C265] font-semibold flex items-center gap-1" title="Medium Priority">
            <Minus className="w-3 h-3" />
          </span>
        );
      case 'LOW':
        return (
          <span className="text-sky-500 dark:text-[#8FC7FF] font-semibold flex items-center gap-1" title="Low Priority">
            <ArrowDown className="w-3 h-3" />
          </span>
        );
    }
  };

  const renderTypeIcon = (type: IssueType) => {
    switch (type) {
      case 'BUG':
        return <Bug className="w-3.5 h-3.5 text-rose-500 dark:text-[#FF9A8F]" />;
      case 'STORY':
        return <Bookmark className="w-3.5 h-3.5 text-emerald-500" />;
      case 'EPIC':
        return <Layers className="w-3.5 h-3.5 text-purple-500" />;
      case 'TASK':
      default:
        return <CheckSquare className="w-3.5 h-3.5 text-blue-500" />;
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name) return '?';
    return name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <article
      draggable
      onDragStart={(e) => onDragStart(e, card)}
      onClick={() => onClick(card)}
      className="bg-white dark:bg-[#0F172A] p-3 rounded-[8px] border border-[#D0D6E0] dark:border-[#1E293B] hover:border-[#5457CD] dark:hover:border-[#5457CD] shadow-[0_1px_2px_rgba(15,16,17,0.05)] dark:shadow-none cursor-grab active:cursor-grabbing transition-colors duration-150 group select-none"
    >
      {/* Top Header: Type, Key, Story Points, Priority */}
      <div className="flex items-center justify-between text-[11px] mb-2">
        <div className="flex items-center gap-1.5">
          {renderTypeIcon(card.issueType)}
          <span className="font-mono font-medium text-slate-500 dark:text-[#99A3B5] group-hover:text-[#5457CD] dark:group-hover:text-[#C8CBFF] transition-colors">
            {card.formattedKey}
          </span>
          {card.storyPoints !== null && card.storyPoints !== undefined && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#252D3B] text-slate-600 dark:text-[#C3CAD8] font-medium">
              {card.storyPoints}pt
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">{renderPriority(card.priority)}</div>
      </div>

      {/* Title */}
      <h3 className="text-[13px] font-medium text-slate-800 dark:text-[#E7EAF0] leading-[1.45] mb-2.5 group-hover:text-[#5457CD] dark:group-hover:text-white transition-colors line-clamp-2">
        {card.title}
      </h3>

      {/* Footer Info: Comments, Attachments, PRs, Commits, Branches, Due Date, Assignee Avatar */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-[#1E293B] text-[11px] text-slate-500 dark:text-[#99A3B5]">
        <div className="flex items-center gap-2.5 flex-wrap">
          {card.commentCount > 0 && (
            <span className="flex items-center gap-1">
              <MessageSquare className="w-3 h-3" />
              <span>{card.commentCount}</span>
            </span>
          )}
          {card.attachmentCount > 0 && (
            <span className="flex items-center gap-1" title={`${card.attachmentCount} attachments`}>
              <Paperclip className="w-3 h-3" />
              <span>{card.attachmentCount}</span>
            </span>
          )}
          {card.prCount > 0 && (
            <span className="flex items-center gap-1 text-purple-600 dark:text-[#C8CBFF]" title={`${card.prCount} pull requests`}>
              <GitPullRequest className="w-3 h-3" />
              <span>{card.prCount}</span>
            </span>
          )}
          {card.commitCount > 0 && (
            <span className="flex items-center gap-1 text-blue-600 dark:text-[#8FC7FF]" title={`${card.commitCount} commits`}>
              <GitCommit className="w-3 h-3" />
              <span>{card.commitCount}</span>
            </span>
          )}
          {card.branchCount > 0 && (
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400" title={`${card.branchCount} branches`}>
              <GitBranch className="w-3 h-3" />
              <span>{card.branchCount}</span>
            </span>
          )}
          {card.dueDate && (
            <span className="flex items-center gap-1 text-[10px]">
              <Calendar className="w-3 h-3" />
              <span>{formatDate(card.dueDate)}</span>
            </span>
          )}
        </div>

        {/* Assignee Avatar */}
        <div
          className={`w-[22px] h-[22px] rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${
            card.assigneeName
              ? 'bg-[#5457CD] text-white'
              : 'bg-slate-200 dark:bg-[#1E293B] text-slate-600 dark:text-[#99A3B5] border border-dashed border-slate-400 dark:border-[#394253]'
          }`}
          title={card.assigneeName || 'Unassigned'}
        >
          {getInitials(card.assigneeName)}
        </div>
      </div>
    </article>
  );
};
