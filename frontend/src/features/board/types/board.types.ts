export type IssueStatus = 'BACKLOG' | 'TO_DO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'ARCHIVED';
export type IssuePriority = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
export type IssueType = 'TASK' | 'BUG' | 'STORY' | 'EPIC';

export interface BoardCard {
  id: string;
  projectId: string;
  projectKey: string;
  issueNumber: number;
  formattedKey: string;
  title: string;
  status: IssueStatus;
  priority: IssuePriority;
  issueType: IssueType;
  assigneeId?: string | null;
  assigneeName?: string | null;
  assigneeEmail?: string | null;
  dueDate?: string | null;
  storyPoints?: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
  attachmentCount: number;
  prCount: number;
  commitCount: number;
  branchCount: number;
}

export interface BoardView {
  projectId: string;
  projectKey: string;
  columns: Record<IssueStatus, BoardCard[]>;
  totalIssues: number;
}

export interface CreateIssuePayload {
  title: string;
  description?: string;
  issueType: IssueType;
  priority: IssuePriority;
  assigneeId?: string | null;
  dueDate?: string | null;
  storyPoints?: number | null;
}

export interface UpdateIssuePayload extends Partial<CreateIssuePayload> {
  version?: number;
  clearAssignee?: boolean;
}

export interface IssueDetail {
  id: string;
  projectId: string;
  projectKey: string;
  issueNumber: number;
  issueKey: string;
  title: string;
  description?: string | null;
  issueType: IssueType;
  status: IssueStatus;
  priority: IssuePriority;
  reporterId: string;
  assigneeId?: string | null;
  dueDate?: string | null;
  storyPoints?: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface TransitionPayload {
  targetStatus: IssueStatus;
  version: number;
}

export interface IssueComment {
  id: string;
  issueId: string;
  authorId: string;
  authorName?: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  actorId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  beforePayload?: string | null;
  afterPayload?: string | null;
  traceId?: string | null;
  createdAt: string;
}

export interface IssueAttachment {
  id: string;
  issueId: string;
  uploaderId: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  checksum: string;
  createdAt: string;
}

export interface IssueSearchParams {
  search?: string;
  status?: IssueStatus[];
  priority?: IssuePriority[];
  type?: IssueType[];
  assigneeId?: string;
  unassigned?: boolean;
  includeArchived?: boolean;
  page?: number;
  size?: number;
}

export interface IssuePageResponse {
  content: IssueDetail[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}
