/**
 * Project Store
 * 
 * Manages project data storage and retrieval.
 * Replicates the functionality of apps/frontend/src/main/project-store.ts
 */

import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const DATA_DIR = process.env.DATA_DIR || '/app/data';
const PROJECTS_FILE = path.join(DATA_DIR, 'projects.json');

export class ProjectStore {
  constructor() {
    this.projects = [];
    this.loadProjects();
  }

  /**
   * Ensure data directory exists
   */
  ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  /**
   * Load projects from disk
   */
  loadProjects() {
    this.ensureDataDir();
    
    if (fs.existsSync(PROJECTS_FILE)) {
      try {
        const content = fs.readFileSync(PROJECTS_FILE, 'utf-8');
        this.projects = JSON.parse(content);
        console.log(`[ProjectStore] Loaded ${this.projects.length} projects`);
      } catch (error) {
        console.error('[ProjectStore] Failed to load projects:', error);
        this.projects = [];
      }
    } else {
      this.projects = [];
    }
  }

  /**
   * Save projects to disk
   */
  saveProjects() {
    this.ensureDataDir();
    
    try {
      fs.writeFileSync(PROJECTS_FILE, JSON.stringify(this.projects, null, 2));
      console.log(`[ProjectStore] Saved ${this.projects.length} projects`);
    } catch (error) {
      console.error('[ProjectStore] Failed to save projects:', error);
    }
  }

  /**
   * Get all projects
   */
  getProjects() {
    return this.projects;
  }

  /**
   * Get a project by ID
   */
  getProject(projectId) {
    return this.projects.find(p => p.id === projectId);
  }

  /**
   * Get a project by path
   */
  getProjectByPath(projectPath) {
    return this.projects.find(p => p.path === projectPath);
  }

