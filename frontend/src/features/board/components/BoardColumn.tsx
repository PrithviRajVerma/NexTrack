import React, { useState } from 'react';
import { BoardCard as BoardCardType, IssueStatus } from '../types/board.types';
import { BoardCard } from './BoardCard';
import { Plus } from 'lucide-react';

interface BoardColumnProps {
  status: IssueStatus;
  title: string;
  dotColor: string;
  cards: BoardCardType[];
  onCardClick: (card: BoardCardType) => void;
  onDragStart: (e: React.DragEvent, card: BoardCardType) => void;
  onDrop: (status: IssueStatus) => void;
  onAddIssueClick: (status: IssueStatus) => void;
}

export const BoardColumn: React.FC<BoardColumnProps> = ({
  status,
  title,
  dotColor,
  cards,
  onCardClick,
  onDragStart,
  onDrop,
  onAddIssueClick,
}) => {
  const [isOver, setIsOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!isOver) setIsOver(true);
  };

  const handleDragLeave = () => {
    setIsOver(false);
  };

  const handleDropInternal = (e: React.DragEvent) => {
    e.preventDefault();
    setIsOver(false);
    onDrop(status);
  };

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDropInternal}
      className={`w-[320px] shrink-0 self-start rounded-[16px] border transition-all duration-150 flex flex-col max-h-[calc(100vh-180px)] bg-[#EBEDF0]/85 dark:bg-[#080D1D] ${
        isOver
          ? 'border-[#5457CD] ring-2 ring-[#5457CD]/25'
          : 'border-[#D0D6E0] dark:border-[#1E293B]'
      }`}
    >
      {/* Column Header */}
      <div className="px-4 h-[54px] border-b border-[#D0D6E0] dark:border-[#1E293B] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <span className={`w-2.5 h-2.5 rounded-full ${dotColor}`} />
          <h2 className="text-[13px] font-bold uppercase tracking-[0.04em] text-slate-800 dark:text-[#E7EAF0]">
            {title}
          </h2>
          <span className="font-mono text-[11px] px-[9px] py-[2px] rounded-full bg-white border border-[#D0D6E0] dark:border-transparent dark:bg-[#1E293B] text-slate-700 dark:text-[#94A3B8]">
            {cards.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onAddIssueClick(status)}
          aria-label={`Add issue to ${title}`}
          title={`Add issue to ${title}`}
          className="w-8 h-8 rounded-[6px] flex items-center justify-center text-slate-600 dark:text-[#94A3B8] hover:text-[#5457CD] dark:hover:text-[#E7EAF0] hover:bg-white/70 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Cards Scroll Container */}
      <div className="p-3 space-y-2.5 overflow-y-auto flex-1 min-h-[120px]">
        {cards.map((card) => (
          <BoardCard
            key={card.id}
            card={card}
            onClick={onCardClick}
            onDragStart={onDragStart}
          />
        ))}

        {cards.length === 0 && (
          <div className="h-28 flex flex-col items-center justify-center border-2 border-dashed border-[#BAC2DE] bg-white/50 dark:bg-transparent dark:border-[#1E293B] rounded-xl text-slate-500 dark:text-[#99A3B5] text-xs text-center p-3">
            <span>No issues in this column</span>
            <span className="text-[10px] mt-1 text-slate-400/80 dark:text-[#99A3B5]/70">Drag a card here</span>
          </div>
        )}
      </div>
    </section>
  );
};
