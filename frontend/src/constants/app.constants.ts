export const APP_CONSTANTS = {
  DEFAULT_PROJECT_ID: '7f660b12-3d31-45f4-8774-1c6310870d85',
  DEFAULT_PROJECT_KEY: 'CORE',
  DEFAULT_PROJECT_NAME: 'Core Platform',
  DEFAULT_WORKSPACE_ID: '9688805f-3b8e-4fb9-a732-38caa0309719',
  DEFAULT_WORKSPACE_NAME: 'NextGen Tech Corp',
  THEME_KEY: 'nextrack_theme_mode',
  TOKEN_KEY: 'nextrack_auth_token',
} as const;

export const COLUMN_DEFINITIONS = [
  { status: 'BACKLOG', title: 'Backlog', dotColor: 'bg-slate-400 dark:bg-slate-500' },
  { status: 'TO_DO', title: 'To Do', dotColor: 'bg-blue-500' },
  { status: 'IN_PROGRESS', title: 'In Progress', dotColor: 'bg-amber-500 animate-pulse' },
  { status: 'IN_REVIEW', title: 'In Review', dotColor: 'bg-purple-500' },
  { status: 'DONE', title: 'Done', dotColor: 'bg-emerald-500' },
] as const;
