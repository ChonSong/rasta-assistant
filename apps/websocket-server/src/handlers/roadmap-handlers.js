/**
 * Roadmap Handlers
 * 
 * WebSocket handlers for roadmap operations.
 * Replicates the functionality of apps/frontend/src/main/ipc-handlers/roadmap-handlers.ts
 */

import fs from 'fs';
import path from 'path';

/**
 * Register roadmap-related WebSocket handlers
 */
export function registerRoadmapHandlers(socket, io, agentManager, projectStore) {
  // Generate roadmap
  socket.on('roadmap:generate', async (projectId, options, callback) => {
    console.log(`[RoadmapHandler] Generate roadmap for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const config = options || {};
    
    agentManager.startRoadmapGeneration(
      projectId,
      project.path,
      config.refresh || false,
      config.enableCompetitor || false,
      config.refreshCompetitor || false,
      config
    );

    // Emit initial progress
    io.emit('roadmap:progress', projectId, {
      phase: 'starting',
      progress: 0,
      message: 'Starting roadmap generation...'
    });

    if (callback) callback({ success: true });
  });

  // Refresh roadmap
  socket.on('roadmap:refresh', async (projectId, options, callback) => {
    console.log(`[RoadmapHandler] Refresh roadmap for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    agentManager.startRoadmapGeneration(
      projectId,
      project.path,
      true, // refresh
      options?.enableCompetitor || false,
      options?.refreshCompetitor || false,
      options || {}
    );

    io.emit('roadmap:progress', projectId, {
      phase: 'refreshing',
      progress: 0,
      message: 'Refreshing roadmap...'
    });

    if (callback) callback({ success: true });
  });

  // Stop roadmap generation
  socket.on('roadmap:stop', async (projectId, callback) => {
    console.log(`[RoadmapHandler] Stop roadmap for project: ${projectId}`);
    
    const stopped = agentManager.stopRoadmap(projectId);
    
    if (stopped) {
      io.emit('roadmap:stopped', projectId);
    }

    if (callback) callback({ success: true, data: stopped });
  });

  // Get roadmap
  socket.on('roadmap:get', async (projectId, callback) => {
    console.log(`[RoadmapHandler] Get roadmap for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const roadmapPath = path.join(project.path, project.autoBuildPath, 'roadmap.json');
    
    if (fs.existsSync(roadmapPath)) {
      try {
        const roadmap = JSON.parse(fs.readFileSync(roadmapPath, 'utf-8'));
        if (callback) callback({ success: true, data: roadmap });
      } catch (error) {
        if (callback) callback({ success: false, error: error.message });
      }
    } else {
      if (callback) callback({ success: true, data: null });
    }
  });

  // Update feature in roadmap
  socket.on('roadmap:updateFeature', async (projectId, featureId, updates, callback) => {
    console.log(`[RoadmapHandler] Update feature ${featureId} in project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const roadmapPath = path.join(project.path, project.autoBuildPath, 'roadmap.json');
    
    if (!fs.existsSync(roadmapPath)) {
      if (callback) callback({ success: false, error: 'Roadmap not found' });
      return;
    }

    try {
      const roadmap = JSON.parse(fs.readFileSync(roadmapPath, 'utf-8'));
      
      // Find and update the feature
      let updated = false;
      if (roadmap.features && Array.isArray(roadmap.features)) {
        const featureIndex = roadmap.features.findIndex(f => f.id === featureId);
        if (featureIndex !== -1) {
          roadmap.features[featureIndex] = {
            ...roadmap.features[featureIndex],
            ...updates,
            updatedAt: new Date().toISOString()
          };
          updated = true;
        }
      }

      if (updated) {
        roadmap.updatedAt = new Date().toISOString();
        fs.writeFileSync(roadmapPath, JSON.stringify(roadmap, null, 2));
        
        io.emit('roadmap:featureUpdated', projectId, featureId, updates);
        if (callback) callback({ success: true, data: roadmap });
      } else {
        if (callback) callback({ success: false, error: 'Feature not found' });
      }
    } catch (error) {
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Delete feature from roadmap
  socket.on('roadmap:deleteFeature', async (projectId, featureId, callback) => {
    console.log(`[RoadmapHandler] Delete feature ${featureId} from project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const roadmapPath = path.join(project.path, project.autoBuildPath, 'roadmap.json');
    
    if (!fs.existsSync(roadmapPath)) {
      if (callback) callback({ success: false, error: 'Roadmap not found' });
      return;
    }

    try {
      const roadmap = JSON.parse(fs.readFileSync(roadmapPath, 'utf-8'));
      
      if (roadmap.features && Array.isArray(roadmap.features)) {
        const initialLength = roadmap.features.length;
        roadmap.features = roadmap.features.filter(f => f.id !== featureId);
        
        if (roadmap.features.length < initialLength) {
          roadmap.updatedAt = new Date().toISOString();
          fs.writeFileSync(roadmapPath, JSON.stringify(roadmap, null, 2));
          
          io.emit('roadmap:featureDeleted', projectId, featureId);
          if (callback) callback({ success: true });
        } else {
          if (callback) callback({ success: false, error: 'Feature not found' });
        }
      } else {
        if (callback) callback({ success: false, error: 'No features in roadmap' });
      }
    } catch (error) {
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Add feature to roadmap
  socket.on('roadmap:addFeature', async (projectId, feature, callback) => {
    console.log(`[RoadmapHandler] Add feature to project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const roadmapPath = path.join(project.path, project.autoBuildPath, 'roadmap.json');
    
    let roadmap;
    if (fs.existsSync(roadmapPath)) {
      try {
        roadmap = JSON.parse(fs.readFileSync(roadmapPath, 'utf-8'));
      } catch {
        roadmap = { features: [], createdAt: new Date().toISOString() };
      }
    } else {
      roadmap = { features: [], createdAt: new Date().toISOString() };
    }

    if (!roadmap.features) {
      roadmap.features = [];
    }

    const newFeature = {
      id: `feature-${Date.now()}`,
      ...feature,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    roadmap.features.push(newFeature);
    roadmap.updatedAt = new Date().toISOString();

    try {
      // Ensure directory exists
      const roadmapDir = path.dirname(roadmapPath);
      if (!fs.existsSync(roadmapDir)) {
        fs.mkdirSync(roadmapDir, { recursive: true });
      }
      
      fs.writeFileSync(roadmapPath, JSON.stringify(roadmap, null, 2));
      
      io.emit('roadmap:featureAdded', projectId, newFeature);
      if (callback) callback({ success: true, data: newFeature });
    } catch (error) {
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Check if roadmap is running
  socket.on('roadmap:isRunning', async (projectId, callback) => {
    const isRunning = agentManager.isRoadmapRunning(projectId);
    if (callback) callback({ success: true, data: isRunning });
  });

  // Get competitor analysis
  socket.on('roadmap:getCompetitorAnalysis', async (projectId, callback) => {
    console.log(`[RoadmapHandler] Get competitor analysis for project: ${projectId}`);
    
    const project = projectStore.getProject(projectId);
    if (!project) {
      if (callback) callback({ success: false, error: 'Project not found' });
      return;
    }

    const analysisPath = path.join(project.path, project.autoBuildPath, 'competitor_analysis.json');
    
    if (fs.existsSync(analysisPath)) {
      try {
        const analysis = JSON.parse(fs.readFileSync(analysisPath, 'utf-8'));
        if (callback) callback({ success: true, data: analysis });
      } catch (error) {
        if (callback) callback({ success: false, error: error.message });
      }
    } else {
      if (callback) callback({ success: true, data: null });
    }
  });
}
