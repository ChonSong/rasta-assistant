/**
 * Type definitions for Auto Claude Web Frontend
 * Based on apps/frontend/src/shared/types/
 */

export type TaskStatus = 'backlog' | 'in_progress' | 'ai_review' | 'human_review' | 'done';
export type ExecutionPhase = 'idle' | 'planning' | 'coding' | 'qa_review' | 'qa_fixing' | 'complete' | 'failed';
export type SubtaskStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export interface ExecutionProgress {
  phase: ExecutionPhase;
  phaseProgress: number;
  overallProgress: number;
  currentSubtask?: string;
  message?: string;
  startedAt?: Date;
  sequenceNumber?: number;
}

export interface Subtask {
  id: string;
  title: string;
  description: string;
  status: SubtaskStatus;
  files?: string[];
}

export interface Task {
  id: string;
  specId: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  subtasks: Subtask[];
  logs: string[];
  metadata?: Record<string, unknown>;
  executionProgress?: ExecutionProgress;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  path: string;
  autoBuildPath: string;
  settings: ProjectSettings;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSettings {
  mainBranch: string;
  graphitiMcpEnabled: boolean;
  graphitiMcpUrl: string;
  useClaudeMd: boolean;
}

export interface RoadmapFeature {
  id: string;
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  status: 'planned' | 'in_progress' | 'completed';
  estimatedEffort?: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Roadmap {
  features: RoadmapFeature[];
  createdAt: string;
  updatedAt: string;
}

export interface Idea {
  id: string;
  title: string;
  description: string;
  type: 'improvement' | 'performance' | 'security' | 'feature' | 'refactor' | 'testing' | 'documentation';
  priority: 'high' | 'medium' | 'low';
  convertedToTask?: boolean;
  taskId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IdeationSession {
  ideas: Idea[];
  createdAt: string;
  updatedAt: string;
}

export interface IPCResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  language: string;
  autoUpdate: boolean;
  telemetry: boolean;
}

export interface ZaiConfig {
  baseUrl: string;
  apiKeySet: boolean;
  timeout: number;
  defaultSonnetModel: string;
  defaultOpusModel: string;
  defaultHaikuModel: string;
}

export interface AuthStatus {
  authenticated: boolean;
  provider: 'zai' | 'claude' | null;
  methods: {
    zai: boolean;
    claudeOAuth: boolean;
    anthropicToken: boolean;
  };
}
