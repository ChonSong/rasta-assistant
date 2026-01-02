/**
 * Ideation Handlers
 * 
 * WebSocket handlers for ideation operations.
 * Replicates the functionality of apps/frontend/src/main/ipc-handlers/ideation-handlers.ts
 */

import fs from 'fs';
import path from 'path';

/**
 * Register ideation-related WebSocket handlers
 */
export function registerIdeationHandlers(socket, io, agentManager, projectStore) {
  // Generate ideation
  socket.on('ideation:generate', async (projectId, options, callback) => {
    console.log(`[IdeationHandler] Generate ideation for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const config = options || {};
    
    agentManager.startIdeationGeneration(projectId, project.path, config);

    // Emit initial progress
    io.emit('ideation:progress', projectId, {
      phase: 'starting',
      progress: 0,
      message: 'Starting ideation analysis...'
    });

    if (callback) callback({ success: true });
  });

  // Refresh ideation
  socket.on('ideation:refresh', async (projectId, options, callback) => {
    console.log(`[IdeationHandler] Refresh ideation for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    agentManager.startIdeationGeneration(projectId, project.path, {
      ...options,
      refresh: true
    });

    io.emit('ideation:progress', projectId, {
      phase: 'refreshing',
      progress: 0,
      message: 'Refreshing ideation...'
    });

    if (callback) callback({ success: true });
  });

  // Stop ideation generation
  socket.on('ideation:stop', async (projectId, callback) => {
    console.log(`[IdeationHandler] Stop ideation for project: ${projectId}`);
    
    const stopped = agentManager.stopIdeation(projectId);
    
    if (stopped) {
      io.emit('ideation:stopped', projectId);
    }

    if (callback) callback({ success: true, data: stopped });
  });

  // Get ideation session
  socket.on('ideation:get', async (projectId, callback) => {
    console.log(`[IdeationHandler] Get ideation for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const ideationPath = path.join(project.path, project.autoBuildPath, 'ideation.json');
    
    if (fs.existsSync(ideationPath)) {
      try {
        const ideation = JSON.parse(fs.readFileSync(ideationPath, 'utf-8'));
        if (callback) callback({ success: true, data: ideation });
      } catch (error) {
        if (callback) callback({ success: false, error: error.message });
      }
    } else {
      if (callback) callback({ success: true, data: null });
    }
  });

  // Update idea
  socket.on('ideation:updateIdea', async (projectId, ideaId, updates, callback) => {
    console.log(`[IdeationHandler] Update idea ${ideaId} in project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const ideationPath = path.join(project.path, project.autoBuildPath, 'ideation.json');
    
    if (!fs.existsSync(ideationPath)) {
      if (callback) callback({ success: false, error: 'Ideation session not found' });
      return;
    }

    try {
      const ideation = JSON.parse(fs.readFileSync(ideationPath, 'utf-8'));
      
      // Find and update the idea
      let updated = false;
      if (ideation.ideas && Array.isArray(ideation.ideas)) {
        const ideaIndex = ideation.ideas.findIndex(i => i.id === ideaId);
        if (ideaIndex !== -1) {
          ideation.ideas[ideaIndex] = {
            ...ideation.ideas[ideaIndex],
            ...updates,
            updatedAt: new Date().toISOString()
          };
          updated = true;
        }
      }

      if (updated) {
        ideation.updatedAt = new Date().toISOString();
        fs.writeFileSync(ideationPath, JSON.stringify(ideation, null, 2));
        
        io.emit('ideation:ideaUpdated', projectId, ideaId, updates);
        if (callback) callback({ success: true, data: ideation });
      } else {
        if (callback) callback({ success: false, error: 'Idea not found' });
      }
    } catch (error) {
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Delete idea
  socket.on('ideation:deleteIdea', async (projectId, ideaId, callback) => {
    console.log(`[IdeationHandler] Delete idea ${ideaId} from project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const ideationPath = path.join(project.path, project.autoBuildPath, 'ideation.json');
    
    if (!fs.existsSync(ideationPath)) {
      if (callback) callback({ success: false, error: 'Ideation session not found' });
      return;
    }

    try {
      const ideation = JSON.parse(fs.readFileSync(ideationPath, 'utf-8'));
      
      if (ideation.ideas && Array.isArray(ideation.ideas)) {
        const initialLength = ideation.ideas.length;
        ideation.ideas = ideation.ideas.filter(i => i.id !== ideaId);
        
        if (ideation.ideas.length < initialLength) {
          ideation.updatedAt = new Date().toISOString();
          fs.writeFileSync(ideationPath, JSON.stringify(ideation, null, 2));
          
          io.emit('ideation:ideaDeleted', projectId, ideaId);
          if (callback) callback({ success: true });
        } else {
          if (callback) callback({ success: false, error: 'Idea not found' });
        }
      } else {
        if (callback) callback({ success: false, error: 'No ideas in session' });
      }
    } catch (error) {
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Add idea
  socket.on('ideation:addIdea', async (projectId, idea, callback) => {
    console.log(`[IdeationHandler] Add idea to project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const ideationPath = path.join(project.path, project.autoBuildPath, 'ideation.json');
    
    let ideation;
    if (fs.existsSync(ideationPath)) {
      try {
        ideation = JSON.parse(fs.readFileSync(ideationPath, 'utf-8'));
      } catch {
        ideation = { ideas: [], createdAt: new Date().toISOString() };
      }
    } else {
      ideation = { ideas: [], createdAt: new Date().toISOString() };
    }

    if (!ideation.ideas) {
      ideation.ideas = [];
    }

    const newIdea = {
      id: `idea-${Date.now()}`,
      ...idea,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    ideation.ideas.push(newIdea);
    ideation.updatedAt = new Date().toISOString();

    try {
      // Ensure directory exists
      const ideationDir = path.dirname(ideationPath);
      if (!fs.existsSync(ideationDir)) {
        fs.mkdirSync(ideationDir, { recursive: true });
      }
      
      fs.writeFileSync(ideationPath, JSON.stringify(ideation, null, 2));
      
      io.emit('ideation:ideaAdded', projectId, newIdea);
      if (callback) callback({ success: true, data: newIdea });
    } catch (error) {
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Check if ideation is running
  socket.on('ideation:isRunning', async (projectId, callback) => {
    const isRunning = agentManager.isIdeationRunning(projectId);
    if (callback) callback({ success: true, data: isRunning });
  });

  // Convert idea to task
  socket.on('ideation:convertToTask', async (projectId, ideaId, callback) => {
    console.log(`[IdeationHandler] Convert idea ${ideaId} to task in project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const ideationPath = path.join(project.path, project.autoBuildPath, 'ideation.json');
    
    if (!fs.existsSync(ideationPath)) {
      if (callback) callback({ success: false, error: 'Ideation session not found' });
      return;
    }

    try {
      const ideation = JSON.parse(fs.readFileSync(ideationPath, 'utf-8'));
      
      const idea = ideation.ideas?.find(i => i.id === ideaId);
      if (!idea) {
        if (callback) callback({ success: false, error: 'Idea not found' });
        return;
      }

      // Create task from idea
      const result = projectStore.createTask(
        projectId,
        idea.title || idea.name || 'Untitled Idea',
        idea.description || '',
        {
          source: 'ideation',
          ideaId: ideaId,
          type: idea.type,
          priority: idea.priority
        }
      );

      if (result.success) {
        // Mark idea as converted
        const ideaIndex = ideation.ideas.findIndex(i => i.id === ideaId);
        if (ideaIndex !== -1) {
          ideation.ideas[ideaIndex].convertedToTask = true;
          ideation.ideas[ideaIndex].taskId = result.data.id;
          ideation.updatedAt = new Date().toISOString();
          fs.writeFileSync(ideationPath, JSON.stringify(ideation, null, 2));
        }

        io.emit('ideation:ideaConverted', projectId, ideaId, result.data.id);
      }

      if (callback) callback(result);
    } catch (error) {
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Get ideation types
  socket.on('ideation:getTypes', async (callback) => {
    const types = [
      { id: 'improvement', name: 'Improvements', description: 'Code quality and architecture improvements' },
      { id: 'performance', name: 'Performance', description: 'Performance optimizations' },
      { id: 'security', name: 'Security', description: 'Security vulnerabilities and fixes' },
      { id: 'feature', name: 'Features', description: 'New feature suggestions' },
      { id: 'refactor', name: 'Refactoring', description: 'Code refactoring opportunities' },
      { id: 'testing', name: 'Testing', description: 'Test coverage improvements' },
      { id: 'documentation', name: 'Documentation', description: 'Documentation improvements' }
    ];
    
    if (callback) callback({ success: true, data: types });
  });
}
