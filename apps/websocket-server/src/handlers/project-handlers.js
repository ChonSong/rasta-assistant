/**
 * Project Handlers
 * 
 * WebSocket handlers for project operations.
 * Replicates the functionality of apps/frontend/src/main/ipc-handlers/project-handlers.ts
 */

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

/**
 * Register project-related WebSocket handlers
 */
export function registerProjectHandlers(socket, io, projectStore) {
  // List all projects
  socket.on('project:list', async (callback) => {
    console.log('[ProjectHandler] List projects');
    const projects = projectStore.getProjects();
    if (callback) callback({ success: true, data: projects });
  });

  // Add a new project
  socket.on('project:add', async (projectPath, name, callback) => {
    console.log(`[ProjectHandler] Add project: ${projectPath}`);
    const result = projectStore.addProject(projectPath, name);
    
    if (result.success) {
      io.emit('project:added', result.data);
    }
    
    if (callback) callback(result);
  });

  // Remove a project
  socket.on('project:remove', async (projectId, callback) => {
    console.log(`[ProjectHandler] Remove project: ${projectId}`);
    const result = projectStore.removeProject(projectId);
    
    if (result.success) {
      io.emit('project:removed', projectId);
    }
    
    if (callback) callback(result);
  });

  // Update project settings
  socket.on('project:updateSettings', async (projectId, settings, callback) => {
    console.log(`[ProjectHandler] Update settings for project: ${projectId}`);
    const result = projectStore.updateProjectSettings(projectId, settings);
    
    if (result.success) {
      io.emit('project:settingsUpdated', projectId, result.data.settings);
    }
    
    if (callback) callback(result);
  });

  // Initialize project (create .auto-claude directory structure)
  socket.on('project:initialize', async (projectId, callback) => {
    console.log(`[ProjectHandler] Initialize project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const autoBuildDir = path.join(project.path, project.autoBuildPath);
    const specsDir = path.join(autoBuildDir, 'specs');
    const logsDir = path.join(autoBuildDir, 'logs');

    try {
      // Create directory structure
      fs.mkdirSync(specsDir, { recursive: true });
      fs.mkdirSync(logsDir, { recursive: true });

      // Create .gitignore if it doesn't exist
      const gitignorePath = path.join(autoBuildDir, '.gitignore');
      if (!fs.existsSync(gitignorePath)) {
        fs.writeFileSync(gitignorePath, `# Auto Claude generated files
logs/
*.log
.cache/
`);
      }

      console.log(`[ProjectHandler] Initialized project structure at: ${autoBuildDir}`);
      if (callback) callback({ success: true });
    } catch (error) {
      console.error(`[ProjectHandler] Failed to initialize project:`, error);
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Check project version/compatibility
  socket.on('project:checkVersion', async (projectId, callback) => {
    console.log(`[ProjectHandler] Check version for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    // Check if it's a git repository
    const isGitRepo = fs.existsSync(path.join(project.path, '.git'));
    
    // Check for .auto-claude directory
    const hasAutoBuild = fs.existsSync(path.join(project.path, project.autoBuildPath));

    if (callback) callback({
      success: true,
      data: {
        isGitRepo,
        hasAutoBuild,
        version: '1.0.0',
        compatible: isGitRepo
      }
    });
  });

  // Get tab state (for UI persistence)
  socket.on('tabState:get', async (callback) => {
    console.log('[ProjectHandler] Get tab state');
    // Return empty state for containerized version
    if (callback) callback({ success: true, data: {} });
  });

  // Save tab state
  socket.on('tabState:save', async (state, callback) => {
    console.log('[ProjectHandler] Save tab state');
    // No-op for containerized version
    if (callback) callback({ success: true });
  });

  // Get git branches for a project
  socket.on('project:getBranches', async (projectId, callback) => {
    console.log(`[ProjectHandler] Get branches for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    try {
      const result = execSync('git branch -a', { cwd: project.path, encoding: 'utf-8' });
      const branches = result
        .split('\n')
        .map(b => b.trim().replace(/^\* /, ''))
        .filter(b => b && !b.startsWith('remotes/'));

      if (callback) callback({ success: true, data: branches });
    } catch (error) {
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Get current branch
  socket.on('project:getCurrentBranch', async (projectId, callback) => {
    console.log(`[ProjectHandler] Get current branch for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    try {
      const branch = execSync('git rev-parse --abbrev-ref HEAD', { 
        cwd: project.path, 
        encoding: 'utf-8' 
      }).trim();

      if (callback) callback({ success: true, data: branch });
    } catch (error) {
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Open project in file explorer (not applicable in container)
  socket.on('project:openInExplorer', async (projectId, callback) => {
    console.log(`[ProjectHandler] Open in explorer: ${projectId}`);
    if (callback) callback({ 
      success: false, 
      error: 'Not available in containerized mode' 
    });
  });

  // Get project stats
  socket.on('project:getStats', async (projectId, callback) => {
    console.log(`[ProjectHandler] Get stats for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const tasks = projectStore.getTasks(projectId);
    const taskList = tasks.success ? tasks.data : [];

    const stats = {
      totalTasks: taskList.length,
      completedTasks: taskList.filter(t => t.status === 'done').length,
      inProgressTasks: taskList.filter(t => t.status === 'in_progress').length,
      backlogTasks: taskList.filter(t => t.status === 'backlog').length,
      reviewTasks: taskList.filter(t => t.status === 'human_review').length
    };

    if (callback) callback({ success: true, data: stats });
  });
}
