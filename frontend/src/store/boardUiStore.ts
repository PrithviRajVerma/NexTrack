import { useEffect, useState } from 'react';

interface BoardUiState {
  simulateConflict: boolean;
  isCreateWorkspaceOpen: boolean;
  isCreateProjectOpen: boolean;
  isNotificationOpen: boolean;
}

let state: BoardUiState = {
  simulateConflict: false,
  isCreateWorkspaceOpen: false,
  isCreateProjectOpen: false,
  isNotificationOpen: false,
};

const listeners = new Set<(s: BoardUiState) => void>();

const notify = () => {
  listeners.forEach((l) => l({ ...state }));
};

export const boardUiStore = {
  getState: () => state,
  toggleSimulateConflict: () => {
    state = { ...state, simulateConflict: !state.simulateConflict };
    notify();
  },
  setSimulateConflict: (value: boolean) => {
    state = { ...state, simulateConflict: value };
    notify();
  },
  setCreateWorkspaceOpen: (open: boolean) => {
    state = { ...state, isCreateWorkspaceOpen: open };
    notify();
  },
  setCreateProjectOpen: (open: boolean) => {
    state = { ...state, isCreateProjectOpen: open };
    notify();
  },
  setNotificationOpen: (open: boolean) => {
    state = { ...state, isNotificationOpen: open };
    notify();
  },
  subscribe: (listener: (s: BoardUiState) => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useBoardUi() {
  const [snap, setSnap] = useState<BoardUiState>(boardUiStore.getState());

  useEffect(() => {
    return boardUiStore.subscribe(setSnap);
  }, []);

  return {
    ...snap,
    toggleSimulateConflict: boardUiStore.toggleSimulateConflict,
    setSimulateConflict: boardUiStore.setSimulateConflict,
    setCreateWorkspaceOpen: boardUiStore.setCreateWorkspaceOpen,
    setCreateProjectOpen: boardUiStore.setCreateProjectOpen,
    setNotificationOpen: boardUiStore.setNotificationOpen,
  };
}
