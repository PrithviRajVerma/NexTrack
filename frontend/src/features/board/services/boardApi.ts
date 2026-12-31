import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from '@/services/api/endpoints';
import { 
  BoardCard, 
  BoardView, 
  CreateIssuePayload, 
  UpdateIssuePayload,
  IssueDetail,
  TransitionPayload, 
  IssueComment, 
  AuditEvent,
  IssueAttachment,
  IssueSearchParams,
  IssuePageResponse
} from '../types/board.types';

const createEmptyBoard = (projectId: string): BoardView => ({
  projectId,
  projectKey: "",
  totalIssues: 0,
  columns: {
    BACKLOG: [],
    TO_DO: [],
    IN_PROGRESS: [],
    IN_REVIEW: [],
    DONE: [],
    ARCHIVED: [],
  },
});

export const boardApi = {
  fetchBoardView: async (projectId: string): Promise<BoardView> => {
    if (!projectId) return createEmptyBoard("");
    try {
      const res = await apiClient.get<BoardView>(ENDPOINTS.PROJECTS.BOARD(projectId));
      return res.data;
    } catch (err: any) {
      if (err?.status === 404 || err?.status === 401 || err?.status === 403 || err?.code === 'ERR_NETWORK') {
        return createEmptyBoard(projectId);
      }
      throw err;
    }
  },

  transitionIssue: async (issueId: string, payload: TransitionPayload): Promise<BoardCard> => {
    const res = await apiClient.post<BoardCard>(ENDPOINTS.ISSUES.TRANSITIONS(issueId), payload);
    return res.data;
  },

  createIssue: async (projectId: string, payload: CreateIssuePayload): Promise<any> => {
    const res = await apiClient.post(ENDPOINTS.PROJECTS.ISSUES(projectId), payload);
    return res.data;
  },

  fetchIssue: async (issueId: string): Promise<IssueDetail> => {
    const res = await apiClient.get<IssueDetail>(ENDPOINTS.ISSUES.DETAIL(issueId));
    return res.data;
  },

  updateIssue: async (issueId: string, payload: UpdateIssuePayload): Promise<IssueDetail> => {
    const res = await apiClient.patch<IssueDetail>(ENDPOINTS.ISSUES.DETAIL(issueId), payload);
    return res.data;
  },

  deleteIssue: async (issueId: string): Promise<void> => {
    await apiClient.delete(ENDPOINTS.ISSUES.DETAIL(issueId));
  },

  fetchComments: async (issueId: string): Promise<IssueComment[]> => {
    try {
      const res = await apiClient.get<IssueComment[]>(ENDPOINTS.ISSUES.COMMENTS(issueId));
      return res.data;
    } catch {
      return [];
    }
  },

  addComment: async (issueId: string, body: string): Promise<IssueComment> => {
    const res = await apiClient.post<IssueComment>(ENDPOINTS.ISSUES.COMMENTS(issueId), { body });
    return res.data;
  },

  updateComment: async (issueId: string, commentId: string, body: string): Promise<IssueComment> => {
    const res = await apiClient.patch<IssueComment>(`${ENDPOINTS.ISSUES.COMMENTS(issueId)}/${commentId}`, { body });
    return res.data;
  },

  deleteComment: async (issueId: string, commentId: string): Promise<void> => {
    await apiClient.delete(`${ENDPOINTS.ISSUES.COMMENTS(issueId)}/${commentId}`);
  },

  searchIssues: async (projectId: string, params: IssueSearchParams): Promise<IssuePageResponse> => {
    const res = await apiClient.get<IssuePageResponse>(ENDPOINTS.PROJECTS.ISSUES(projectId), {
      params,
      paramsSerializer: {
        indexes: null,
      },
    });
    return res.data;
  },

  fetchIssueHistory: async (issueId: string): Promise<AuditEvent[]> => {
    try {
      const res = await apiClient.get<AuditEvent[]>(ENDPOINTS.ISSUES.HISTORY(issueId));
      return res.data;
    } catch {
      return [];
    }
  },

  fetchAttachments: async (issueId: string): Promise<IssueAttachment[]> => {
    try {
      const res = await apiClient.get<IssueAttachment[]>(ENDPOINTS.ISSUES.ATTACHMENTS(issueId));
      return res.data;
    } catch {
      return [];
    }
  },

  uploadAttachment: async (issueId: string, file: File): Promise<IssueAttachment> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<IssueAttachment>(
      ENDPOINTS.ISSUES.ATTACHMENTS(issueId),
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return res.data;
  },

  downloadAttachment: async (issueId: string, attachmentId: string, filename: string): Promise<void> => {
    const res = await apiClient.get(
      ENDPOINTS.ISSUES.ATTACHMENT_DETAIL(issueId, attachmentId),
      { responseType: 'blob' }
    );
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  deleteAttachment: async (issueId: string, attachmentId: string): Promise<void> => {
    await apiClient.delete(ENDPOINTS.ISSUES.ATTACHMENT_DETAIL(issueId, attachmentId));
  },
};
