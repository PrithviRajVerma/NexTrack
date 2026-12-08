import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from '@/services/api/endpoints';
import {
  IssueDevelopmentResponse,
  ManualLinkPayload,
  DevelopmentCandidate,
  ProjectDevelopmentOverview,
  ConnectedRepository,
} from '../types/development.types';

export const developmentApi = {
  /**
   * Fetches all linked branches, commits, and pull requests for a given issue.
   */
  async fetchIssueDevelopment(issueId: string): Promise<IssueDevelopmentResponse> {
    try {
      const response = await apiClient.get<IssueDevelopmentResponse>(
        ENDPOINTS.DEVELOPMENT.ISSUE_DEVELOPMENT(issueId)
      );
      return response.data;
    } catch {
      return {
        issueId,
        branches: [],
        commits: [],
        pullRequests: [],
        builds: [],
        deployments: [],
        totalLinks: 0,
      };
    }
  },

  /**
   * Manually links a branch, commit, or PR to an issue.
   */
  async linkArtifact(issueId: string, payload: ManualLinkPayload): Promise<void> {
    await apiClient.post(ENDPOINTS.DEVELOPMENT.ISSUE_LINKS(issueId), payload);
  },

  /**
   * Unlinks an artifact from an issue.
   */
  async unlinkArtifact(issueId: string, targetId: string): Promise<void> {
    await apiClient.delete(ENDPOINTS.DEVELOPMENT.ISSUE_LINK_DETAIL(issueId, targetId));
  },

  /**
   * Unlinks an artifact with explicit type from an issue.
   */
  async unlinkArtifactWithType(
    issueId: string,
    linkType: 'BRANCH' | 'COMMIT' | 'PULL_REQUEST' | 'PR' | 'BUILD' | 'DEPLOYMENT',
    targetId: string
  ): Promise<void> {
    await apiClient.delete(ENDPOINTS.DEVELOPMENT.ISSUE_LINK_TYPE_DETAIL(issueId, linkType, targetId));
  },

  /**
   * Searches unlinked candidates in connected repositories.
   */
  async searchCandidates(
    issueId: string,
    artifactType: 'BRANCH' | 'COMMIT' | 'PULL_REQUEST',
    query?: string
  ): Promise<DevelopmentCandidate[]> {
    try {
      const response = await apiClient.get<DevelopmentCandidate[]>(
        ENDPOINTS.DEVELOPMENT.ISSUE_CANDIDATES(issueId),
        {
          params: {
            type: artifactType,
            search: query || undefined,
          },
        }
      );
      return response.data;
    } catch (err) {
      console.warn(`[developmentApi] searchCandidates failed for issue ${issueId}`, err);
      return [];
    }
  },

  /**
   * Fetches high-level project development overview.
   */
  async fetchProjectDevelopmentOverview(projectId: string): Promise<ProjectDevelopmentOverview> {
    try {
      const response = await apiClient.get<ProjectDevelopmentOverview>(
        ENDPOINTS.DEVELOPMENT.PROJECT_OVERVIEW(projectId)
      );
      return response.data;
    } catch {
      return {
        connectedRepositories: [],
        recentCommits: [],
        recentPullRequests: [],
        recentBranches: [],
        recentBuilds: [],
        recentDeployments: [],
        summary: {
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
        },
      };
    }
  },

  /**
   * Lists repositories linked to a project.
   */
  async listProjectRepositories(projectId: string): Promise<ConnectedRepository[]> {
    const response = await apiClient.get<ConnectedRepository[]>(
      ENDPOINTS.DEVELOPMENT.PROJECT_REPOSITORIES(projectId)
    );
    return response.data;
  },

  /**
   * Links a connected repository to a project.
   */
  async linkRepositoryToProject(projectId: string, repositoryId: string): Promise<void> {
    await apiClient.post(ENDPOINTS.DEVELOPMENT.PROJECT_LINK_REPO(projectId), {
      repositoryId,
    });
  },

  /**
   * Unlinks a repository from a project.
   */
  async unlinkRepositoryFromProject(projectId: string, repositoryId: string): Promise<void> {
    await apiClient.delete(ENDPOINTS.DEVELOPMENT.PROJECT_UNLINK_REPO(projectId, repositoryId));
  },
};
