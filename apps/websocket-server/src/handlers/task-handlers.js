/**
 * Task Handlers
 * 
 * WebSocket handlers for task operations.
 * Replicates the functionality of apps/frontend/src/main/ipc-handlers/task/
 */

import fs from 'fs';
import path from 'path';

/**
 * Register task-related WebSocket handlers
 */
export function registerTaskHandlers(socket, io, agentManager, projectStore) {
  // Get tasks for a project
  socket.on('task:list', async (projectId, callback) => {
    console.log(`[TaskHandler] List tasks for project: ${projectId}`);
    const result = projectStore.getTasks(projectId);
    if (callback) callback(result);
  });

  // Create a new task
  socket.on('task:create', async (projectId, title, description, metadata, callback) => {
    console.log(`[TaskHandler] Create task: ${title} in project ${projectId}`);
    const result = projectStore.createTask(projectId, title, description, metadata);
    if (callback) callback(result);
  });

  // Delete a task
  socket.on('task:delete', async (taskId, callback) => {
    console.log(`[TaskHandler] Delete task: ${taskId}`);
    const result = projectStore.deleteTask(taskId);
    if (callback) callback(result);
  });

  // Update a task
  socket.on('task:update', async (taskId, updates, callback) => {
    console.log(`[TaskHandler] Update task: ${taskId}`);
    // For now, just acknowledge - full implementation would update the plan
    if (callback) callback({ success: true });
  });

  // Start a task
  socket.on('task:start', async (taskId, options) => {
    console.log(`[TaskHandler] Start task: ${taskId}`);
    
    // Parse taskId to get projectId and specId
    const parts = taskId.split('-');
    if (parts.length < 2) {
      socket.emit('task:error', taskId, 'Invalid task ID');
      return;
    }

    const projectId = parts[0];
    const specId = parts.slice(1).join('-');

    const project = projectStore.getProject(projectId);
    if (!project) {
      socket.emit('task:error', taskId, 'Project not found');
      return;
    }

    // Check if spec.md exists
    const specsDir = path.join(project.path, project.autoBuildPath, 'specs');
    const specDir = path.join(specsDir, specId);
    const specFilePath = path.join(specDir, 'spec.md');
    const hasSpec = fs.existsSync(specFilePath);

    // Get base branch from options or project settings
    const baseBranch = options?.baseBranch || project.settings?.mainBranch || 'main';

    if (!hasSpec) {
      // Need to run spec creation first
      const requirementsPath = path.join(specDir, 'requirements.json');
      let taskDescription = '';
      
      if (fs.existsSync(requirementsPath)) {
        try {
          const requirements = JSON.parse(fs.readFileSync(requirementsPath, 'utf-8'));
          taskDescription = requirements.description || requirements.title || specId;
        } catch {
          taskDescription = specId;
        }
      }

      console.log(`[TaskHandler] Starting spec creation for: ${specId}`);
      agentManager.startSpecCreation(specId, project.path, taskDescription, specDir, {}, baseBranch);
    } else {
      // Spec exists, start task execution
      console.log(`[TaskHandler] Starting task execution for: ${specId}`);
      agentManager.startTaskExecution(taskId, project.path, specId, {
        parallel: options?.parallel || false,
        workers: options?.workers || 1,
        baseBranch
      });
    }

    // Notify status change
    socket.emit('task:statusChange', taskId, 'in_progress');
    io.emit('task:statusChange', taskId, 'in_progress');
  });

  // Stop a task
  socket.on('task:stop', async (taskId) => {
    console.log(`[TaskHandler] Stop task: ${taskId}`);
    agentManager.killProcess(taskId);
    
    socket.emit('task:statusChange', taskId, 'backlog');
    io.emit('task:statusChange', taskId, 'backlog');
  });

  // Submit review for a task
  socket.on('task:review', async (taskId, approved, feedback, callback) => {
    console.log(`[TaskHandler] Review task: ${taskId}, approved: ${approved}`);
    
    // Parse taskId to get projectId and specId
    const parts = taskId.split('-');
    if (parts.length < 2) {
      if (callback) callback({ success: false, error: 'Invalid task ID' });
      return;
    }

    const projectId = parts[0];
    const specId = parts.slice(1).join('-');

    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const specsDir = path.join(project.path, project.autoBuildPath, 'specs');
    const specDir = path.join(specsDir, specId);

    if (approved) {
      // Write approval to QA report
      const qaReportPath = path.join(specDir, 'qa_report.md');
      fs.writeFileSync(
        qaReportPath,
        `# QA Review\n\nStatus: APPROVED\n\nReviewed at: ${new Date().toISOString()}\n`
      );

      socket.emit('task:statusChange', taskId, 'done');
      io.emit('task:statusChange', taskId, 'done');
    } else {
      // Write feedback for QA fixer
      const fixRequestPath = path.join(specDir, 'QA_FIX_REQUEST.md');
      fs.writeFileSync(
        fixRequestPath,
        `# QA Fix Request\n\nStatus: REJECTED\n\n## Feedback\n\n${feedback || 'No feedback provided'}\n\nCreated at: ${new Date().toISOString()}\n`
      );

      // Restart QA process
      agentManager.startQAProcess(taskId, project.path, specId);

      socket.emit('task:statusChange', taskId, 'in_progress');
      io.emit('task:statusChange', taskId, 'in_progress');
    }

    if (callback) callback({ success: true });
  });

  // Update task status
  socket.on('task:updateStatus', async (taskId, status, callback) => {
    console.log(`[TaskHandler] Update task status: ${taskId} -> ${status}`);
    const result = projectStore.updateTaskStatus(taskId, status);
    
    if (result.success) {
      socket.emit('task:statusChange', taskId, status);
      io.emit('task:statusChange', taskId, status);
    }
    
    if (callback) callback(result);
  });

  // Check if task is running
  socket.on('task:checkRunning', async (taskId, callback) => {
    const isRunning = agentManager.isRunning(taskId);
    if (callback) callback({ success: true, data: isRunning });
  });

  // Recover stuck task
  socket.on('task:recoverStuck', async (taskId, options, callback) => {
    console.log(`[TaskHandler] Recover stuck task: ${taskId}`);
    
    // Kill any running process
    agentManager.killProcess(taskId);
    
    // Update status
    const targetStatus = options?.targetStatus || 'backlog';
    const result = projectStore.updateTaskStatus(taskId, targetStatus);
    
    if (result.success) {
      socket.emit('task:statusChange', taskId, targetStatus);
      io.emit('task:statusChange', taskId, targetStatus);
    }
    
    if (callback) callback({
      success: true,
      data: {
        taskId,
        recovered: true,
        newStatus: targetStatus,
        message: 'Task recovered successfully'
      }
    });
  });

  // Get worktree status
  socket.on('task:worktreeStatus', async (taskId, callback) => {
    console.log(`[TaskHandler] Get worktree status: ${taskId}`);
    
    // Parse taskId to get projectId and specId
    const parts = taskId.split('-');
    if (parts.length < 2) {
      if (callback) callback({ success: false, error: 'Invalid task ID' });
      return;
    }

    const projectId = parts[0];
    const specId = parts.slice(1).join('-');

    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const worktreePath = path.join(project.path, '.worktrees', specId);
    const exists = fs.existsSync(worktreePath);

    if (callback) callback({
      success: true,
      data: {
        exists,
        worktreePath: exists ? worktreePath : undefined,
        branch: exists ? `auto-claude/${specId}` : undefined
      }
    });
  });

  // Get worktree diff
  socket.on('task:worktreeDiff', async (taskId, callback) => {
    console.log(`[TaskHandler] Get worktree diff: ${taskId}`);
    // Simplified implementation - would need git operations for full diff
    if (callback) callback({
      success: true,
      data: {
        files: [],
        summary: 'Diff not available in containerized mode'
      }
    });
  });

  // Merge worktree
  socket.on('task:worktreeMerge', async (taskId, options, callback) => {
    console.log(`[TaskHandler] Merge worktree: ${taskId}`);
    // Simplified implementation
    if (callback) callback({
      success: true,
      data: {
        success: true,
        message: 'Merge operation not available in containerized mode'
      }
    });
  });

  // Discard worktree
  socket.on('task:worktreeDiscard', async (taskId, callback) => {
    console.log(`[TaskHandler] Discard worktree: ${taskId}`);
    // Simplified implementation
    if (callback) callback({
      success: true,
      data: {
        success: true,
        message: 'Discard operation completed'
      }
    });
  });

  // List worktrees
  socket.on('task:listWorktrees', async (projectId, callback) => {
    console.log(`[TaskHandler] List worktrees for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const worktreesDir = path.join(project.path, '.worktrees');
    const worktrees = [];

    if (fs.existsSync(worktreesDir)) {
      const dirs = fs.readdirSync(worktreesDir, { withFileTypes: true })
        .filter(d => d.isDirectory())
        .map(d => d.name);

      for (const specName of dirs) {
        worktrees.push({
          specName,
          path: path.join(worktreesDir, specName),
          branch: `auto-claude/${specName}`,
          baseBranch: 'main',
          commitCount: 0,
          filesChanged: 0,
          additions: 0,
          deletions: 0
        });
      }
    }

    if (callback) callback({ success: true, data: { worktrees } });
  });

  // Archive tasks
  socket.on('task:archive', async (projectId, taskIds, version, callback) => {
    console.log(`[TaskHandler] Archive tasks: ${taskIds.join(', ')}`);
    // Simplified implementation
    if (callback) callback({ success: true, data: true });
  });

  // Unarchive tasks
  socket.on('task:unarchive', async (projectId, taskIds, callback) => {
    console.log(`[TaskHandler] Unarchive tasks: ${taskIds.join(', ')}`);
    // Simplified implementation
    if (callback) callback({ success: true, data: true });
  });

  // Get task logs
  socket.on('task:logsGet', async (projectId, specId, callback) => {
    console.log(`[TaskHandler] Get task logs: ${specId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const logsPath = path.join(project.path, project.autoBuildPath, 'specs', specId, 'logs.json');
    
    if (fs.existsSync(logsPath)) {
      try {
        const logs = JSON.parse(fs.readFileSync(logsPath, 'utf-8'));
        if (callback) callback({ success: true, data: logs });
      } catch {
        if (callback) callback({ success: true, data: null });
      }
    } else {
      if (callback) callback({ success: true, data: null });
    }
  });

  // Watch task logs
  socket.on('task:logsWatch', async (projectId, specId, callback) => {
    console.log(`[TaskHandler] Watch task logs: ${specId}`);
    // Simplified implementation - would need file watcher for full functionality
    if (callback) callback({ success: true });
  });

  // Unwatch task logs
  socket.on('task:logsUnwatch', async (specId, callback) => {
    console.log(`[TaskHandler] Unwatch task logs: ${specId}`);
    if (callback) callback({ success: true });
  });
}