  /**
   * Add a new project
   */
  addProject(projectPath, name) {
    // Check if project already exists
    const existing = this.getProjectByPath(projectPath);
    if (existing) {
      return { success: false, error: 'Project already exists', data: existing };
    }

    // Verify path exists
    if (!fs.existsSync(projectPath)) {
      return { success: false, error: 'Project path does not exist' };
    }

    const project = {
      id: uuidv4(),
      name: name || path.basename(projectPath),
      path: projectPath,
      autoBuildPath: '.auto-claude',
      settings: {
        mainBranch: 'main',
        graphitiMcpEnabled: false,
        graphitiMcpUrl: '',
        useClaudeMd: true
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.projects.push(project);
    this.saveProjects();

    console.log(`[ProjectStore] Added project: ${project.name} (${project.id})`);
    return { success: true, data: project };
  }

  /**
   * Remove a project
   */
  removeProject(projectId) {
    const index = this.projects.findIndex(p => p.id === projectId);
    if (index === -1) {
      return { success: false, error: 'Project not found' };
    }

    const removed = this.projects.splice(index, 1)[0];
    this.saveProjects();

    console.log(`[ProjectStore] Removed project: ${removed.name} (${removed.id})`);
    return { success: true, data: removed };
  }

  /**
   * Update project settings
   */
  updateProjectSettings(projectId, settings) {
    const project = this.getProject(projectId);
    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    project.settings = { ...project.settings, ...settings };
    project.updatedAt = new Date().toISOString();
    this.saveProjects();

    console.log(`[ProjectStore] Updated settings for project: ${project.name}`);
    return { success: true, data: project };
  }

  /**
   * Get tasks for a project
   */
  getTasks(projectId) {
    const project = this.getProject(projectId);
    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    const specsDir = path.join(project.path, project.autoBuildPath, 'specs');
    if (!fs.existsSync(specsDir)) {
      return { success: true, data: [] };
    }

    const tasks = [];
    const specDirs = fs.readdirSync(specsDir, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name);

    for (const specId of specDirs) {
      const specDir = path.join(specsDir, specId);
      const planPath = path.join(specDir, 'implementation_plan.json');
      const specPath = path.join(specDir, 'spec.md');

      let task = {
        id: `${projectId}-${specId}`,
        specId,
        projectId,
        title: specId,
        description: '',
        status: 'backlog',
        subtasks: [],
        logs: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Load implementation plan if exists
      if (fs.existsSync(planPath)) {
        try {
          const plan = JSON.parse(fs.readFileSync(planPath, 'utf-8'));
          task.title = plan.feature || plan.title || specId;
          task.description = plan.description || '';
          task.status = this.mapPlanStatus(plan.status || plan.planStatus);
          task.subtasks = this.extractSubtasks(plan);
          task.createdAt = plan.created_at || task.createdAt;
          task.updatedAt = plan.updated_at || task.updatedAt;
        } catch (error) {
          console.error(`[ProjectStore] Failed to load plan for ${specId}:`, error);
        }
      }

      // Load spec.md for description if no plan
      if (!task.description && fs.existsSync(specPath)) {
        try {
          const specContent = fs.readFileSync(specPath, 'utf-8');
          // Extract first paragraph as description
          const lines = specContent.split('\n').filter(l => l.trim() && !l.startsWith('#'));
          task.description = lines.slice(0, 3).join(' ').substring(0, 500);
        } catch (error) {
          console.error(`[ProjectStore] Failed to load spec for ${specId}:`, error);
        }
      }

      tasks.push(task);
    }

    return { success: true, data: tasks };
  }

  /**
   * Map plan status to task status
   */
  mapPlanStatus(planStatus) {
    const statusMap = {
      'pending': 'backlog',
      'in_progress': 'in_progress',
      'review': 'human_review',
      'completed': 'done',
      'failed': 'backlog'
    };
    return statusMap[planStatus] || 'backlog';
  }

  /**
   * Extract subtasks from implementation plan
   */
  extractSubtasks(plan) {
    const subtasks = [];
    
    if (plan.phases && Array.isArray(plan.phases)) {
      for (const phase of plan.phases) {
        if (phase.subtasks && Array.isArray(phase.subtasks)) {
          for (const subtask of phase.subtasks) {
            subtasks.push({
              id: subtask.id || uuidv4(),
              title: subtask.description || subtask.title || 'Subtask',
              description: subtask.description || '',
              status: subtask.status || 'pending',
              files: subtask.files || []
            });
          }
        }
      }
    }

    return subtasks;
  }

  /**
   * Create a new task
   */
  createTask(projectId, title, description, metadata = {}) {
    const project = this.getProject(projectId);
    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    const specsDir = path.join(project.path, project.autoBuildPath, 'specs');
    
    // Ensure specs directory exists
    if (!fs.existsSync(specsDir)) {
      fs.mkdirSync(specsDir, { recursive: true });
    }

    // Find next available spec number
    let specNumber = 1;
    const existingDirs = fs.readdirSync(specsDir, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name);
    
    const existingNumbers = existingDirs
      .map(name => {
        const match = name.match(/^(\d+)/);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter(n => n > 0);
    
    if (existingNumbers.length > 0) {
      specNumber = Math.max(...existingNumbers) + 1;
    }

    // Create spec ID with zero-padded number and slugified title
    const slugifiedTitle = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 50);
    const specId = `${String(specNumber).padStart(3, '0')}-${slugifiedTitle}`;

    // Create spec directory
    const specDir = path.join(specsDir, specId);
    fs.mkdirSync(specDir, { recursive: true });

    // Create initial implementation_plan.json
    const now = new Date().toISOString();
    const implementationPlan = {
      feature: title,
      description: description,
      created_at: now,
      updated_at: now,
      status: 'pending',
      phases: []
    };

    fs.writeFileSync(
      path.join(specDir, 'implementation_plan.json'),
      JSON.stringify(implementationPlan, null, 2)
    );

    // Create requirements.json
    const requirements = {
      title,
      description,
      metadata,
      created_at: now
    };

    fs.writeFileSync(
      path.join(specDir, 'requirements.json'),
      JSON.stringify(requirements, null, 2)
    );

    const task = {
      id: `${projectId}-${specId}`,
      specId,
      projectId,
      title,
      description,
      status: 'backlog',
      subtasks: [],
      logs: [],
      metadata,
      createdAt: now,
      updatedAt: now
    };

    console.log(`[ProjectStore] Created task: ${specId}`);
    return { success: true, data: task };
  }

  /**
   * Delete a task
   */
  deleteTask(taskId) {
    // Parse taskId to get projectId and specId
    const parts = taskId.split('-');
    if (parts.length < 2) {
      return { success: false, error: 'Invalid task ID' };
    }

    const projectId = parts[0];
    const specId = parts.slice(1).join('-');

    const project = this.getProject(projectId);
    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    const specDir = path.join(project.path, project.autoBuildPath, 'specs', specId);
    if (!fs.existsSync(specDir)) {
      return { success: false, error: 'Task not found' };
    }

    // Remove spec directory
    fs.rmSync(specDir, { recursive: true, force: true });

    console.log(`[ProjectStore] Deleted task: ${specId}`);
    return { success: true };
  }

  /**
   * Update task status
   */
  updateTaskStatus(taskId, status) {
    // Parse taskId to get projectId and specId
    const parts = taskId.split('-');
    if (parts.length < 2) {
      return { success: false, error: 'Invalid task ID' };
    }

    const projectId = parts[0];
    const specId = parts.slice(1).join('-');

    const project = this.getProject(projectId);
    if (!project) {
      return { success: false, error: 'Project not found' };
    }

    const planPath = path.join(project.path, project.autoBuildPath, 'specs', specId, 'implementation_plan.json');
    if (!fs.existsSync(planPath)) {
      return { success: false, error: 'Task not found' };
    }

    try {
      const plan = JSON.parse(fs.readFileSync(planPath, 'utf-8'));
      plan.status = status;
      plan.updated_at = new Date().toISOString();
      fs.writeFileSync(planPath, JSON.stringify(plan, null, 2));

      console.log(`[ProjectStore] Updated task status: ${specId} -> ${status}`);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}
