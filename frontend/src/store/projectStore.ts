import { useState, useEffect } from 'react';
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
  archivedAt?: string | null;
}

interface ProjectState {
  workspaces: WorkspaceItem[];
  projects: ProjectItem[];
  currentWorkspace: WorkspaceItem;
  currentProject: ProjectItem;
  isLoading: boolean;
}

const EMPTY_WORKSPACE: WorkspaceItem = {
  id: '',
  name: 'No Workspace',
  slug: '',
};

const EMPTY_PROJECT: ProjectItem = {
  id: '',
  workspaceId: '',
  name: 'No Project',
  projectKey: '',
};

let globalProjectState: ProjectState = {
  workspaces: [],
  projects: [],
  currentWorkspace: EMPTY_WORKSPACE,
  currentProject: EMPTY_PROJECT,
  isLoading: false,
};

const listeners = new Set<(state: ProjectState) => void>();

const notify = () => {
  listeners.forEach((listener) => listener({ ...globalProjectState }));
};

export const projectStore = {
  getState: () => globalProjectState,

  setWorkspace: (workspace: WorkspaceItem) => {
    const availableProjects = globalProjectState.projects.filter(
      (p) => p.workspaceId === workspace.id
    );
    const newProject = availableProjects.length > 0 ? availableProjects[0] : EMPTY_PROJECT;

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
    const res = await apiClient.post<WorkspaceItem>('/workspaces', { name, slug });
    const newWs = res.data;
    globalProjectState = {
      ...globalProjectState,
      workspaces: [...globalProjectState.workspaces, newWs],
      currentWorkspace: newWs,
      currentProject: EMPTY_PROJECT,
    };
    notify();
    return newWs;
  },

  createProject: async (
    workspaceId: string,
    name: string,
    projectKey: string,
    description?: string
  ): Promise<ProjectItem> => {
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
  },

  fetchWorkspacesAndProjects: async () => {
    try {
      const wsRes = await apiClient.get<WorkspaceItem[]>('/workspaces');
      const workspaces = wsRes.data || [];
      const allProjects: ProjectItem[] = [];

      for (const ws of workspaces) {
        try {
          const pRes = await apiClient.get<ProjectItem[]>(`/workspaces/${ws.id}/projects`);
          if (pRes.data) {
            allProjects.push(...pRes.data);
          }
        } catch {
          // ignore per-workspace fetch failure
        }
      }

      const currentWs =
        workspaces.find((w) => w.id === globalProjectState.currentWorkspace.id) ||
        workspaces[0] ||
        EMPTY_WORKSPACE;
      const currentPrj =
        allProjects.find((p) => p.id === globalProjectState.currentProject.id) ||
        allProjects.find((p) => p.workspaceId === currentWs.id) ||
        allProjects[0] ||
        EMPTY_PROJECT;

      globalProjectState = {
        ...globalProjectState,
        workspaces,
        projects: allProjects,
        currentWorkspace: currentWs,
        currentProject: currentPrj,
      };
      notify();
    } catch {
      // Backend unavailable or unauthorized
    }
  },

  updateProject: async (
    projectId: string,
    payload: { name?: string; projectKey?: string; description?: string }
  ): Promise<ProjectItem> => {
    const res = await apiClient.patch<ProjectItem>(`/projects/${projectId}`, payload);
    const updated = res.data;
    globalProjectState = {
      ...globalProjectState,
      projects: globalProjectState.projects.map((p) => (p.id === projectId ? updated : p)),
      currentProject:
        globalProjectState.currentProject.id === projectId ? updated : globalProjectState.currentProject,
    };
    notify();
    return updated;
  },

  archiveProject: async (projectId: string): Promise<ProjectItem> => {
    const res = await apiClient.post<ProjectItem>(`/projects/${projectId}/archive`);
    const archived = res.data;
    globalProjectState = {
      ...globalProjectState,
      projects: globalProjectState.projects.map((p) => (p.id === projectId ? archived : p)),
      currentProject:
        globalProjectState.currentProject.id === projectId ? archived : globalProjectState.currentProject,
    };
    notify();
    return archived;
  },

  reset: () => {
    globalProjectState = {
      workspaces: [],
      projects: [],
      currentWorkspace: EMPTY_WORKSPACE,
      currentProject: EMPTY_PROJECT,
      isLoading: false,
    };
    notify();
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
