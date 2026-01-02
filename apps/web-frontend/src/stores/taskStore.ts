/**
 * Task Store
 * 
 * Zustand store for managing tasks state.
 */

import { create } from 'zustand';
import type { Task, ExecutionProgress, TaskStatus } from '../types';

interface TaskState {
  tasks: Map<string, Task[]>; // projectId -> tasks
  selectedTaskId: string | null;
  loading: boolean;
  error: string | null;

  setTasks: (projectId: string, tasks: Task[]) => void;
  addTask: (projectId: string, task: Task) => void;
  removeTask: (projectId: string, taskId: string) => void;
  updateTask: (projectId: string, taskId: string, updates: Partial<Task>) => void;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  updateTaskProgress: (taskId: string, progress: ExecutionProgress) => void;
  selectTask: (taskId: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  getTasksForProject: (projectId: string) => Task[];
  getTaskById: (taskId: string) => Task | undefined;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: new Map(),
  selectedTaskId: null,
  loading: false,
  error: null,

  setTasks: (projectId, tasks) => set((state) => {
    const newTasks = new Map(state.tasks);
    newTasks.set(projectId, tasks);
    return { tasks: newTasks };
  }),

  addTask: (projectId, task) => set((state) => {
    const newTasks = new Map(state.tasks);
    const projectTasks = newTasks.get(projectId) || [];
    newTasks.set(projectId, [...projectTasks, task]);
    return { tasks: newTasks };
  }),

  removeTask: (projectId, taskId) => set((state) => {
    const newTasks = new Map(state.tasks);
    const projectTasks = newTasks.get(projectId) || [];
    newTasks.set(projectId, projectTasks.filter(t => t.id !== taskId));
    return { 
      tasks: newTasks,
      selectedTaskId: state.selectedTaskId === taskId ? null : state.selectedTaskId
    };
  }),

  updateTask: (projectId, taskId, updates) => set((state) => {
    const newTasks = new Map(state.tasks);
    const projectTasks = newTasks.get(projectId) || [];
    newTasks.set(projectId, projectTasks.map(t => 
      t.id === taskId ? { ...t, ...updates } : t
    ));
    return { tasks: newTasks };
  }),

  updateTaskStatus: (taskId, status) => set((state) => {
    const newTasks = new Map(state.tasks);
    for (const [projectId, projectTasks] of newTasks) {
      const taskIndex = projectTasks.findIndex(t => t.id === taskId);
      if (taskIndex !== -1) {
        const updatedTasks = [...projectTasks];
        updatedTasks[taskIndex] = { ...updatedTasks[taskIndex], status };
        newTasks.set(projectId, updatedTasks);
        break;
      }
    }
    return { tasks: newTasks };
  }),

  updateTaskProgress: (taskId, progress) => set((state) => {
    const newTasks = new Map(state.tasks);
    for (const [projectId, projectTasks] of newTasks) {
      const taskIndex = projectTasks.findIndex(t => t.id === taskId);
      if (taskIndex !== -1) {
        const updatedTasks = [...projectTasks];
        updatedTasks[taskIndex] = { 
          ...updatedTasks[taskIndex], 
          executionProgress: progress 
        };
        newTasks.set(projectId, updatedTasks);
        break;
      }
    }
    return { tasks: newTasks };
  }),

  selectTask: (taskId) => set({ selectedTaskId: taskId }),

  setLoading: (loading) => set({ loading }),

  setError: (error) => set({ error }),

  getTasksForProject: (projectId) => {
    return get().tasks.get(projectId) || [];
  },

  getTaskById: (taskId) => {
    const state = get();
    for (const projectTasks of state.tasks.values()) {
      const task = projectTasks.find(t => t.id === taskId);
      if (task) return task;
    }
    return undefined;
  }
}));

export default useTaskStore;
