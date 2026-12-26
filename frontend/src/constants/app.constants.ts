export const APP_CONSTANTS = {
  THEME_KEY: 'nextrack_theme_mode',
} as const;

export const COLUMN_DEFINITIONS = [
  { status: 'BACKLOG', title: 'Backlog', dotColor: 'bg-[#64748B]' },
  { status: 'TO_DO', title: 'To do', dotColor: 'bg-[#3B82F6]' },
  { status: 'IN_PROGRESS', title: 'In progress', dotColor: 'bg-[#D18616]' },
  { status: 'IN_REVIEW', title: 'In review', dotColor: 'bg-[#A855F7]' },
  { status: 'DONE', title: 'Done', dotColor: 'bg-[#10B981]' },
] as const;
