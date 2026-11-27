import { useState, useEffect } from 'react';
import { APP_CONSTANTS } from '@/constants/app.constants';
import { apiClient } from '@/lib/axios';

export interface WorkspaceItem {
  id: string;
  name: string;
  slug: string;
}

export interface ProjectItem {
  id: string;
  workspaceId: string;
  name: string;
  projectKey: string;
  description?: string;
}

interface ProjectState {
  workspaces: WorkspaceItem[];
  projects: ProjectItem[];
  currentWorkspace: WorkspaceItem;
  currentProject: ProjectItem;
  isLoading: boolean;
}

const DEFAULT_WORKSPACE: WorkspaceItem = {
  id: APP_CONSTANTS.DEFAULT_WORKSPACE_ID,
  name: APP_CONSTANTS.DEFAULT_WORKSPACE_NAME,
  slug: 'nextgen-tech',
};

const DEFAULT_PROJECT: ProjectItem = {
  id: APP_CONSTANTS.DEFAULT_PROJECT_ID,
  workspaceId: APP_CONSTANTS.DEFAULT_WORKSPACE_ID,
  name: APP_CONSTANTS.DEFAULT_PROJECT_NAME,
  projectKey: APP_CONSTANTS.DEFAULT_PROJECT_KEY,
};

let globalProjectState: ProjectState = {
  workspaces: [
    DEFAULT_WORKSPACE,
    {
      id: '42ea6c2b-40da-469a-a4e6-2caec14552f3',
      name: 'Acme Enterprise',
      slug: 'acme-enterprise',
    },
  ],
  projects: [
    DEFAULT_PROJECT,
    {
      id: '3d2e94fe-9345-4a1d-b7de-04a6e02fc771',
      workspaceId: APP_CONSTANTS.DEFAULT_WORKSPACE_ID,
      name: 'Mobile Client',
      projectKey: 'MOB',
    },
    {
      id: '092a18df-b338-4f2e-93b8-2a5b31ba0084',
      workspaceId: '42ea6c2b-40da-469a-a4e6-2caec14552f3',
      name: 'Infrastructure & Ops',
      projectKey: 'INFRA',
    },
  ],
  currentWorkspace: DEFAULT_WORKSPACE,
  currentProject: DEFAULT_PROJECT,
  isLoading: false,
};

const listeners = new Set<(state: ProjectState) => void>();

const notify = () => {
  listeners.forEach((listener) => listener({ ...globalProjectState }));
};

export const projectStore = {
  getState: () => globalProjectState,

  setWorkspace: (workspace: WorkspaceItem) => {
    // Find the first project belonging to this workspace, or keep existing
    const availableProjects = globalProjectState.projects.filter(
      (p) => p.workspaceId === workspace.id
    );
    const newProject = availableProjects.length > 0 ? availableProjects[0] : globalProjectState.currentProject;

    globalProjectState = {
      ...globalProjectState,
      currentWorkspace: workspace,
      currentProject: newProject,
    };
    notify();
  },

  setProject: (project: ProjectItem) => {
    // Also update workspace if the project belongs to another workspace
    const workspace = globalProjectState.workspaces.find((w) => w.id === project.workspaceId);
    globalProjectState = {
      ...globalProjectState,
      currentProject: project,
      currentWorkspace: workspace || globalProjectState.currentWorkspace,
    };
    notify();
  },

  createWorkspace: async (name: string, slug: string): Promise<WorkspaceItem> => {
    try {
      const res = await apiClient.post<WorkspaceItem>('/workspaces', { name, slug });
      const newWs = res.data;
      globalProjectState = {
        ...globalProjectState,
        workspaces: [...globalProjectState.workspaces, newWs],
        currentWorkspace: newWs,
      };
      notify();
      return newWs;
    } catch (err: any) {
      // Fallback local creation if offline
      const fallbackWs: WorkspaceItem = {
        id: crypto.randomUUID ? crypto.randomUUID() : `ws-${Date.now()}`,
        name,
        slug,
      };
      globalProjectState = {
        ...globalProjectState,
        workspaces: [...globalProjectState.workspaces, fallbackWs],
        currentWorkspace: fallbackWs,
      };
      notify();
      return fallbackWs;
    }
  },

  createProject: async (
    workspaceId: string,
    name: string,
    projectKey: string,
    description?: string
  ): Promise<ProjectItem> => {
    try {
      const res = await apiClient.post<ProjectItem>(`/workspaces/${workspaceId}/projects`, {
        name,
        projectKey,
        description,
      });
      const newPrj = res.data;
      globalProjectState = {
        ...globalProjectState,
        projects: [...globalProjectState.projects, newPrj],
        currentProject: newPrj,
      };
      notify();
      return newPrj;
    } catch {
      const fallbackPrj: ProjectItem = {
        id: crypto.randomUUID ? crypto.randomUUID() : `prj-${Date.now()}`,
        workspaceId,
        name,
        projectKey,
        description,
      };
      globalProjectState = {
        ...globalProjectState,
        projects: [...globalProjectState.projects, fallbackPrj],
        currentProject: fallbackPrj,
      };
      notify();
      return fallbackPrj;
    }
  },

  fetchWorkspacesAndProjects: async () => {
    try {
      const wsRes = await apiClient.get<WorkspaceItem[]>('/workspaces');
      if (wsRes.data && wsRes.data.length > 0) {
        const workspaces = wsRes.data;
        const allProjects: ProjectItem[] = [];

        for (const ws of workspaces) {
          try {
            const pRes = await apiClient.get<ProjectItem[]>(`/workspaces/${ws.id}/projects`);
            if (pRes.data) {
              allProjects.push(...pRes.data);
            }
          } catch {
            // keep fallback
          }
        }

        const currentWs =
          workspaces.find((w) => w.id === globalProjectState.currentWorkspace.id) || workspaces[0];
        const currentPrj =
          allProjects.find((p) => p.id === globalProjectState.currentProject.id) ||
          allProjects.find((p) => p.workspaceId === currentWs.id) ||
          allProjects[0] ||
          DEFAULT_PROJECT;

        globalProjectState = {
          ...globalProjectState,
          workspaces,
          projects: allProjects.length > 0 ? allProjects : globalProjectState.projects,
          currentWorkspace: currentWs,
          currentProject: currentPrj,
        };
        notify();
      }
    } catch {
      // Backend unavailable or unauthorized, stay with fallback state
    }
  },

  subscribe: (listener: (state: ProjectState) => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useProject() {
  const [state, setState] = useState<ProjectState>(projectStore.getState());

  useEffect(() => {
    return projectStore.subscribe(setState);
  }, []);

  return {
    ...state,
    setWorkspace: projectStore.setWorkspace,
    setProject: projectStore.setProject,
    refreshProjects: projectStore.fetchWorkspacesAndProjects,
  };
}
