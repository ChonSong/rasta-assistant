/**
 * Project Store
 * 
 * Zustand store for managing projects state.
 */

import { create } from 'zustand';
import type { Project, IPCResult } from '../types';

interface ProjectState {
  projects: Project[];
  selectedProjectId: string | null;
  loading: boolean;
  error: string | null;
  
  setProjects: (projects: Project[]) => void;
  addProject: (project: Project) => void;
  removeProject: (projectId: string) => void;
  updateProject: (projectId: string, updates: Partial<Project>) => void;
  selectProject: (projectId: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  getSelectedProject: () => Project | undefined;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  selectedProjectId: null,
  loading: false,
  error: null,

  setProjects: (projects) => set({ projects }),

  addProject: (project) => set((state) => ({
    projects: [...state.projects, project]
  })),

  removeProject: (projectId) => set((state) => ({
    projects: state.projects.filter(p => p.id !== projectId),
    selectedProjectId: state.selectedProjectId === projectId ? null : state.selectedProjectId
  })),

  updateProject: (projectId, updates) => set((state) => ({
    projects: state.projects.map(p => 
      p.id === projectId ? { ...p, ...updates } : p
    )
  })),

  selectProject: (projectId) => set({ selectedProjectId: projectId }),

  setLoading: (loading) => set({ loading }),

  setError: (error) => set({ error }),

  getSelectedProject: () => {
    const state = get();
    return state.projects.find(p => p.id === state.selectedProjectId);
  }
}));

export default useProjectStore;
